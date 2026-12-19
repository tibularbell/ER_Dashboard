import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Barcode,
  Check,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ErActivePatient, ErTargetConfig, TriageLevel } from '../types/er';
import { generateCode128B } from '../utils/barcode128';

interface PatientWristbandModalProps {
  initialPatient: ErActivePatient | null;
  allPatients: ErActivePatient[];
  targets: ErTargetConfig;
  onClose: () => void;
}

type StickerFormat = 'wristband' | 'label80x40';
type PrintScope = 'single' | 't12' | 'all';
type AllergyMode = 'unknown' | 'nka' | 'allergy';

const TRIAGE_WRISTBAND_STYLE: Record<
  TriageLevel,
  { label: string; bgHex: string; bgClass: string; textClass: string }
> = {
  1: {
    label: 'T1 วิกฤต',
    bgHex: '#B91C1C',
    bgClass: 'bg-[#B91C1C]',
    textClass: 'text-white',
  },
  2: {
    label: 'T2 ฉุกเฉิน',
    bgHex: '#F97316',
    bgClass: 'bg-[#F97316]',
    textClass: 'text-slate-950',
  },
  3: {
    label: 'T3 เร่งด่วน',
    bgHex: '#FDE047',
    bgClass: 'bg-[#FDE047]',
    textClass: 'text-slate-950',
  },
  4: {
    label: 'T4 กึ่งเร่งด่วน',
    bgHex: '#15803D',
    bgClass: 'bg-[#15803D]',
    textClass: 'text-white',
  },
  5: {
    label: 'T5 ไม่เร่งด่วน',
    bgHex: '#1D4ED8',
    bgClass: 'bg-[#1D4ED8]',
    textClass: 'text-white',
  },
};

function BarcodeGraphic({
  code,
  height = 38,
}: {
  code: string;
  height?: number;
}) {
  const model = useMemo(() => generateCode128B(code), [code]);
  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${model.totalWidth} ${height}`}
        className="w-full h-9 bg-white"
        preserveAspectRatio="none"
        role="img"
        aria-label={`บาร์โค้ด ${model.encodedText}`}
      >
        <rect x="0" y="0" width={model.totalWidth} height={height} fill="#FFFFFF" />
        {model.bars.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={0}
            width={b.width}
            height={height}
            fill="#0F172A"
          />
        ))}
      </svg>
      <div className="text-[10px] font-mono-tabular font-bold tracking-widest text-slate-900 mt-0.5">
        {model.encodedText}
      </div>
    </div>
  );
}

function WristbandStickerCard({
  patient,
  hospitalName,
  format,
  allergyText,
  hasDrugAllergy,
}: {
  patient: ErActivePatient;
  hospitalName: string;
  format: StickerFormat;
  allergyText: string;
  hasDrugAllergy: boolean;
}) {
  const tStyle = TRIAGE_WRISTBAND_STYLE[patient.triageLevel];
  const arrivalDate = new Date(patient.arrivalIso);
  const arrivalTimeStr = Number.isNaN(arrivalDate.getTime())
    ? '--:--'
    : arrivalDate.toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });
  const arrivalDateStr = Number.isNaN(arrivalDate.getTime())
    ? ''
    : arrivalDate.toLocaleDateString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: '2-digit',
      });

  const barcodeValue = `DP-${patient.queueCode.replace(/\s+/g, '')}`;

  if (format === 'label80x40') {
    return (
      <div className="bg-white border-2 border-slate-900 rounded-md p-2.5 w-full max-w-[320px] text-slate-900 print-break-inside-avoid">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-300">
          <div className="text-[10px] font-bold text-[#0F294A] truncate">
            {hospitalName} · ER
          </div>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono-tabular shrink-0 ${tStyle.bgClass} ${tStyle.textClass}`}
          >
            {tStyle.label}
          </span>
        </div>

        <div className="pt-1.5 flex items-baseline justify-between gap-2">
          <div className="text-sm font-bold text-slate-950 truncate">
            {patient.maskedLabel}
          </div>
          <div className="text-xs font-mono-tabular font-bold text-slate-800 shrink-0">
            {patient.sex} {patient.age} ปี
          </div>
        </div>

        <div className="text-[11px] text-slate-700 flex items-center justify-between gap-2 mt-0.5">
          <span className="font-mono-tabular font-semibold">
            คิว {patient.queueCode} · เตียง {patient.bedLabel}
          </span>
          <span className="font-mono-tabular text-[10px] text-slate-500">
            {arrivalDateStr} {arrivalTimeStr}
          </span>
        </div>

        <div
          className={`mt-1.5 px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 ${
            hasDrugAllergy
              ? 'bg-red-50 border border-red-400 text-red-900'
              : 'bg-slate-50 border border-slate-300 text-slate-700'
          }`}
        >
          {hasDrugAllergy && <AlertTriangle className="w-3 h-3 text-red-700 shrink-0" />}
          <span className="truncate">{allergyText}</span>
        </div>

        <div className="mt-2 pt-1.5 border-t border-dashed border-slate-300">
          <BarcodeGraphic code={barcodeValue} height={32} />
        </div>
      </div>
    );
  }

  // Adult ER Wristband Format (25 x 240 mm horizontal band layout)
  return (
    <div className="bg-white border-2 border-slate-900 rounded-lg overflow-hidden w-full text-slate-900 flex items-stretch print-break-inside-avoid">
      {/* Left Clasp / Fastener Margin */}
      <div className="w-7 bg-slate-100 border-r border-dashed border-slate-400 flex flex-col items-center justify-center gap-1.5 shrink-0">
        <span className="w-2.5 h-2.5 rounded-full border border-slate-500 bg-white" />
        <span className="w-2.5 h-2.5 rounded-full border border-slate-500 bg-white" />
      </div>

      {/* Triage Color Indicator Endcap */}
      <div
        className={`w-14 px-1.5 py-2 flex flex-col items-center justify-center text-center shrink-0 ${tStyle.bgClass} ${tStyle.textClass}`}
      >
        <div className="text-base font-extrabold font-mono-tabular leading-none">
          T{patient.triageLevel}
        </div>
        <div className="text-[9px] font-bold mt-1 leading-tight">
          {tStyle.label.replace(`T${patient.triageLevel} `, '')}
        </div>
      </div>

      {/* Core Patient Identification Strip */}
      <div className="flex-1 min-w-0 px-3 py-2 flex flex-col justify-between gap-1">
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600 border-b border-slate-200 pb-0.5">
          <span className="font-bold text-[#0F294A] truncate">
            {hospitalName} · ห้องอุบัติเหตุและฉุกเฉิน (ER)
          </span>
          <span className="font-mono-tabular shrink-0">
            รับเข้า {arrivalDateStr} {arrivalTimeStr} น.
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-sm sm:text-base font-extrabold text-slate-950">
            {patient.maskedLabel}
          </span>
          <span className="text-xs font-bold text-slate-800 font-mono-tabular">
            {patient.sex} · {patient.age} ปี
          </span>
          <span className="text-xs font-bold text-[#0F294A] font-mono-tabular">
            {patient.queueCode}
          </span>
          <span className="text-xs font-semibold text-slate-700 font-mono-tabular">
            เตียง {patient.bedLabel} ({patient.zone})
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <span className="text-slate-600">
            คลินิก: <strong className="text-slate-900">{patient.clinic}</strong>
          </span>
          <span
            className={`px-2 py-0.5 rounded font-semibold ${
              hasDrugAllergy
                ? 'bg-red-100 text-red-900 border border-red-300'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {allergyText}
          </span>
        </div>
      </div>

      {/* Scannable Code 128B Barcode Zone */}
      <div className="w-44 sm:w-48 px-2.5 py-2 border-l border-slate-200 bg-white flex flex-col justify-center shrink-0">
        <BarcodeGraphic code={barcodeValue} height={38} />
      </div>
    </div>
  );
}

export function PatientWristbandModal({
  initialPatient,
  allPatients,
  targets,
  onClose,
}: PatientWristbandModalProps) {
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatient?.id ?? allPatients[0]?.id ?? '',
  );
  const [printScope, setPrintScope] = useState<PrintScope>(
    initialPatient ? 'single' : 't12',
  );
  const [format, setFormat] = useState<StickerFormat>('wristband');
  const [copies, setCopies] = useState<number>(1);
  const [allergyMode, setAllergyMode] = useState<AllergyMode>('unknown');
  const [customAllergy, setCustomAllergy] = useState<string>('แพ้ยา Penicillin / NSAIDs');

  const selectedPatient =
    allPatients.find((p) => p.id === selectedPatientId) ??
    initialPatient ??
    allPatients[0] ??
    null;

  const targetPatients = useMemo(() => {
    if (printScope === 'single') {
      return selectedPatient ? [selectedPatient] : [];
    }
    if (printScope === 't12') {
      return allPatients.filter((p) => !p.isArchived && p.triageLevel <= 2);
    }
    return allPatients.filter((p) => !p.isArchived);
  }, [printScope, selectedPatient, allPatients]);

  const expandedStickers = useMemo(() => {
    const out: { key: string; patient: ErActivePatient }[] = [];
    const effectiveCopies = printScope === 'single' ? copies : 1;
    for (const p of targetPatients) {
      for (let c = 1; c <= effectiveCopies; c++) {
        out.push({ key: `${p.id}-copy-${c}`, patient: p });
      }
    }
    return out;
  }, [targetPatients, printScope, copies]);

  const allergyDisplay =
    printScope === 'single'
      ? allergyMode === 'nka'
        ? 'ประวัติแพ้ยา: ไม่พบประวัติแพ้ยา (NKA)'
        : allergyMode === 'allergy'
          ? `แพ้ยา: ${customAllergy.trim() || 'โปรดตรวจสอบเวชระเบียน'}`
          : 'ประวัติแพ้ยา: ตรวจสอบก่อนให้ยา (  ) ไม่มี  (  ) แพ้: ________'
      : 'ประวัติแพ้ยา: ตรวจสอบก่อนให้ยา (  ) ไม่มี  (  ) แพ้: ________';

  const hasDrugAllergy = printScope === 'single' && allergyMode === 'allergy';

  const handlePrint = () => {
    if (expandedStickers.length === 0) return;
    document.body.classList.add('printing-wristband');
    const cleanup = () => {
      document.body.classList.remove('printing-wristband');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  };

  const printPortal = createPortal(
    <div className="hidden wristband-print-only p-4 bg-white text-slate-900">
      <div className="mb-3 pb-2 border-b border-slate-300 flex items-center justify-between text-xs text-slate-600">
        <span className="font-bold text-[#0F294A]">
          สติ๊กเกอร์บาร์โค้ดสายรัดข้อมือผู้ป่วย ER · {targets.hospitalName}
        </span>
        <span className="font-mono-tabular">
          จำนวน {expandedStickers.length} ดวง · พิมพ์เมื่อ{' '}
          {new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
        </span>
      </div>

      <div
        className={
          format === 'label80x40'
            ? 'grid grid-cols-2 gap-3'
            : 'space-y-3'
        }
      >
        {expandedStickers.map((entry) => (
          <WristbandStickerCard
            key={entry.key}
            patient={entry.patient}
            hospitalName={targets.hospitalName}
            format={format}
            allergyText={allergyDisplay}
            hasDrugAllergy={hasDrugAllergy}
          />
        ))}
      </div>
    </div>,
    document.body,
  );

  return (
    <>
      {printPortal}

      <div
        className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white w-full sm:max-w-3xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Barcode className="w-5 h-5 text-blue-300 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold truncate">
                  พิมพ์สติ๊กเกอร์บาร์โค้ดสายรัดข้อมือผู้ป่วย ER
                </h3>
                <p className="text-[11px] text-slate-300 truncate">
                  มาตรฐานระบุตัวตนผู้ป่วยฉุกเฉิน Code 128B · {targets.hospitalName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Configuration & Preview Body */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
            {/* Control Row 1: Scope + Format */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">
                  ขอบเขตการพิมพ์
                </label>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPrintScope('single')}
                    className={`flex-1 min-h-[38px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      printScope === 'single'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    เฉพาะรายบุคคล
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintScope('t12')}
                    className={`flex-1 min-h-[38px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      printScope === 't12'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    เฉพาะ T1–T2
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintScope('all')}
                    className={`flex-1 min-h-[38px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      printScope === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ทุกคิว ({allPatients.filter((p) => !p.isArchived).length})
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">
                  รูปแบบสติ๊กเกอร์
                </label>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFormat('wristband')}
                    className={`flex-1 min-h-[38px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      format === 'wristband'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    สายรัดข้อมือ (25×240 มม.)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('label80x40')}
                    className={`flex-1 min-h-[38px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      format === 'label80x40'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ฉลากบาร์โค้ด (80×40 มม.)
                  </button>
                </div>
              </div>
            </div>

            {/* Single-patient controls */}
            {printScope === 'single' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="wristband-patient-select"
                      className="block font-semibold text-slate-700 mb-1"
                    >
                      เลือกผู้ป่วยในห้องฉุกเฉิน
                    </label>
                    <select
                      id="wristband-patient-select"
                      value={selectedPatient?.id ?? ''}
                      onChange={(e) => setSelectedPatientId(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                    >
                      {allPatients
                        .filter((p) => !p.isArchived)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.queueCode} · {p.maskedLabel} (T{p.triageLevel} · {p.bedLabel})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="wristband-copies-select"
                      className="block font-semibold text-slate-700 mb-1"
                    >
                      จำนวนที่พิมพ์
                    </label>
                    <select
                      id="wristband-copies-select"
                      value={copies}
                      onChange={(e) => setCopies(Number(e.target.value))}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 font-mono-tabular"
                    >
                      <option value={1}>1 ดวง (ข้อมือ)</option>
                      <option value={2}>2 ดวง (ข้อมือ + แฟ้ม)</option>
                      <option value={3}>3 ดวง (ข้อมือ + Lab)</option>
                      <option value={4}>4 ดวง (ชุดฉุกเฉิน)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">
                    ระบุข้อมูลแพ้ยา / ข้อควรระวังบนสายรัดข้อมือ
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAllergyMode('unknown')}
                      className={`min-h-[38px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer flex items-center gap-1 ${
                        allergyMode === 'unknown'
                          ? 'bg-[#0F294A] text-white border-[#0F294A]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      ช่องติ๊กหน้างาน
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllergyMode('nka')}
                      className={`min-h-[38px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer flex items-center gap-1 ${
                        allergyMode === 'nka'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      ไม่พบประวัติแพ้ยา (NKA)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllergyMode('allergy')}
                      className={`min-h-[38px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer flex items-center gap-1 ${
                        allergyMode === 'allergy'
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-white text-red-700 border-red-300'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      มีประวัติแพ้ยา (แถบเตือนสีแดง)
                    </button>
                  </div>

                  {allergyMode === 'allergy' && (
                    <input
                      type="text"
                      value={customAllergy}
                      onChange={(e) => setCustomAllergy(e.target.value)}
                      placeholder="ระบุชื่อยา/สารที่แพ้..."
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs text-red-900 font-medium focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Preview Area */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  ตัวอย่างสติ๊กเกอร์ก่อนพิมพ์ ({expandedStickers.length} ดวง)
                </span>
                <span className="text-[11px] text-slate-500">
                  รองรับเครื่องพิมพ์สติ๊กเกอร์ความร้อนและกระดาษ A4
                </span>
              </div>

              {expandedStickers.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-slate-500">
                  ไม่พบผู้ป่วยในเงื่อนไขที่เลือก
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 max-h-[310px] overflow-y-auto space-y-2.5">
                  <div
                    className={
                      format === 'label80x40'
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 justify-items-center'
                        : 'space-y-2.5'
                    }
                  >
                    {expandedStickers.slice(0, 6).map((entry) => (
                      <WristbandStickerCard
                        key={entry.key}
                        patient={entry.patient}
                        hospitalName={targets.hospitalName}
                        format={format}
                        allergyText={allergyDisplay}
                        hasDrugAllergy={hasDrugAllergy}
                      />
                    ))}
                  </div>
                  {expandedStickers.length > 6 && (
                    <div className="text-center text-[11px] text-slate-500 pt-1">
                      ...และอีก {expandedStickers.length - 6} ดวงจะถูกพิมพ์ครบทั้งหมดเมื่อกดปุ่มสั่งพิมพ์
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer Action Bar */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
            <div className="text-[11px] text-slate-500 hidden sm:block">
              บาร์โค้ดมาตรฐาน Code 128B · สแกนตรวจสอบตัวตนก่อนให้ยาและทำหัตถการ
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 whitespace-nowrap cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={expandedStickers.length === 0}
                onClick={handlePrint}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                สั่งพิมพ์สายรัดข้อมือ ({expandedStickers.length} ดวง)
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
