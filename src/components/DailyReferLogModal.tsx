import React, { useState } from 'react';
import { Ambulance, CheckCircle2, Cloud, HardDrive, Save, X } from 'lucide-react';
import {
  ErActivePatient,
  ReferDestinationHospital,
  ReferLogStatus,
  ReferTransportType,
  TriageLevel,
} from '../types/er';
import { REFER_HOSPITAL_OPTIONS } from '../utils/referSummary';
import { TriageBadge } from './TriageBadge';

export const REFER_TRANSPORT_OPTIONS: ReferTransportType[] = [
  'รถ EMS รพ.ดอนพุด',
  'รถ Refer โรงพยาบาลแม่ข่าย',
  'ญาติ/รถส่วนตัว',
  'ประสาน 1669',
];

export const REFER_STATUS_OPTIONS: ReferLogStatus[] = [
  'กำลังประสานปลายทาง',
  'ส่งตัวออกเดินทางแล้ว',
  'ปลายทางรับผู้ป่วยแล้ว',
  'ยกเลิก/รักษาต่อที่ ER',
];

export interface SaveReferLogInput {
  referDate: string;
  referTime: string;
  patientQueueCode: string;
  patientLabel: string;
  triageLevel: TriageLevel;
  destinationHospital: ReferDestinationHospital;
  diagnosisOrReason: string;
  transportType: ReferTransportType;
  status: ReferLogStatus;
  authorName: string;
  notes: string;
}

interface DailyReferLogModalProps {
  patients: ErActivePatient[];
  initialPatient?: ErActivePatient | null;
  defaultAuthorName?: string;
  canPersistCloud: boolean;
  onSaveLog: (params: SaveReferLogInput) => Promise<void>;
  onClose: () => void;
}

function getLocalDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLocalTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function DailyReferLogModal({
  patients,
  initialPatient = null,
  defaultAuthorName = '',
  canPersistCloud,
  onSaveLog,
  onClose,
}: DailyReferLogModalProps) {
  const activePatients = patients.filter((p) => !p.isArchived);

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatient?.id ?? '',
  );
  const [referDate, setReferDate] = useState(getLocalDateStr);
  const [referTime, setReferTime] = useState(getLocalTimeStr);
  const [patientQueueCode, setPatientQueueCode] = useState(
    initialPatient?.queueCode ?? '',
  );
  const [patientLabel, setPatientLabel] = useState(
    initialPatient
      ? `${initialPatient.maskedLabel} (${initialPatient.sex} ${initialPatient.age} ปี)`
      : '',
  );
  const [triageLevel, setTriageLevel] = useState<TriageLevel>(
    initialPatient?.triageLevel ?? 2,
  );
  const [destinationHospital, setDestinationHospital] =
    useState<ReferDestinationHospital>('รพ.สระบุรี');
  const [diagnosisOrReason, setDiagnosisOrReason] = useState(
    initialPatient?.chiefComplaint ?? '',
  );
  const [transportType, setTransportType] =
    useState<ReferTransportType>('รถ EMS รพ.ดอนพุด');
  const [status, setStatus] = useState<ReferLogStatus>('กำลังประสานปลายทาง');
  const [authorName, setAuthorName] = useState(defaultAuthorName || 'พยาบาลเวร ER');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSelectActivePatient = (id: string) => {
    setSelectedPatientId(id);
    if (!id) return;
    const found = activePatients.find((p) => p.id === id);
    if (found) {
      setPatientQueueCode(found.queueCode);
      setPatientLabel(`${found.maskedLabel} (${found.sex} ${found.age} ปี)`);
      setTriageLevel(found.triageLevel);
      if (!diagnosisOrReason.trim()) {
        setDiagnosisOrReason(found.chiefComplaint);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientLabel.trim()) {
      setErrorMsg('กรุณาระบุชื่อย่อผู้ป่วย (ปกปิดตัวตนตาม PDPA)');
      return;
    }
    if (!diagnosisOrReason.trim()) {
      setErrorMsg('กรุณาระบุการวินิจฉัยหรือเหตุผลในการส่งต่อ');
      return;
    }
    if (!authorName.trim()) {
      setErrorMsg('กรุณาระบุชื่อผู้บันทึก / ผู้ประสานงาน');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      await onSaveLog({
        referDate,
        referTime,
        patientQueueCode: patientQueueCode.trim().slice(0, 32),
        patientLabel: patientLabel.trim().slice(0, 64),
        triageLevel,
        destinationHospital,
        diagnosisOrReason: diagnosisOrReason.trim().slice(0, 240),
        transportType,
        status,
        authorName: authorName.trim().slice(0, 100),
        notes: notes.trim().slice(0, 400),
      });
      onClose();
    } catch {
      setErrorMsg('บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Ambulance className="w-5 h-5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                บันทึกการส่งต่อผู้ป่วยไปโรงพยาบาลแม่ข่าย
              </h3>
              <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                {canPersistCloud ? (
                  <>
                    <Cloud className="w-3 h-3 text-emerald-300" />
                    <span>ซิงค์ประวัติออนไลน์ข้ามเวรทันที (PDPA Protected)</span>
                  </>
                ) : (
                  <>
                    <HardDrive className="w-3 h-3 text-amber-300" />
                    <span>บันทึกบนเครื่องนี้ (เข้าสู่ระบบเจ้าหน้าที่เพื่อซิงค์ Cloud)</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto text-sm">
          {/* Quick Pick Active ER Patient */}
          {activePatients.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ดึงข้อมูลจากผู้ป่วยใน ER ปัจจุบัน (ไม่บังคับ)
              </label>
              <select
                value={selectedPatientId}
                onChange={(e) => handleSelectActivePatient(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">-- เลือกผู้ป่วยจากกระดานเรียลไทม์ หรือกรอกเองด้านล่าง --</option>
                {activePatients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.queueCode} · {p.maskedLabel} (T{p.triageLevel}) · {p.chiefComplaint}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                วันที่ส่งต่อ
              </label>
              <input
                type="date"
                value={referDate}
                onChange={(e) => setReferDate(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เวลาส่งต่อ (น.)
              </label>
              <input
                type="time"
                value={referTime}
                onChange={(e) => setReferTime(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Queue Code & De-identified Label */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รหัสคิว ER
              </label>
              <input
                type="text"
                value={patientQueueCode}
                onChange={(e) => setPatientQueueCode(e.target.value)}
                maxLength={32}
                placeholder="เช่น ER-6903"
                className="w-full min-h-[42px] px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="sm:col-span-8">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ผู้ป่วย (ปกปิดตัวตน PDPA) *
              </label>
              <input
                type="text"
                value={patientLabel}
                onChange={(e) => setPatientLabel(e.target.value)}
                maxLength={64}
                required
                placeholder="เช่น คุณ ธ.น. (ชาย 31 ปี)"
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Triage Level & Destination Hospital */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ระดับ Triage
              </label>
              <div className="flex items-center gap-1.5">
                {([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setTriageLevel(lvl)}
                    className={`flex-1 min-h-[40px] rounded-lg border-2 flex items-center justify-center transition-all cursor-pointer ${
                      triageLevel === lvl
                        ? 'border-[#0F294A] bg-slate-100 scale-[1.03]'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <TriageBadge level={lvl} variant="compact" />
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                โรงพยาบาลแม่ข่ายปลายทาง *
              </label>
              <select
                value={destinationHospital}
                onChange={(e) =>
                  setDestinationHospital(e.target.value as ReferDestinationHospital)
                }
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {REFER_HOSPITAL_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Diagnosis / Reason */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              การวินิจฉัย / เหตุผลในการส่งต่อ *
            </label>
            <textarea
              value={diagnosisOrReason}
              onChange={(e) => setDiagnosisOrReason(e.target.value)}
              rows={2}
              maxLength={240}
              required
              placeholder="เช่น Suspected ACS / Head injury ต้องทำ CT Brain หรือพบแพทย์เฉพาะทาง"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Transport & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                การนำส่งผู้ป่วย
              </label>
              <select
                value={transportType}
                onChange={(e) => setTransportType(e.target.value as ReferTransportType)}
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {REFER_TRANSPORT_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                สถานะการส่งต่อ
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ReferLogStatus)}
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {REFER_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Author & Extra Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                แพทย์/พยาบาลผู้ประสาน *
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                maxLength={100}
                required
                placeholder="เช่น พญ. ..., พว. ..."
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุเพิ่มเติม (เช่น ผล Lab, ผู้รับเรื่องปลายทาง)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={400}
                placeholder="เช่น แพทย์เวร รพ.สระบุรี รับเคสแล้ว"
                className="w-full min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <CheckCircle2 className="w-4 h-4 animate-pulse" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>บันทึกประวัติส่งต่อ</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
