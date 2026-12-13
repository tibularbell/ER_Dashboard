import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  BedDouble,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ErActivePatient, ErTargetConfig, TriageLevel } from '../types/er';
import { PatientWristbandModal } from './PatientWristbandModal';
import {
  getAudioContextState,
  playErAlertTone,
  unlockAudioContext,
} from '../utils/audioAlert';
import { exportActiveQueueCsv } from '../utils/csvHelper';
import {
  ActivePatientAlertEvaluation,
  evaluateActivePatientStatus,
} from '../utils/erAnalytics';

interface LivePatientMonitorProps {
  patients: ErActivePatient[];
  targets: ErTargetConfig;
  hosxpStatus: {
    lastSyncIso: string | null;
    keyConfigured: boolean;
    streamConnected: boolean;
  };
  onSimulateHosxpPush: () => Promise<void>;
  isPushingHosxp: boolean;
  canSyncFirestore: boolean;
  onSyncSeedToFirestore: () => Promise<void>;
  currentShiftDoctor?: {
    doctorName: string;
    backupDoctorName: string;
    shiftLabel: string;
    timeRange: string;
    ext: string;
  };
  unackDoctorAlertCount?: number;
  onAlertOnCallDoctor?: () => void;
  onOpenRoster?: () => void;
}

const TRIAGE_META: Record<
  TriageLevel,
  { name: string; colorClass: string; badgeBg: string }
> = {
  1: {
    name: 'T1 วิกฤต',
    colorClass: 'text-red-700',
    badgeBg: 'bg-red-600 text-white',
  },
  2: {
    name: 'T2 ฉุกเฉิน',
    colorClass: 'text-orange-700',
    badgeBg: 'bg-orange-500 text-white',
  },
  3: {
    name: 'T3 เร่งด่วน',
    colorClass: 'text-amber-700',
    badgeBg: 'bg-amber-400 text-slate-900',
  },
  4: {
    name: 'T4 กึ่งเร่งด่วน',
    colorClass: 'text-emerald-700',
    badgeBg: 'bg-emerald-600 text-white',
  },
  5: {
    name: 'T5 ไม่เร่งด่วน',
    colorClass: 'text-slate-700',
    badgeBg: 'bg-slate-200 text-slate-800',
  },
};

function formatDurationThai(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} น.`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h} ชม. ${m} น.`;
}

export function LivePatientMonitor({
  patients,
  targets,
  hosxpStatus,
  onSimulateHosxpPush,
  isPushingHosxp,
  canSyncFirestore,
  onSyncSeedToFirestore,
  currentShiftDoctor,
  unackDoctorAlertCount = 0,
  onAlertOnCallDoctor,
  onOpenRoster,
}: LivePatientMonitorProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filterMode, setFilterMode] = useState<'all' | 'alerts' | 'waiting' | 't12'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEval, setSelectedEval] = useState<ActivePatientAlertEvaluation | null>(null);
  const [wristbandOpen, setWristbandOpen] = useState(false);
  const [wristbandPatient, setWristbandPatient] = useState<ErActivePatient | null>(null);

  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('donphut_er_audio_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(
    () => getAudioContextState() === 'running',
  );
  const [acknowledgedKeys, setAcknowledgedKeys] = useState<Set<string>>(() => new Set());
  const lastAlertedRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_audio_enabled', String(audioEnabled));
    } catch {
      // Ignore storage quota issues
    }
  }, [audioEnabled]);

  useEffect(() => {
    if (!audioEnabled || audioUnlocked) return;
    const handleUnlock = async () => {
      const ok = await unlockAudioContext();
      if (ok) {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [audioEnabled, audioUnlocked]);

  const evaluated = useMemo(() => {
    return patients
      .filter((p) => !p.isArchived)
      .map((p) => evaluateActivePatientStatus(p, nowMs, targets))
      .sort((a, b) => {
        const rank = { critical: 0, warning: 1, nominal: 2 };
        if (rank[a.alertLevel] !== rank[b.alertLevel]) {
          return rank[a.alertLevel] - rank[b.alertLevel];
        }
        if (a.patient.triageLevel !== b.patient.triageLevel) {
          return a.patient.triageLevel - b.patient.triageLevel;
        }
        return b.losMin - a.losMin;
      });
  }, [patients, nowMs, targets]);

  const counts = useMemo(() => {
    const critical = evaluated.filter((e) => e.alertLevel === 'critical').length;
    const warning = evaluated.filter((e) => e.alertLevel === 'warning').length;
    const waiting = evaluated.filter(
      (e) => e.patient.stage === 'รอคัดกรอง' || e.patient.stage === 'รอพบแพทย์',
    ).length;
    const t12 = evaluated.filter((e) => e.patient.triageLevel <= 2).length;
    return { total: evaluated.length, critical, warning, waiting, t12 };
  }, [evaluated]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluated.filter((item) => {
      if (filterMode === 'alerts' && item.alertLevel === 'nominal') return false;
      if (
        filterMode === 'waiting' &&
        item.patient.stage !== 'รอคัดกรอง' &&
        item.patient.stage !== 'รอพบแพทย์'
      ) {
        return false;
      }
      if (filterMode === 't12' && item.patient.triageLevel > 2) return false;
      if (!q) return true;
      return (
        item.patient.queueCode.toLowerCase().includes(q) ||
        item.patient.maskedLabel.toLowerCase().includes(q) ||
        item.patient.bedLabel.toLowerCase().includes(q) ||
        item.patient.chiefComplaint.toLowerCase().includes(q) ||
        item.patient.clinic.toLowerCase().includes(q)
      );
    });
  }, [evaluated, filterMode, searchQuery]);

  const occupancyPct = Math.round(
    (counts.total / Math.max(1, targets.erBedCapacity)) * 100,
  );

  // Identify Triage 1 or Wait-Exceeded cases requiring immediate Audio Alert
  const urgentAudioCases = useMemo(() => {
    return evaluated
      .filter((item) => item.patient.triageLevel === 1 || item.waitExceeded)
      .map((item) => ({
        evalItem: item,
        alertKey: `${item.patient.id}:${item.patient.triageLevel === 1 ? 'T1' : 'WAIT'}`,
        kind: (item.patient.triageLevel === 1 ? 'triage1' : 'wait_exceeded') as
          | 'triage1'
          | 'wait_exceeded',
      }));
  }, [evaluated]);

  const unacknowledgedUrgent = useMemo(
    () => urgentAudioCases.filter((u) => !acknowledgedKeys.has(u.alertKey)),
    [urgentAudioCases, acknowledgedKeys],
  );

  useEffect(() => {
    if (!audioEnabled || !audioUnlocked || unacknowledgedUrgent.length === 0) {
      return;
    }

    const now = Date.now();
    const REMINDER_INTERVAL_MS = 180_000; // Re-alert every 3 minutes if unacknowledged
    let shouldTriggerT1 = false;
    let shouldTriggerWait = false;

    for (const u of unacknowledgedUrgent) {
      const lastTs = lastAlertedRef.current.get(u.alertKey) ?? 0;
      if (now - lastTs >= REMINDER_INTERVAL_MS) {
        if (u.kind === 'triage1') shouldTriggerT1 = true;
        else shouldTriggerWait = true;
        lastAlertedRef.current.set(u.alertKey, now);
      }
    }

    if (shouldTriggerT1) {
      void playErAlertTone('triage1');
    } else if (shouldTriggerWait) {
      void playErAlertTone('wait_exceeded');
    }
  }, [audioEnabled, audioUnlocked, unacknowledgedUrgent]);

  const handleToggleAudio = async () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    if (next) {
      const ok = await unlockAudioContext();
      setAudioUnlocked(ok);
      if (ok) {
        await playErAlertTone('wait_exceeded');
      }
    }
  };

  const handleTestAudio = async () => {
    const ok = await playErAlertTone('triage1');
    setAudioUnlocked(ok);
  };

  const handleAcknowledgeAll = () => {
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev);
      for (const u of urgentAudioCases) {
        next.add(u.alertKey);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Emergency Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                ติดตามสถานะผู้ป่วย ER อัตโนมัติแบบเรียลไทม์
              </h2>
              {hosxpStatus.streamConnected && (
                <span
                  className="inline-block w-2 h-2 rounded-full bg-emerald-500"
                  title="เชื่อมต่อสตรีมข้อมูลสด"
                />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โหมดเฝ้าระวังอัตโนมัติ (ดูข้อมูลอย่างเดียว) · อัปเดตเวลารอและแจ้งเตือนเกินเกณฑ์ สธ. ทุก 15 วินาที
              {hosxpStatus.lastSyncIso
                ? ` · ซิงค์ HOSxP ล่าสุด ${new Date(hosxpStatus.lastSyncIso).toLocaleTimeString('th-TH')}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAudio}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                audioEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
              <span>เสียงเตือน: {audioEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>
            <button
              type="button"
              onClick={handleTestAudio}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              ทดสอบเสียง
            </button>
            <button
              type="button"
              onClick={onSimulateHosxpPush}
              disabled={isPushingHosxp}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPushingHosxp ? 'animate-spin' : ''}`} />
              จำลองรับข้อมูล HOSxP
            </button>
            {canSyncFirestore && (
              <button
                type="button"
                onClick={onSyncSeedToFirestore}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ซิงค์คิวขึ้นฐานข้อมูลกลาง
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWristbandPatient(filtered[0]?.patient ?? patients[0] ?? null);
                setWristbandOpen(true);
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-blue-700 bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Barcode className="w-4 h-4" />
              พิมพ์สติ๊กเกอร์สายรัดข้อมือ
            </button>
            <button
              type="button"
              onClick={() => exportActiveQueueCsv(filtered)}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>
          </div>
        </div>

        {/* Active Audio Alert Banner for Triage 1 & Wait-Exceeded */}
        {urgentAudioCases.length > 0 && (
          <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-red-900">
              <BellRing className="w-4 h-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-bold">
                  แจ้งเตือนฉุกเฉินอัตโนมัติ ({urgentAudioCases.length} ราย):
                </span>{' '}
                {urgentAudioCases
                  .slice(0, 3)
                  .map(
                    (u) =>
                      `${u.evalItem.patient.queueCode} (T${u.evalItem.patient.triageLevel} · ${u.evalItem.patient.bedLabel})`,
                  )
                  .join(' · ')}
                {urgentAudioCases.length > 3 && ` และอีก ${urgentAudioCases.length - 3} ราย`}
                {audioEnabled && !audioUnlocked && (
                  <span className="block sm:inline sm:ml-2 text-amber-800 font-medium">
                    · แตะหน้าจอหรือกด &ldquo;ทดสอบเสียง&rdquo; เพื่อปลดล็อกเสียงเตือนบนเบราว์เซอร์
                  </span>
                )}
              </div>
            </div>

            {unacknowledgedUrgent.length > 0 && (
              <button
                type="button"
                onClick={handleAcknowledgeAll}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                รับทราบเคสนี้ ({unacknowledgedUrgent.length})
              </button>
            )}
          </div>
        )}

        {/* Current On-Duty ER Doctor Bar & Instant Doctor Page */}
        {currentShiftDoctor && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-700">
              <Stethoscope className="w-4 h-4 text-[#0F294A] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-bold text-slate-900">
                  แพทย์เวร ER ขณะนี้ ({currentShiftDoctor.shiftLabel} {currentShiftDoctor.timeRange}):
                </span>{' '}
                <span className="font-semibold text-[#0F294A]">
                  {currentShiftDoctor.doctorName}
                </span>{' '}
                <span className="font-mono-tabular text-slate-500">
                  · ต่อ {currentShiftDoctor.ext}
                </span>{' '}
                <span className="text-slate-500">
                  · เวรเสริม On-Call: {currentShiftDoctor.backupDoctorName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAlertOnCallDoctor && (
                <button
                  type="button"
                  onClick={onAlertOnCallDoctor}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  แจ้งเตือนแพทย์เวรทันที
                  {unackDoctorAlertCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white text-red-700 text-[10px] font-mono-tabular font-bold">
                      {unackDoctorAlertCount}
                    </span>
                  )}
                </button>
              )}
              {onOpenRoster && (
                <button
                  type="button"
                  onClick={onOpenRoster}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  ตารางเวร ER ประจำเดือน
                </button>
              )}
            </div>
          </div>
        )}

        {/* 4 Key KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">ผู้ป่วยคงค้างใน ER</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
                {counts.total}
              </span>
              <span className="text-xs font-medium text-slate-600 font-mono-tabular">
                {occupancyPct}% ของ {targets.erBedCapacity} เตียง
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-red-50/70 border border-red-200">
            <div className="text-xs text-red-700 font-medium">แจ้งเตือนเร่งด่วน (เกินเกณฑ์)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-red-700 font-mono-tabular">
                {counts.critical}
              </span>
              <span className="text-xs text-red-700">
                {counts.critical > 0 ? 'ต้องดูแลทันที' : 'ปกติ'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
            <div className="text-xs text-amber-800 font-medium">เฝ้าระวัง / รอพบแพทย์</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-amber-800 font-mono-tabular">
                {counts.warning}
              </span>
              <span className="text-xs text-amber-800 font-mono-tabular">
                รอแพทย์ {counts.waiting} ราย
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">เคสวิกฤตและฉุกเฉิน (T1–T2)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
                {counts.t12}
              </span>
              <span className="text-xs text-slate-600">ติดตามใกล้ชิด</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar (Touch Friendly >= 44px) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ทั้งหมด ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('alerts')}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 'alerts'
                ? 'bg-red-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เกินเกณฑ์ ({counts.critical + counts.warning})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('waiting')}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 'waiting'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            รอพบแพทย์ ({counts.waiting})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('t12')}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterMode === 't12'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Triage 1–2 ({counts.t12})
          </button>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาคิว, เตียง, อาการ, คลินิก..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Patient Status List (Mobile Card Rows + Tablet/Desktop Scannable Grid) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-4 py-3 flex items-center justify-between">
          <div className="text-sm font-semibold">
            กระดานติดตามผู้ป่วยอัตโนมัติ (เรียงตามความเร่งด่วน)
          </div>
          <div className="text-xs text-slate-200 font-mono-tabular">
            แสดง {filtered.length} ราย
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            ไม่พบรายการผู้ป่วยตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const p = item.patient;
              const tMeta = TRIAGE_META[p.triageLevel];
              const isCrit = item.alertLevel === 'critical';
              const isWarn = item.alertLevel === 'warning';

              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedEval(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEval(item);
                    }
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors hover:bg-slate-50 active:bg-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer ${
                    isCrit ? 'bg-red-50/40' : isWarn ? 'bg-amber-50/30' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono-tabular shrink-0 ${tMeta.badgeBg}`}
                    >
                      T{p.triageLevel}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-slate-900 text-sm font-mono-tabular">
                          {p.queueCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-800">
                          {p.maskedLabel}
                        </span>
                        <span className="text-xs text-slate-500">
                          {p.sex} · {p.age} ปี · {p.bedLabel} ({p.zone})
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 mt-1 line-clamp-1">
                        {p.chiefComplaint}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1">
                        <span>{p.clinic}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{p.stage}</span>
                        <span aria-hidden="true">·</span>
                        <span>ที่มา: {p.source === 'hosxp' ? 'HOSxP' : p.source.toUpperCase()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Automatic Timers & Alert Evaluation */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 shrink-0 pt-1 lg:pt-0">
                    <div className="flex items-center gap-4 text-xs">
                      <div>
                        <div className="text-slate-400">รอแพทย์</div>
                        <div
                          className={`font-bold font-mono-tabular ${
                            item.waitExceeded ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          {formatDurationThai(item.waitDoctorMin)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">อยู่ใน ER</div>
                        <div
                          className={`font-bold font-mono-tabular ${
                            item.losCritical6h
                              ? 'text-red-700'
                              : item.losWarning4h
                                ? 'text-amber-700'
                                : 'text-slate-900'
                          }`}
                        >
                          {formatDurationThai(item.losMin)}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                        isCrit
                          ? 'bg-red-100 text-red-800'
                          : isWarn
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {isCrit ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : isWarn ? (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{item.alertReason}</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setWristbandPatient(p);
                        setWristbandOpen(true);
                      }}
                      title={`พิมพ์สติ๊กเกอร์สายรัดข้อมือ ${p.queueCode}`}
                      className="min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Barcode className="w-3.5 h-3.5 text-[#0F294A]" />
                      <span className="hidden sm:inline">สายรัดข้อมือ</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Read-Only Patient Detail Bottom Sheet / Modal */}
      {selectedEval && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedEval(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden" />
            <div className="bg-[#0F294A] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-300 font-mono-tabular">
                  {selectedEval.patient.queueCode} · {selectedEval.patient.bedLabel}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {selectedEval.patient.maskedLabel} ({selectedEval.patient.sex} {selectedEval.patient.age} ปี)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEval(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> เวลารอพบแพทย์
                  </div>
                  <div className="text-lg font-bold text-slate-900 font-mono-tabular mt-1">
                    {formatDurationThai(selectedEval.waitDoctorMin)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5" /> ระยะเวลาใน ER
                  </div>
                  <div className="text-lg font-bold text-slate-900 font-mono-tabular mt-1">
                    {formatDurationThai(selectedEval.losMin)}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">ระดับความเร่งด่วน</span>
                  <span className={`font-bold ${TRIAGE_META[selectedEval.patient.triageLevel].colorClass}`}>
                    {TRIAGE_META[selectedEval.patient.triageLevel].name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">โซน / สถานะปัจจุบัน</span>
                  <span className="font-semibold text-slate-900">
                    {selectedEval.patient.zone} · {selectedEval.patient.stage}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">แผนกคลินิก</span>
                  <span className="font-medium text-slate-900">{selectedEval.patient.clinic}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เวลาลงทะเบียน ER</span>
                  <span className="font-mono-tabular text-slate-900">
                    {new Date(selectedEval.patient.arrivalIso).toLocaleTimeString('th-TH')}
                  </span>
                </div>
                <div className="pt-1">
                  <div className="text-slate-500 text-xs mb-1">อาการสำคัญ</div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800">
                    {selectedEval.patient.chiefComplaint}
                  </div>
                </div>
              </div>

              <div
                className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
                  selectedEval.alertLevel === 'critical'
                    ? 'bg-red-50 text-red-800 border border-red-200'
                    : selectedEval.alertLevel === 'warning'
                      ? 'bg-amber-50 text-amber-900 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>ระบบติดตามอัตโนมัติ: {selectedEval.alertReason}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = selectedEval.patient;
                  setSelectedEval(null);
                  setWristbandPatient(target);
                  setWristbandOpen(true);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                พิมพ์สติ๊กเกอร์บาร์โค้ดสายรัดข้อมือ ({selectedEval.patient.queueCode})
              </button>
            </div>
          </div>
        </div>
      )}

      {wristbandOpen && (
        <PatientWristbandModal
          initialPatient={wristbandPatient}
          allPatients={patients}
          targets={targets}
          onClose={() => setWristbandOpen(false)}
        />
      )}
    </div>
  );
}
