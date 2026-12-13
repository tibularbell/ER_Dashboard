import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type TriageLevel = 1 | 2 | 3 | 4 | 5;
type ErZone = 'Triage' | 'Resuscitation' | 'Acute Care' | 'Observation' | 'Fast Track' | 'Waiting';
type PatientStage =
  | 'รอคัดกรอง'
  | 'รอพบแพทย์'
  | 'กำลังตรวจรักษา'
  | 'รอผลแล็บ/เอกซเรย์'
  | 'รอรับไว้/ส่งต่อ'
  | 'จำหน่ายแล้ว';

interface SanitizedHosxpPatient {
  id: string;
  hospitalId: 'donphut';
  queueCode: string;
  maskedLabel: string;
  age: number;
  sex: 'ชาย' | 'หญิง';
  triageLevel: TriageLevel;
  zone: ErZone;
  bedLabel: string;
  clinic: string;
  chiefComplaint: string;
  stage: PatientStage;
  arrivalIso: string;
  doctorSeenIso: string;
  source: 'hosxp';
  isArchived: boolean;
}

const VALID_ZONES: ErZone[] = ['Triage', 'Resuscitation', 'Acute Care', 'Observation', 'Fast Track', 'Waiting'];
const VALID_STAGES: PatientStage[] = [
  'รอคัดกรอง',
  'รอพบแพทย์',
  'กำลังตรวจรักษา',
  'รอผลแล็บ/เอกซเรย์',
  'รอรับไว้/ส่งต่อ',
  'จำหน่ายแล้ว',
];

const hosxpBuffer = new Map<string, SanitizedHosxpPatient>();
const sseClients = new Set<Response>();
let lastSyncIso: string | null = null;
let totalIngested = 0;

function safeString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizeHosxpPayload(raw: unknown): SanitizedHosxpPatient | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const rawCode = safeString(obj.queueCode, 32).replace(/[^a-zA-Z0-9_-]/g, '');
  if (rawCode.length < 2) return null;

  const triageNum = Number(obj.triageLevel);
  const triageLevel: TriageLevel =
    Number.isInteger(triageNum) && triageNum >= 1 && triageNum <= 5
      ? (triageNum as TriageLevel)
      : 3;

  const ageNum = Number(obj.age);
  const age = Number.isFinite(ageNum) && ageNum >= 0 && ageNum <= 120 ? Math.round(ageNum) : 45;

  const sex: 'ชาย' | 'หญิง' = obj.sex === 'หญิง' ? 'หญิง' : 'ชาย';

  const zone = VALID_ZONES.includes(obj.zone as ErZone)
    ? (obj.zone as ErZone)
    : triageLevel === 1
      ? 'Resuscitation'
      : triageLevel === 2
        ? 'Acute Care'
        : 'Waiting';

  const stage = VALID_STAGES.includes(obj.stage as PatientStage)
    ? (obj.stage as PatientStage)
    : 'รอคัดกรอง';

  const maskedLabel = safeString(obj.maskedLabel, 48, 'ผู้ป่วย ER');
  const bedLabel = safeString(obj.bedLabel, 24, 'TRIAGE');
  const clinic = safeString(obj.clinic, 48, 'อายุรกรรม');
  const chiefComplaint = safeString(obj.chiefComplaint, 120, 'ตรวจประเมินอาการฉุกเฉิน');

  const arrivalDate = new Date(safeString(obj.arrivalIso, 40));
  const arrivalIso = Number.isNaN(arrivalDate.getTime())
    ? new Date().toISOString()
    : arrivalDate.toISOString();

  const seenRaw = safeString(obj.doctorSeenIso, 40);
  const seenDate = seenRaw ? new Date(seenRaw) : null;
  const doctorSeenIso =
    seenDate && !Number.isNaN(seenDate.getTime()) ? seenDate.toISOString() : '';

  const isArchived = Boolean(obj.isArchived) || stage === 'จำหน่ายแล้ว';

  return {
    id: `hosxp_${rawCode}`,
    hospitalId: 'donphut',
    queueCode: rawCode,
    maskedLabel,
    age,
    sex,
    triageLevel,
    zone,
    bedLabel,
    clinic,
    chiefComplaint,
    stage,
    arrivalIso,
    doctorSeenIso,
    source: 'hosxp',
    isArchived,
  };
}

function verifyHosxpToken(req: Request): boolean {
  const configuredKey = process.env.HOSXP_API_KEY?.trim();
  if (!configuredKey) {
    return true; // Preview-open mode until HOSXP_API_KEY is configured in Secrets
  }

  const authHeader = req.header('authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerKey = (req.header('x-hosxp-api-key') ?? '').trim();
  const provided = bearerToken || headerKey;
  if (!provided) return false;

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(configuredKey, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function broadcastHosxpUpdate() {
  const payload = JSON.stringify({
    type: 'hosxp_sync',
    lastSyncIso,
    totalIngested,
    patients: Array.from(hosxpBuffer.values()),
  });
  for (const res of sseClients) {
    res.write(`data: ${payload}\n\n`);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/hosxp/status', (_req, res) => {
    res.json({
      hospitalId: 'donphut',
      hospitalName: 'โรงพยาบาลดอนพุด',
      endpoint: '/api/hosxp/ingest',
      keyConfigured: Boolean(process.env.HOSXP_API_KEY?.trim()),
      lastSyncIso,
      activeBufferedCount: Array.from(hosxpBuffer.values()).filter((p) => !p.isArchived).length,
      totalIngested,
    });
  });

  app.get('/api/hosxp/active', (_req, res) => {
    res.json({
      lastSyncIso,
      patients: Array.from(hosxpBuffer.values()).filter((p) => !p.isArchived),
    });
  });

  app.get('/api/hosxp/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(
      `data: ${JSON.stringify({
        type: 'hosxp_init',
        lastSyncIso,
        totalIngested,
        patients: Array.from(hosxpBuffer.values()),
      })}\n\n`,
    );

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.post('/api/hosxp/ingest', (req, res) => {
    if (!verifyHosxpToken(req)) {
      res.status(401).json({ error: 'Unauthorized: invalid HOSXP API key' });
      return;
    }

    const body = req.body as { patients?: unknown[] } | unknown;
    const rawList = Array.isArray(body)
      ? body
      : body && typeof body === 'object' && Array.isArray((body as { patients?: unknown[] }).patients)
        ? (body as { patients: unknown[] }).patients
        : [body];

    if (rawList.length > 100) {
      res.status(400).json({ error: 'Batch limit exceeded (max 100 records per request)' });
      return;
    }

    const accepted: SanitizedHosxpPatient[] = [];
    for (const item of rawList) {
      const sanitized = sanitizeHosxpPayload(item);
      if (sanitized) {
        if (sanitized.isArchived) {
          hosxpBuffer.delete(sanitized.id);
        } else {
          hosxpBuffer.set(sanitized.id, sanitized);
        }
        accepted.push(sanitized);
      }
    }

    if (accepted.length === 0) {
      res.status(400).json({ error: 'No valid ER patient records found in payload' });
      return;
    }

    lastSyncIso = new Date().toISOString();
    totalIngested += accepted.length;
    broadcastHosxpUpdate();

    res.status(200).json({
      ok: true,
      acceptedCount: accepted.length,
      lastSyncIso,
    });
  });

  app.post('/api/hosxp/simulate-push', (_req, res) => {
    const sampleEvents: Omit<SanitizedHosxpPatient, 'id' | 'hospitalId' | 'source' | 'isArchived'>[] = [
      {
        queueCode: `ER-HX${Math.floor(100 + Math.random() * 899)}`,
        maskedLabel: 'คุณ ม.พ.',
        age: 63,
        sex: 'ชาย',
        triageLevel: 2,
        zone: 'Acute Care',
        bedLabel: 'AC-01',
        clinic: 'อายุรกรรม',
        chiefComplaint: 'เวียนศีรษะ แขนขาซ้ายอ่อนแรงเฉียบพลัน (Fast Track Stroke)',
        stage: 'รอพบแพทย์',
        arrivalIso: new Date(Date.now() - 12 * 60_000).toISOString(),
        doctorSeenIso: '',
      },
      {
        queueCode: `ER-HX${Math.floor(100 + Math.random() * 899)}`,
        maskedLabel: 'คุณ ล.ต.',
        age: 24,
        sex: 'หญิง',
        triageLevel: 3,
        zone: 'Observation',
        bedLabel: 'OBS-03',
        clinic: 'ศัลยกรรม',
        chiefComplaint: 'ปวดท้องน้อยด้านขวา มีไข้ต่ำ รอผลอัลตราซาวด์',
        stage: 'รอผลแล็บ/เอกซเรย์',
        arrivalIso: new Date(Date.now() - 248 * 60_000).toISOString(),
        doctorSeenIso: new Date(Date.now() - 224 * 60_000).toISOString(),
      },
    ];

    const pick = sampleEvents[Math.floor(Math.random() * sampleEvents.length)];
    const sanitized = sanitizeHosxpPayload({ ...pick, isArchived: false });
    if (sanitized) {
      hosxpBuffer.set(sanitized.id, sanitized);
      lastSyncIso = new Date().toISOString();
      totalIngested += 1;
      broadcastHosxpUpdate();
    }

    res.json({
      ok: true,
      pushed: sanitized,
      lastSyncIso,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Don Phut ER server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
