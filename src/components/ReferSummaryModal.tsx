import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Send, X } from 'lucide-react';
import { ErTargetConfig } from '../types/er';
import { ActivePatientAlertEvaluation } from '../utils/erAnalytics';
import {
  buildReferSummaryText,
  copyTextToClipboard,
  QUICK_TREATMENT_SNIPPETS,
  REFER_HOSPITAL_OPTIONS,
} from '../utils/referSummary';
import { TriageBadge } from './TriageBadge';

interface ReferSummaryModalProps {
  evalItem: ActivePatientAlertEvaluation;
  targets: ErTargetConfig;
  currentShiftDoctor?: {
    doctorName: string;
    ext: string;
  };
  onClose: () => void;
}

export function ReferSummaryModal({
  evalItem,
  targets,
  currentShiftDoctor,
  onClose,
}: ReferSummaryModalProps) {
  const [destination, setDestination] = useState<string>(REFER_HOSPITAL_OPTIONS[0]);
  const [vitalSigns, setVitalSigns] = useState('');
  const [prelimDiagnosis, setPrelimDiagnosis] = useState('');
  const [treatmentGiven, setTreatmentGiven] = useState('');
  const [referReason, setReferReason] = useState(
    evalItem.patient.triageLevel <= 2
      ? 'ผู้ป่วยวิกฤต/ฉุกเฉิน ต้องการศักยภาพและแพทย์เฉพาะทางประเมินเร่งด่วน'
      : 'ส่งประเมินและรักษาต่อตามศักยภาพโรงพยาบาลแม่ข่าย',
  );
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const generatedText = useMemo(
    () =>
      buildReferSummaryText({
        evalItem,
        targets,
        destinationHospital: destination,
        vitalSigns,
        prelimDiagnosis,
        treatmentGiven,
        referReason,
        doctorName: currentShiftDoctor?.doctorName ?? '',
        doctorExt: currentShiftDoctor?.ext ?? '',
      }),
    [
      evalItem,
      targets,
      destination,
      vitalSigns,
      prelimDiagnosis,
      treatmentGiven,
      referReason,
      currentShiftDoctor,
    ],
  );

  const displayedText = customDraft ?? generatedText;

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2600);
    return () => clearTimeout(t);
  }, [copied]);

  const handleToggleSnippet = (snippet: string) => {
    setCustomDraft(null);
    setTreatmentGiven((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      if (trimmed.includes(snippet)) return trimmed;
      return `${trimmed}, ${snippet}`;
    });
  };

  const handleCopy = async () => {
    setCopyError(false);
    const ok = await copyTextToClipboard(displayedText);
    if (ok) {
      setCopied(true);
    } else {
      setCopyError(true);
    }
  };

  const p = evalItem.patient;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2 sm:hidden shrink-0" />

        {/* Header */}
        <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <TriageBadge level={p.triageLevel} variant="compact" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                ข้อความสรุปส่งต่อผู้ป่วย (Refer Summary)
              </h3>
              <div className="text-xs text-slate-300 font-mono-tabular truncate">
                {p.queueCode} · {p.maskedLabel} ({p.sex} {p.age} ปี) · {p.bedLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="refer-dest"
                className="block font-semibold text-slate-700 mb-1"
              >
                โรงพยาบาลปลายทาง (แม่ข่าย)
              </label>
              <select
                id="refer-dest"
                value={destination}
                onChange={(e) => {
                  setCustomDraft(null);
                  setDestination(e.target.value);
                }}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {REFER_HOSPITAL_OPTIONS.map((hosp) => (
                  <option key={hosp} value={hosp}>
                    {hosp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="refer-vs"
                className="block font-semibold text-slate-700 mb-1"
              >
                สัญญาณชีพ (V/S) — เว้นว่างได้
              </label>
              <input
                id="refer-vs"
                type="text"
                value={vitalSigns}
                onChange={(e) => {
                  setCustomDraft(null);
                  setVitalSigns(e.target.value);
                }}
                placeholder="เช่น BP 110/70, PR 98, RR 22, SpO2 96%"
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="refer-dx"
                className="block font-semibold text-slate-700 mb-1"
              >
                การวินิจฉัย / สงสัยเบื้องต้น (Imp)
              </label>
              <input
                id="refer-dx"
                type="text"
                value={prelimDiagnosis}
                onChange={(e) => {
                  setCustomDraft(null);
                  setPrelimDiagnosis(e.target.value);
                }}
                placeholder="เช่น R/O ACS, Acute Stroke, Head Injury"
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="refer-reason"
                className="block font-semibold text-slate-700 mb-1"
              >
                เหตุผลในการส่งต่อ
              </label>
              <input
                id="refer-reason"
                type="text"
                value={referReason}
                onChange={(e) => {
                  setCustomDraft(null);
                  setReferReason(e.target.value);
                }}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="refer-tx"
              className="block font-semibold text-slate-700 mb-1"
            >
              การรักษา / หัตถการที่ให้แล้ว (แตะเพิ่มด่วนได้)
            </label>
            <input
              id="refer-tx"
              type="text"
              value={treatmentGiven}
              onChange={(e) => {
                setCustomDraft(null);
                setTreatmentGiven(e.target.value);
              }}
              placeholder="พิมพ์หรือแตะปุ่มลัดด้านล่างเพื่อเติมข้อมูล..."
              className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_TREATMENT_SNIPPETS.map((sn) => (
                <button
                  key={sn}
                  type="button"
                  onClick={() => handleToggleSnippet(sn)}
                  className="min-h-[34px] px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  + {sn}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="refer-preview"
                className="font-bold text-[#0F294A] flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                ตัวอย่างข้อความพร้อมส่งทาง LINE / ระบบส่งต่อ (แก้ไขตรงนี้ได้)
              </label>
              {customDraft !== null && (
                <button
                  type="button"
                  onClick={() => setCustomDraft(null)}
                  className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  รีเซ็ตข้อความอัตโนมัติ
                </button>
              )}
            </div>
            <textarea
              id="refer-preview"
              rows={10}
              value={displayedText}
              onChange={(e) => setCustomDraft(e.target.value)}
              className="w-full p-3 border border-slate-300 rounded-lg bg-slate-50 text-xs leading-relaxed text-slate-900 font-sans focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {copyError && (
              <p className="mt-1.5 text-[11px] text-red-700 font-medium">
                เบราว์เซอร์จำกัดการคัดลอกอัตโนมัติ กรุณากดค้างหรือเลือกข้อความในช่องด้านบนเพื่อคัดลอก
              </p>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-slate-500">
            คัดลอกแล้วสามารถนำไปวาง (Paste) ในกลุ่ม LINE ส่งต่อ หรือระบบ Refer ได้ทันที
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              ปิด
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                copied
                  ? 'bg-emerald-900 hover:bg-emerald-900'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>คัดลอกเรียบร้อย!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>คัดลอกส่งต่อ LINE / Refer</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
