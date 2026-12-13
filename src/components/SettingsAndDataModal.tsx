import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Save,
  Server,
  Upload,
} from 'lucide-react';
import { AVAILABLE_MONTHS } from '../data/erSeedEngine';
import { ErTargetConfig, ErVisitRecord } from '../types/er';
import { downloadCsvTemplate, parseErVisitsCsv } from '../utils/csvHelper';

interface SettingsAndDataModalProps {
  targets: ErTargetConfig;
  isAdmin: boolean;
  isStaff: boolean;
  onSaveTargets: (next: ErTargetConfig) => Promise<void>;
  onImportMonthVisits: (monthKey: string, visits: ErVisitRecord[]) => Promise<void>;
  hosxpStatus: {
    lastSyncIso: string | null;
    keyConfigured: boolean;
    activeBufferedCount: number;
    totalIngested: number;
  };
  onSimulateHosxpPush: () => Promise<void>;
  isPushingHosxp: boolean;
}

export function SettingsAndDataHub({
  targets,
  isAdmin,
  isStaff,
  onSaveTargets,
  onImportMonthVisits,
  hosxpStatus,
  onSimulateHosxpPush,
  isPushingHosxp,
}: SettingsAndDataModalProps) {
  const [draft, setDraft] = useState<ErTargetConfig>(targets);
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetNotice, setTargetNotice] = useState<string | null>(null);

  const [importMonth, setImportMonth] = useState(AVAILABLE_MONTHS[0].monthKey);
  const [csvFeedback, setCsvFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTargets(true);
    setTargetNotice(null);
    try {
      await onSaveTargets(draft);
      setTargetNotice('บันทึกเป้าหมายตัวชี้วัดเรียบร้อยแล้ว');
    } catch (err) {
      setTargetNotice(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้',
      );
    } finally {
      setSavingTargets(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingCsv(true);
    setCsvFeedback(null);
    try {
      const text = await file.text();
      const { visits, error } = parseErVisitsCsv(text, importMonth);
      if (error || visits.length === 0) {
        setCsvFeedback({ ok: false, msg: error || 'ไม่พบข้อมูลที่นำเข้าได้' });
      } else {
        await onImportMonthVisits(importMonth, visits);
        setCsvFeedback({
          ok: true,
          msg: `นำเข้าข้อมูลจำนวน ${visits.length.toLocaleString()} ราย สำหรับเดือน ${importMonth} สำเร็จ`,
        });
      }
    } catch {
      setCsvFeedback({ ok: false, msg: 'เกิดข้อผิดพลาดระหว่างอ่านไฟล์ CSV' });
    } finally {
      setImportingCsv(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* HOSxP HIS REST API & Webhook Readiness */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0F294A] text-white px-4 py-3 flex items-center gap-2">
            <Server className="w-4 h-4" />
            <h3 className="text-sm font-semibold">จุดเชื่อมต่อ API สำหรับระบบ HOSxP (HIS Sync)</h3>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <p className="text-slate-600 leading-relaxed">
              เซิร์ฟเวอร์เปิดรับข้อมูลคิวผู้ป่วย ER แบบเรียลไทม์จาก HOSxP Gateway หรือสคริปต์ซิงค์ของโรงพยาบาลดอนพุดผ่าน REST API และสตรีม SSE อัตโนมัติ
            </p>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 font-mono-tabular">
              <div className="flex justify-between">
                <span className="text-slate-500">Endpoint (POST):</span>
                <span className="font-semibold text-slate-900">/api/hosxp/ingest</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Live Stream (SSE):</span>
                <span className="font-semibold text-slate-900">/api/hosxp/stream</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">API Key Protection:</span>
                <span className={hosxpStatus.keyConfigured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {hosxpStatus.keyConfigured ? 'เปิดใช้ HOSXP_API_KEY แล้ว' : 'โหมดทดสอบ (ตั้ง HOSXP_API_KEY ใน Secrets ก่อนใช้งานจริง)'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">จำนวนรายการที่ซิงค์สะสม:</span>
                <span className="font-semibold text-slate-900">
                  {hosxpStatus.totalIngested} ราย (คงค้าง {hosxpStatus.activeBufferedCount} ราย)
                </span>
              </div>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-lg p-3 font-mono text-[11px] overflow-x-auto">
              <pre>{`POST /api/hosxp/ingest
Content-Type: application/json
Authorization: Bearer <HOSXP_API_KEY>

{
  "queueCode": "ER-6988",
  "maskedLabel": "คุณ ก.ข.",
  "age": 58, "sex": "ชาย",
  "triageLevel": 2, "zone": "Acute Care",
  "bedLabel": "AC-01", "clinic": "อายุรกรรม",
  "chiefComplaint": "Chest pain",
  "stage": "รอพบแพทย์",
  "arrivalIso": "${new Date().toISOString()}"
}`}</pre>
            </div>

            <button
              type="button"
              onClick={onSimulateHosxpPush}
              disabled={isPushingHosxp}
              className="min-h-[44px] w-full px-4 py-2 rounded-lg bg-[#0F294A] text-white font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isPushingHosxp ? 'กำลังส่งข้อมูลทดสอบ...' : 'ทดสอบส่งข้อมูล HOSxP เข้า API ทันที'}
            </button>
          </div>
        </section>

        {/* CSV Import Panel */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0F294A] text-white px-4 py-3 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            <h3 className="text-sm font-semibold">นำเข้าข้อมูลผู้ป่วยรายเดือนจากไฟล์ CSV / Excel</h3>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <p className="text-slate-600 leading-relaxed">
              สามารถส่งออกข้อมูล ER จาก HOSxP เป็นไฟล์ CSV (ไม่ใส่ชื่อ-นามสกุลและเลขบัตรประชาชน) แล้วนำเข้าเพื่อประมวลผลตัวชี้วัดทั้ง 16 หมวดและภาพจำลองรายนาทีได้ทันที
            </p>

            <div className="space-y-2">
              <label className="block font-medium text-slate-700" htmlFor="csv-month-select">
                เลือกเดือนปลายทางสำหรับข้อมูลที่นำเข้า
              </label>
              <select
                id="csv-month-select"
                value={importMonth}
                onChange={(e) => setImportMonth(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {AVAILABLE_MONTHS.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.thaiLabel} ({m.monthKey})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={downloadCsvTemplate}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                ดาวน์โหลดไฟล์ตัวอย่าง CSV
              </button>

              <label className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{importingCsv ? 'กำลังนำเข้า...' : 'เลือกไฟล์ CSV เพื่อนำเข้า'}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFile}
                  disabled={importingCsv}
                  className="hidden"
                />
              </label>
            </div>

            {!isStaff && (
              <p className="text-[11px] text-amber-700">
                * หากยังไม่ได้เข้าสู่ระบบเจ้าหน้าที่ ข้อมูล CSV จะแสดงผลในเซสชันปัจจุบัน (เข้าสู่ระบบด้วยบัญชีเจ้าหน้าที่เพื่อบันทึกขึ้นฐานข้อมูลกลาง)
              </p>
            )}

            {csvFeedback && (
              <div
                className={`p-3 rounded-lg border flex items-center gap-2 ${
                  csvFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{csvFeedback.msg}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* MOPH Targets Configuration */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" />
            <h3 className="text-sm font-semibold">
              ตั้งค่าเกณฑ์เป้าหมายตัวชี้วัดห้องฉุกเฉิน (มาตรฐาน สธ. ปรับแต่งได้)
            </h3>
          </div>
          {!isAdmin && (
            <span className="text-[11px] text-amber-200">
              บันทึกในหน้านี้ได้ทันที (เข้าสู่ระบบผู้ดูแลเพื่อซิงค์ถาวรลงฐานข้อมูลกลาง)
            </span>
          )}
        </div>

        <form onSubmit={handleSaveTargets} className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">ชื่อโรงพยาบาล</span>
              <input
                type="text"
                value={draft.hospitalName}
                onChange={(e) => setDraft({ ...draft, hospitalName: e.target.value })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">จำนวนเตียงรองรับใน ER</span>
              <input
                type="number"
                min={1}
                max={200}
                value={draft.erBedCapacity}
                onChange={(e) => setDraft({ ...draft, erBedCapacity: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">รอแพทย์ Triage 2 สูงสุด (นาที)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={draft.triage2MaxWaitMin}
                onChange={(e) => setDraft({ ...draft, triage2MaxWaitMin: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">รอแพทย์ Triage 3 สูงสุด (นาที)</span>
              <input
                type="number"
                min={1}
                max={240}
                value={draft.triage3MaxWaitMin}
                onChange={(e) => setDraft({ ...draft, triage3MaxWaitMin: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">อยู่ใน ER &gt; 4 ชม. ไม่เกิน (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={draft.losOver4hMaxPct}
                onChange={(e) => setDraft({ ...draft, losOver4hMaxPct: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">อยู่ใน ER &gt; 6 ชม. ไม่เกิน (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={draft.losOver6hMaxPct}
                onChange={(e) => setDraft({ ...draft, losOver6hMaxPct: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">Under-triage ไม่เกิน (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={draft.underTriageMaxPct}
                onChange={(e) => setDraft({ ...draft, underTriageMaxPct: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 font-medium">กลับมาซ้ำ 48 ชม. ไม่เกิน (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={draft.revisit48hMaxPct}
                onChange={(e) => setDraft({ ...draft, revisit48hMaxPct: Number(e.target.value) })}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="text-xs text-emerald-700 font-medium">
              {targetNotice}
            </div>
            <button
              type="submit"
              disabled={savingTargets}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingTargets ? 'กำลังบันทึก...' : 'บันทึกค่าเป้าหมาย สธ.'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
