import { PatientNeuroAssessment, PupilReactivity } from '../types/er';

export const GCS_EYE_OPTIONS: { score: 1 | 2 | 3 | 4; label: string; short: string }[] = [
  { score: 4, label: 'เปิดตาได้เอง', short: 'Spontaneous' },
  { score: 3, label: 'เปิดตาตามเสียงเรียก', short: 'To speech' },
  { score: 2, label: 'เปิดตาเมื่อกระตุ้นเจ็บ', short: 'To pain' },
  { score: 1, label: 'ไม่เปิดตา', short: 'None' },
];

export const GCS_VERBAL_OPTIONS: { score: 1 | 2 | 3 | 4 | 5; label: string; short: string }[] = [
  { score: 5, label: 'พูดคุยรู้เรื่องดี', short: 'Oriented' },
  { score: 4, label: 'สับสน พูดไม่ตรงคำถาม', short: 'Confused' },
  { score: 3, label: 'พูดเป็นคำๆ ไม่เป็นประโยค', short: 'Words' },
  { score: 2, label: 'ส่งเสียงครางไม่เป็นคำ', short: 'Sounds' },
  { score: 1, label: 'ไม่ออกเสียง', short: 'None' },
];

export const GCS_MOTOR_OPTIONS: { score: 1 | 2 | 3 | 4 | 5 | 6; label: string; short: string }[] = [
  { score: 6, label: 'ทำตามคำสั่งได้', short: 'Obeys' },
  { score: 5, label: 'ปัดป้องตำแหน่งเจ็บ', short: 'Localizes' },
  { score: 4, label: 'ชักหนีความเจ็บ', short: 'Withdraws' },
  { score: 3, label: 'งอแขนผิดปกติ', short: 'Flexion' },
  { score: 2, label: 'เหยียดเกร็งผิดปกติ', short: 'Extension' },
  { score: 1, label: 'ไม่ขยับเลย', short: 'None' },
];

export const PUPIL_SIZES_MM = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const PUPIL_REACT_META: Record<
  PupilReactivity,
  { label: string; shortLabel: string; code: string; badgeLight: string; badgeDark: string }
> = {
  RTL: {
    label: 'ไวแสง (RTL)',
    shortLabel: 'ไวแสง',
    code: 'RTL',
    badgeLight: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    badgeDark: 'bg-emerald-900/70 text-emerald-100 border-emerald-500/70',
  },
  Sluggish: {
    label: 'ช้า (Sluggish)',
    shortLabel: 'ช้า',
    code: 'SL',
    badgeLight: 'bg-amber-50 text-amber-950 border-amber-300',
    badgeDark: 'bg-amber-900/70 text-amber-100 border-amber-500/70',
  },
  Fixed: {
    label: 'ไม่ตอบสนอง (Fixed)',
    shortLabel: 'Fixed',
    code: 'FIX',
    badgeLight: 'bg-red-700 text-white border-red-800',
    badgeDark: 'bg-red-700 text-white border-red-300',
  },
  Closed: {
    label: 'ปิด/ประเมินไม่ได้',
    shortLabel: 'ปิดตา',
    code: 'C',
    badgeLight: 'bg-slate-100 text-slate-700 border-slate-300',
    badgeDark: 'bg-slate-800 text-slate-200 border-slate-600',
  },
};

export const PUPIL_REACT_ORDER: PupilReactivity[] = ['RTL', 'Sluggish', 'Fixed', 'Closed'];

export function computeGcsTotal(
  eye: 1 | 2 | 3 | 4,
  verbal: 1 | 2 | 3 | 4 | 5,
  motor: 1 | 2 | 3 | 4 | 5 | 6,
  verbalIntubated: boolean,
): number {
  return eye + motor + (verbalIntubated ? 0 : verbal);
}

export function formatGcsBreakdown(a: Pick<PatientNeuroAssessment, 'eye' | 'verbal' | 'motor' | 'verbalIntubated'>): string {
  const vPart = a.verbalIntubated ? 'V(T)' : `V${a.verbal}`;
  return `E${a.eye}${vPart}M${a.motor}`;
}

export function formatGcsTotalText(a: Pick<PatientNeuroAssessment, 'totalScore' | 'verbalIntubated'>): string {
  return a.verbalIntubated ? `${a.totalScore}T` : `${a.totalScore}`;
}

export type GcsSeverityLevel = 'severe' | 'moderate' | 'mild';

export function classifyGcsSeverity(
  totalScore: number,
  verbalIntubated: boolean,
): {
  level: GcsSeverityLevel;
  label: string;
  clinicalHint: string;
  chipLight: string;
  chipDark: string;
  panelLight: string;
} {
  // With ETT (V omitted), treat <= 8 as severe (high risk), 9-10 moderate/close watch
  if (totalScore <= 8) {
    return {
      level: 'severe',
      label: verbalIntubated ? 'รุนแรง (VT)' : 'รุนแรง (Severe)',
      clinicalHint: verbalIntubated
        ? 'ผู้ป่วยใส่ท่อช่วยหายใจ — เฝ้าระวังทางระบบประสาทใกล้ชิดและพิจารณาส่ง CT Brain / Refer'
        : 'GCS ≤ 8: เสี่ยงทางเดินหายใจไม่ปลอดภัย พิจารณาใส่ท่อช่วยหายใจ (ETT) และปรึกษาแพทย์ทันที',
      chipLight: 'bg-red-700 text-white border-red-900',
      chipDark: 'bg-red-700 text-white border-red-300',
      panelLight: 'bg-red-50 border-red-300 text-red-900',
    };
  }
  if (totalScore <= 12 && !verbalIntubated) {
    return {
      level: 'moderate',
      label: 'ปานกลาง (Moderate)',
      clinicalHint: 'GCS 9–12: เฝ้าระวังระดับความรู้สึกตัวซ้ำทุก 15–30 นาที',
      chipLight: 'bg-amber-400 text-slate-950 border-amber-600',
      chipDark: 'bg-amber-400 text-slate-950 border-amber-200',
      panelLight: 'bg-amber-50 border-amber-300 text-amber-950',
    };
  }
  if (verbalIntubated) {
    return {
      level: 'moderate',
      label: 'ใส่ท่อช่วยหายใจ (VT)',
      clinicalHint: 'ประเมิน E และ M ซ้ำสม่ำเสมอ พร้อมตรวจขนาดและปฏิกิริยาของรูม่านตา',
      chipLight: 'bg-amber-400 text-slate-950 border-amber-600',
      chipDark: 'bg-amber-400 text-slate-950 border-amber-200',
      panelLight: 'bg-amber-50 border-amber-300 text-amber-950',
    };
  }
  return {
    level: 'mild',
    label: 'ดี / เล็กน้อย (Mild)',
    clinicalHint: 'GCS 13–15: ระดับความรู้สึกตัวดี ติดตามอาการตามเกณฑ์ปกติ',
    chipLight: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    chipDark: 'bg-emerald-900/75 text-emerald-100 border-emerald-500/70',
    panelLight: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  };
}

export function evaluatePupilAlert(
  a: Pick<
    PatientNeuroAssessment,
    'pupilRightMm' | 'pupilRightReact' | 'pupilLeftMm' | 'pupilLeftReact'
  >,
): {
  isAlert: boolean;
  diffMm: number;
  hasFixed: boolean;
  hasSluggish: boolean;
  hasAnisocoria: boolean;
  message: string;
} {
  const hasFixed = a.pupilRightReact === 'Fixed' || a.pupilLeftReact === 'Fixed';
  const hasSluggish = a.pupilRightReact === 'Sluggish' || a.pupilLeftReact === 'Sluggish';
  const bothMeasurable = a.pupilRightReact !== 'Closed' && a.pupilLeftReact !== 'Closed';
  const diffMm = bothMeasurable ? Math.abs(a.pupilRightMm - a.pupilLeftMm) : 0;
  const hasAnisocoria = bothMeasurable && diffMm >= 1;

  const reasons: string[] = [];
  if (hasFixed) reasons.push('รูม่านตาไม่ตอบสนองแสง (Fixed)');
  if (hasAnisocoria) reasons.push(`รูม่านตาไม่เท่ากัน (ต่าง ${diffMm} mm)`);
  if (!hasFixed && !hasAnisocoria && hasSluggish) reasons.push('ปฏิกิริยาแสงช้า (Sluggish)');

  return {
    isAlert: hasFixed || hasAnisocoria,
    diffMm,
    hasFixed,
    hasSluggish,
    hasAnisocoria,
    message: reasons.length > 0 ? reasons.join(' · ') : 'รูม่านตาเท่ากัน ตอบสนองแสงปกติ',
  };
}

export function formatPupilShort(
  a: Pick<
    PatientNeuroAssessment,
    'pupilRightMm' | 'pupilRightReact' | 'pupilLeftMm' | 'pupilLeftReact'
  >,
): string {
  const rCode = PUPIL_REACT_META[a.pupilRightReact].code;
  const lCode = PUPIL_REACT_META[a.pupilLeftReact].code;
  const rText = a.pupilRightReact === 'Closed' ? 'Closed' : `${a.pupilRightMm}mm ${rCode}`;
  const lText = a.pupilLeftReact === 'Closed' ? 'Closed' : `${a.pupilLeftMm}mm ${lCode}`;
  return `R ${rText} / L ${lText}`;
}
