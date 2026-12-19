import { ChronicDiseaseTag, ErActivePatient } from '../types/er';

export interface ChronicDiseaseMeta {
  tag: ChronicDiseaseTag;
  shortLabel: string;
  filterLabel: string;
  fullLabel: string;
  badgeLight: string;
  badgeDark: string;
  activeBtn: string;
}

export const CHRONIC_DISEASE_ORDER: ChronicDiseaseTag[] = [
  'DM',
  'HT',
  'CVD',
  'CKD',
  'COPD_Asthma',
  'Stroke',
];

export const CHRONIC_DISEASE_META: Record<ChronicDiseaseTag, ChronicDiseaseMeta> = {
  DM: {
    tag: 'DM',
    shortLabel: 'DM',
    filterLabel: 'DM เบาหวาน',
    fullLabel: 'เบาหวาน (DM)',
    badgeLight: 'bg-violet-50 text-violet-900 border-violet-300',
    badgeDark: 'bg-violet-900/70 text-violet-100 border-violet-500/70',
    activeBtn: 'bg-violet-700 text-white border-violet-800',
  },
  HT: {
    tag: 'HT',
    shortLabel: 'HT',
    filterLabel: 'HT ความดัน',
    fullLabel: 'ความดันโลหิตสูง (HT)',
    badgeLight: 'bg-rose-50 text-rose-900 border-rose-300',
    badgeDark: 'bg-rose-900/70 text-rose-100 border-rose-500/70',
    activeBtn: 'bg-rose-700 text-white border-rose-800',
  },
  CVD: {
    tag: 'CVD',
    shortLabel: 'CVD',
    filterLabel: 'CVD หัวใจ',
    fullLabel: 'โรคหัวใจและหลอดเลือด (CVD)',
    badgeLight: 'bg-red-50 text-red-900 border-red-300',
    badgeDark: 'bg-red-900/70 text-red-100 border-red-500/70',
    activeBtn: 'bg-red-700 text-white border-red-800',
  },
  CKD: {
    tag: 'CKD',
    shortLabel: 'CKD',
    filterLabel: 'CKD ไตเรื้อรัง',
    fullLabel: 'โรคไตเรื้อรัง (CKD)',
    badgeLight: 'bg-amber-50 text-amber-900 border-amber-300',
    badgeDark: 'bg-amber-900/70 text-amber-100 border-amber-500/70',
    activeBtn: 'bg-amber-700 text-white border-amber-800',
  },
  COPD_Asthma: {
    tag: 'COPD_Asthma',
    shortLabel: 'COPD/Asthma',
    filterLabel: 'COPD / หอบหืด',
    fullLabel: 'ถุงลมโป่งพอง/หอบหืด (COPD/Asthma)',
    badgeLight: 'bg-sky-50 text-sky-900 border-sky-300',
    badgeDark: 'bg-sky-900/70 text-sky-100 border-sky-500/70',
    activeBtn: 'bg-sky-700 text-white border-sky-800',
  },
  Stroke: {
    tag: 'Stroke',
    shortLabel: 'Stroke',
    filterLabel: 'Stroke สมอง',
    fullLabel: 'โรคหลอดเลือดสมอง (Stroke)',
    badgeLight: 'bg-indigo-50 text-indigo-900 border-indigo-300',
    badgeDark: 'bg-indigo-900/70 text-indigo-100 border-indigo-500/70',
    activeBtn: 'bg-indigo-700 text-white border-indigo-800',
  },
};

// Fallback risk tags for existing Firestore seed docs that predate chronicConditions
const SEED_CHRONIC_MAP: Record<string, ChronicDiseaseTag[]> = {
  active_dp_01: ['HT', 'DM', 'CVD'],
  active_dp_02: ['HT'],
  active_dp_04: ['DM', 'CKD'],
  active_dp_05: ['HT'],
  active_dp_07: ['COPD_Asthma'],
  active_dp_08: ['DM'],
  active_dp_09: ['HT'],
};

/**
 * Returns chronic disease / NCD tags for an active ER patient.
 * Uses explicit chronicConditions when provided, otherwise matches known
 * seed records or clinical keywords in chiefComplaint (zero Firestore schema breakage).
 */
export function getPatientChronicTags(patient: ErActivePatient): ChronicDiseaseTag[] {
  if (Array.isArray(patient.chronicConditions)) {
    return patient.chronicConditions;
  }

  if (SEED_CHRONIC_MAP[patient.id]) {
    return SEED_CHRONIC_MAP[patient.id];
  }

  const text = `${patient.chiefComplaint} ${patient.clinic}`.toLowerCase();
  const inferred = new Set<ChronicDiseaseTag>();

  if (/เบาหวาน|\bdm\b|น้ำตาล|hypoglyc|hyperglyc|dka/.test(text)) {
    inferred.add('DM');
  }
  if (/ความดัน|\bht\b|hypertens|198\/|180\/|170\//.test(text)) {
    inferred.add('HT');
  }
  if (/แน่นหน้าอก|หัวใจ|\bcvd\b|\bacs\b|stemi|ใจสั่น/.test(text)) {
    inferred.add('CVD');
  }
  if (/ไต|\bckd\b|ฟอกไต|ปัสสาวะ/.test(text) && patient.age >= 55) {
    inferred.add('CKD');
  }
  if (/หอบ|หวีด|copd|asthma|ถุงลม|หลอดลม/.test(text)) {
    inferred.add('COPD_Asthma');
  }
  if (/อ่อนแรง|ปากเบี้ยว|พูดไม่ชัด|stroke|อัมพฤกษ์/.test(text)) {
    inferred.add('Stroke');
  }

  return Array.from(inferred);
}

export function formatChronicTagsThai(tags: ChronicDiseaseTag[]): string {
  if (tags.length === 0) return 'ไม่มีโรคประจำตัวที่ระบุ / ไม่ใช่กลุ่ม NCDs';
  return tags.map((t) => CHRONIC_DISEASE_META[t].fullLabel).join(', ');
}
