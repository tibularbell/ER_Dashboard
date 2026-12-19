import { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  Eye,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  ErActivePatient,
  PatientNeuroAssessment,
  PupilReactivity,
} from '../types/er';
import {
  GCS_EYE_OPTIONS,
  GCS_MOTOR_OPTIONS,
  GCS_VERBAL_OPTIONS,
  PUPIL_REACT_META,
  PUPIL_REACT_ORDER,
  PUPIL_SIZES_MM,
  classifyGcsSeverity,
  computeGcsTotal,
  evaluatePupilAlert,
  formatGcsBreakdown,
  formatGcsTotalText,
} from '../utils/gcsNeuro';
import { TriageBadge } from './TriageBadge';

export interface SaveNeuroAssessmentInput {
  patientId: string;
  eye: 1 | 2 | 3 | 4;
  verbal: 1 | 2 | 3 | 4 | 5;
  verbalIntubated: boolean;
  motor: 1 | 2 | 3 | 4 | 5 | 6;
  totalScore: number;
  pupilRightMm: number;
  pupilRightReact: PupilReactivity;
  pupilLeftMm: number;
  pupilLeftReact: PupilReactivity;
  note: string;
  assessedBy: string;
}

interface QuickNeuroModalProps {
  patient: ErActivePatient;
  initial?: PatientNeuroAssessment | null;
  defaultAuthorName?: string;
  canPersistCloud: boolean;
  onSave: (input: SaveNeuroAssessmentInput) => void;
  onClose: () => void;
}

function PupilVisualPreview({
  sideLabel,
  mm,
  react,
}: {
  sideLabel: string;
  mm: number;
  react: PupilReactivity;
}) {
  // Visual diameter scaled from 1mm -> 8px up to 8mm -> 34px inside a 46px iris ring
  const innerPx = Math.round(6 + ((mm - 1) / 7) * 28);
  const isClosed = react === 'Closed';
  const isFixed = react === 'Fixed';

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-colors ${
          isClosed
            ? 'bg-slate-200 border-slate-400'
            : isFixed
              ? 'bg-red-50 border-red-600'
              : react === 'Sluggish'
                ? 'bg-amber-50 border-amber-500'
                : 'bg-sky-50 border-[#0F294A]/40'
        }`}
      >
        {isClosed ? (
          <div className="w-7 h-0.5 bg-slate-500 rounded-full" />
        ) : (
          <div
            style={{ width: `${innerPx}px`, height: `${innerPx}px` }}
            className={`rounded-full transition-all duration-150 ${
              isFixed ? 'bg-red-950 ring-2 ring-red-500' : 'bg-slate-950'
            }`}
          />
        )}
      </div>
      <div className="text-[11px] font-bold text-slate-800 font-mono-tabular whitespace-nowrap">
        {sideLabel}: {isClosed ? 'ปิดตา' : `${mm}mm`}
      </div>
      <div className="text-[10px] font-semibold text-slate-600 whitespace-nowrap">
        {PUPIL_REACT_META[react].shortLabel}
      </div>
    </div>
  );
}

export function QuickNeuroModal({
  patient,
  initial,
  defaultAuthorName = '',
  canPersistCloud,
  onSave,
  onClose,
}: QuickNeuroModalProps) {
  const [eye, setEye] = useState<1 | 2 | 3 | 4>(initial?.eye ?? 4);
  const [verbal, setVerbal] = useState<1 | 2 | 3 | 4 | 5>(initial?.verbal ?? 5);
  const [verbalIntubated, setVerbalIntubated] = useState<boolean>(
    initial?.verbalIntubated ?? false,
  );
  const [motor, setMotor] = useState<1 | 2 | 3 | 4 | 5 | 6>(initial?.motor ?? 6);
  const [pupilRightMm, setPupilRightMm] = useState<number>(initial?.pupilRightMm ?? 3);
  const [pupilRightReact, setPupilRightReact] = useState<PupilReactivity>(
    initial?.pupilRightReact ?? 'RTL',
  );
  const [pupilLeftMm, setPupilLeftMm] = useState<number>(initial?.pupilLeftMm ?? 3);
  const [pupilLeftReact, setPupilLeftReact] = useState<PupilReactivity>(
    initial?.pupilLeftReact ?? 'RTL',
  );
  const [note, setNote] = useState<string>(initial?.note ?? '');
  const [assessedBy, setAssessedBy] = useState<string>(
    initial?.assessedBy || defaultAuthorName || 'พยาบาลเวร ER',
  );

  const totalScore = computeGcsTotal(eye, verbal, motor, verbalIntubated);
  const severity = classifyGcsSeverity(totalScore, verbalIntubated);
  const breakdown = formatGcsBreakdown({ eye, verbal, motor, verbalIntubated });
  const totalText = formatGcsTotalText({ totalScore, verbalIntubated });
  const pupilAlert = evaluatePupilAlert({
    pupilRightMm,
    pupilRightReact,
    pupilLeftMm,
    pupilLeftReact,
  });

  const handlePresetNormal = () => {
    setEye(4);
    setVerbal(5);
    setVerbalIntubated(false);
    setMotor(6);
    setPupilRightMm(3);
    setPupilRightReact('RTL');
    setPupilLeftMm(3);
    setPupilLeftReact('RTL');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      patientId: patient.id,
      eye,
      verbal,
      verbalIntubated,
      motor,
      totalScore,
      pupilRightMm,
      pupilRightReact,
      pupilLeftMm,
      pupilLeftReact,
      note: note.trim().slice(0, 160),
      assessedBy: assessedBy.trim().slice(0, 100) || 'ทีม ER ร.พ.ดอนพุด',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 text-white flex items-center justify-between gap-3 shrink-0 ${
            patient.triageLevel === 1 ? 'bg-red-900' : 'bg-[#0F294A]'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Brain className="w-4 h-4 text-amber-300 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold truncate">
                ประเมิน GCS &amp; รูม่านตา (Pupil Size) แบบรวดเร็ว
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-white/85">
              <TriageBadge level={patient.triageLevel} variant="compact" />
              <span className="font-mono-tabular font-bold">{patient.queueCode}</span>
              <span>· {patient.maskedLabel}</span>
              <span>· {patient.bedLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Live GCS Score Summary + Normal Preset */}
          <div
            className={`p-3.5 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${severity.panelLight}`}
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wide opacity-80">
                  ผลรวม GCS
                </span>
                <span className="text-2xl font-black font-mono-tabular leading-none">
                  {totalText}
                  {!verbalIntubated && (
                    <span className="text-sm font-semibold opacity-70">/15</span>
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/80 border border-current/20 text-xs font-bold font-mono-tabular">
                  {breakdown}
                </span>
                <span className="text-xs font-extrabold">{severity.label}</span>
              </div>
              <p className="text-[11px] font-medium leading-snug">{severity.clinicalHint}</p>
            </div>

            <button
              type="button"
              onClick={handlePresetNormal}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ค่าปกติ (15 / R3·L3 RTL)
            </button>
          </div>

          {/* E / V / M Rapid Touch Grids */}
          <div className="space-y-3">
            {/* Eye (E) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#0F294A]">
                <span>E · Eye Opening (การลืมตา)</span>
                <span className="font-mono-tabular">คะแนนที่เลือก: E{eye}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {GCS_EYE_OPTIONS.map((opt) => {
                  const active = eye === opt.score;
                  return (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => setEye(opt.score)}
                      className={`min-h-[46px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F294A] text-white border-[#0F294A] shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-xs font-black font-mono-tabular">
                        E{opt.score}
                      </div>
                      <div
                        className={`text-[11px] leading-tight mt-0.5 ${
                          active ? 'text-slate-100' : 'text-slate-600'
                        }`}
                      >
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Verbal (V) */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0F294A]">
                <span>V · Verbal Response (การพูด/ตอบสนอง)</span>
                <button
                  type="button"
                  onClick={() => setVerbalIntubated((prev) => !prev)}
                  className={`min-h-[30px] px-2.5 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${
                    verbalIntubated
                      ? 'bg-red-700 text-white border-red-800'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {verbalIntubated ? '✓ ใส่ท่อช่วยหายใจ V(T)' : 'ใส่ท่อช่วยหายใจ V(T)'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {GCS_VERBAL_OPTIONS.map((opt) => {
                  const active = !verbalIntubated && verbal === opt.score;
                  return (
                    <button
                      key={opt.score}
                      type="button"
                      disabled={verbalIntubated}
                      onClick={() => {
                        setVerbalIntubated(false);
                        setVerbal(opt.score);
                      }}
                      className={`min-h-[46px] px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-[#0F294A] text-white border-[#0F294A] shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-xs font-black font-mono-tabular">
                        V{opt.score}
                      </div>
                      <div
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-slate-100' : 'text-slate-600'
                        }`}
                      >
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Motor (M) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#0F294A]">
                <span>M · Motor Response (การเคลื่อนไหว)</span>
                <span className="font-mono-tabular">คะแนนที่เลือก: M{motor}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {GCS_MOTOR_OPTIONS.map((opt) => {
                  const active = motor === opt.score;
                  return (
                    <button
                      key={opt.score}
                      type="button"
                      onClick={() => setMotor(opt.score)}
                      className={`min-h-[46px] px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F294A] text-white border-[#0F294A] shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-xs font-black font-mono-tabular">
                        M{opt.score}
                      </div>
                      <div
                        className={`text-[11px] leading-tight mt-0.5 ${
                          active ? 'text-slate-100' : 'text-slate-600'
                        }`}
                      >
                        {opt.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bilateral Pupil Size & Reactivity */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F294A]">
                <Eye className="w-4 h-4" />
                <span>ขนาดและปฏิกิริยาของรูม่านตา (Pupil Size · mm)</span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                  pupilAlert.isAlert
                    ? 'bg-red-700 text-white border-red-800'
                    : pupilAlert.hasSluggish
                      ? 'bg-amber-50 text-amber-950 border-amber-300'
                      : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                }`}
              >
                {pupilAlert.isAlert && <AlertTriangle className="w-3 h-3" />}
                {pupilAlert.message}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              {/* Visual Symmetry Preview */}
              <div className="md:col-span-4 p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-around">
                <PupilVisualPreview
                  sideLabel="Rt (ขวา)"
                  mm={pupilRightMm}
                  react={pupilRightReact}
                />
                <div className="h-12 w-px bg-slate-200" />
                <PupilVisualPreview
                  sideLabel="Lt (ซ้าย)"
                  mm={pupilLeftMm}
                  react={pupilLeftReact}
                />
              </div>

              {/* Right & Left Controls */}
              <div className="md:col-span-8 space-y-2.5">
                {/* Right Eye */}
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>ตาขวา (Right / Rt)</span>
                    <span className="font-mono-tabular text-[#0F294A]">
                      {pupilRightReact === 'Closed'
                        ? 'ปิด/ประเมินไม่ได้'
                        : `${pupilRightMm} mm · ${PUPIL_REACT_META[pupilRightReact].shortLabel}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {PUPIL_SIZES_MM.map((sz) => (
                      <button
                        key={`rt-${sz}`}
                        type="button"
                        onClick={() => {
                          setPupilRightMm(sz);
                          if (pupilRightReact === 'Closed') setPupilRightReact('RTL');
                        }}
                        className={`min-h-[36px] rounded-md border text-xs font-bold font-mono-tabular cursor-pointer transition-colors ${
                          pupilRightReact !== 'Closed' && pupilRightMm === sz
                            ? 'bg-[#0F294A] text-white border-[#0F294A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {PUPIL_REACT_ORDER.map((rk) => {
                      const active = pupilRightReact === rk;
                      return (
                        <button
                          key={`rt-r-${rk}`}
                          type="button"
                          onClick={() => setPupilRightReact(rk)}
                          className={`min-h-[34px] px-1 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? rk === 'Fixed'
                                ? 'bg-red-700 text-white border-red-800'
                                : rk === 'Sluggish'
                                  ? 'bg-amber-400 text-slate-950 border-amber-600'
                                  : rk === 'RTL'
                                    ? 'bg-emerald-700 text-white border-emerald-800'
                                    : 'bg-slate-700 text-white border-slate-800'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {PUPIL_REACT_META[rk].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Left Eye */}
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>ตาซ้าย (Left / Lt)</span>
                    <span className="font-mono-tabular text-[#0F294A]">
                      {pupilLeftReact === 'Closed'
                        ? 'ปิด/ประเมินไม่ได้'
                        : `${pupilLeftMm} mm · ${PUPIL_REACT_META[pupilLeftReact].shortLabel}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {PUPIL_SIZES_MM.map((sz) => (
                      <button
                        key={`lt-${sz}`}
                        type="button"
                        onClick={() => {
                          setPupilLeftMm(sz);
                          if (pupilLeftReact === 'Closed') setPupilLeftReact('RTL');
                        }}
                        className={`min-h-[36px] rounded-md border text-xs font-bold font-mono-tabular cursor-pointer transition-colors ${
                          pupilLeftReact !== 'Closed' && pupilLeftMm === sz
                            ? 'bg-[#0F294A] text-white border-[#0F294A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {PUPIL_REACT_ORDER.map((rk) => {
                      const active = pupilLeftReact === rk;
                      return (
                        <button
                          key={`lt-r-${rk}`}
                          type="button"
                          onClick={() => setPupilLeftReact(rk)}
                          className={`min-h-[34px] px-1 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? rk === 'Fixed'
                                ? 'bg-red-700 text-white border-red-800'
                                : rk === 'Sluggish'
                                  ? 'bg-amber-400 text-slate-950 border-amber-600'
                                  : rk === 'RTL'
                                    ? 'bg-emerald-700 text-white border-emerald-800'
                                    : 'bg-slate-700 text-white border-slate-800'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {PUPIL_REACT_META[rk].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Note & Assessor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                หมายเหตุทางระบบประสาท (ถ้ามี)
              </label>
              <input
                type="text"
                maxLength={160}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น แขนขาซ้ายอ่อนแรง, พูดไม่ชัด, ชักเกร็ง"
                className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ผู้ประเมิน
              </label>
              <input
                type="text"
                maxLength={100}
                value={assessedBy}
                onChange={(e) => setAssessedBy(e.target.value)}
                placeholder="ชื่อแพทย์/พยาบาลผู้ประเมิน"
                className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <span className="text-[11px] text-slate-500">
              {canPersistCloud
                ? 'บันทึกซิงก์เข้าฐานข้อมูลกลางแบบเรียลไทม์'
                : 'บันทึกไว้บนอุปกรณ์นี้ (เข้าสู่ระบบเพื่อซิงก์ทุกเครื่อง)'}
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {initial ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                <span>บันทึก GCS ({totalText}) &amp; Pupil</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
