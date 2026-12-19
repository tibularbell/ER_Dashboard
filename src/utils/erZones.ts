import { ErActivePatient } from '../types/er';

export type ErWorkZoneFilterKey =
  | 'all'
  | 'trauma_ry'
  | 'red_resus'
  | 'yellow_acute'
  | 'observation'
  | 'green_general'
  | 'pediatric'
  | 'triage';

export type ErPrimaryZoneBadgeKey =
  | 'red_resus'
  | 'yellow_acute'
  | 'observation'
  | 'green_general';

export interface ErWorkZoneMeta {
  key: Exclude<ErWorkZoneFilterKey, 'all'>;
  label: string;
  shortLabel: string;
  dotColor: string;
  badgeLight: string;
  badgeDark: string;
  activeBtn: string;
  searchKeywords: string[];
}

export const ER_WORK_ZONE_ORDER: Exclude<ErWorkZoneFilterKey, 'all'>[] = [
  'trauma_ry',
  'red_resus',
  'yellow_acute',
  'observation',
  'green_general',
  'pediatric',
  'triage',
];

export const ER_WORK_ZONE_META: Record<
  Exclude<ErWorkZoneFilterKey, 'all'>,
  ErWorkZoneMeta
> = {
  trauma_ry: {
    key: 'trauma_ry',
    label: 'อุบัติเหตุ/วิกฤต (แดง-เหลือง)',
    shortLabel: 'แดง/เหลือง',
    dotColor: 'bg-orange-600',
    badgeLight: 'bg-orange-50 text-orange-950 border-orange-300',
    badgeDark: 'bg-orange-900/70 text-orange-100 border-orange-500/70',
    activeBtn: 'bg-orange-700 text-white border-orange-800',
    searchKeywords: ['อุบัติเหตุ', 'วิกฤต', 'แดง', 'เหลือง', 'trauma', 'resus', 'acute'],
  },
  red_resus: {
    key: 'red_resus',
    label: 'โซนสีแดง (Resus)',
    shortLabel: 'โซนแดง',
    dotColor: 'bg-red-700',
    badgeLight: 'bg-red-50 text-red-900 border-red-300',
    badgeDark: 'bg-red-900/80 text-red-100 border-red-500/80',
    activeBtn: 'bg-red-700 text-white border-red-800',
    searchKeywords: ['สีแดง', 'โซนแดง', 'กู้ชีพ', 'resus', 'resuscitation'],
  },
  yellow_acute: {
    key: 'yellow_acute',
    label: 'โซนสีเหลือง (Acute)',
    shortLabel: 'โซนเหลือง',
    dotColor: 'bg-amber-500',
    badgeLight: 'bg-amber-50 text-amber-950 border-amber-300',
    badgeDark: 'bg-amber-900/70 text-amber-100 border-amber-500/70',
    activeBtn: 'bg-amber-500 text-slate-950 border-amber-600',
    searchKeywords: ['สีเหลือง', 'โซนเหลือง', 'acute', 'ฉุกเฉิน'],
  },
  observation: {
    key: 'observation',
    label: 'สังเกตอาการ (Obs)',
    shortLabel: 'สังเกตอาการ',
    dotColor: 'bg-slate-600',
    badgeLight: 'bg-slate-100 text-slate-800 border-slate-300',
    badgeDark: 'bg-slate-800 text-slate-100 border-slate-600',
    activeBtn: 'bg-slate-800 text-white border-slate-900',
    searchKeywords: ['สังเกตอาการ', 'obs', 'observation'],
  },
  green_general: {
    key: 'green_general',
    label: 'ตรวจโรคทั่วไป (สีเขียว)',
    shortLabel: 'โซนเขียว',
    dotColor: 'bg-emerald-700',
    badgeLight: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    badgeDark: 'bg-emerald-900/75 text-emerald-100 border-emerald-500/70',
    activeBtn: 'bg-emerald-700 text-white border-emerald-800',
    searchKeywords: ['สีเขียว', 'โซนเขียว', 'ตรวจโรคทั่วไป', 'ทั่วไป', 'fast track', 'waiting'],
  },
  pediatric: {
    key: 'pediatric',
    label: 'โซนผู้ป่วยเด็ก (Peds)',
    shortLabel: 'ผู้ป่วยเด็ก',
    dotColor: 'bg-sky-600',
    badgeLight: 'bg-sky-50 text-sky-900 border-sky-300',
    badgeDark: 'bg-sky-900/75 text-sky-100 border-sky-500/70',
    activeBtn: 'bg-sky-700 text-white border-sky-800',
    searchKeywords: ['เด็ก', 'ผู้ป่วยเด็ก', 'กุมาร', 'ped', 'pediatric'],
  },
  triage: {
    key: 'triage',
    label: 'จุดคัดกรอง (Triage)',
    shortLabel: 'จุดคัดกรอง',
    dotColor: 'bg-indigo-600',
    badgeLight: 'bg-indigo-50 text-indigo-900 border-indigo-300',
    badgeDark: 'bg-indigo-900/75 text-indigo-100 border-indigo-500/70',
    activeBtn: 'bg-indigo-700 text-white border-indigo-800',
    searchKeywords: ['คัดกรอง', 'triage', 'รอคัดกรอง'],
  },
};

export function isPediatricPatient(patient: ErActivePatient): boolean {
  return patient.age <= 14 || patient.clinic.includes('กุมาร');
}

export function getPrimaryClinicalZoneKey(
  patient: ErActivePatient,
): ErPrimaryZoneBadgeKey {
  if (patient.zone === 'Resuscitation' || patient.triageLevel === 1) {
    return 'red_resus';
  }
  if (patient.zone === 'Acute Care' || patient.triageLevel === 2) {
    return 'yellow_acute';
  }
  if (patient.zone === 'Observation') {
    return 'observation';
  }
  return 'green_general';
}

export function matchesWorkZoneFilter(
  patient: ErActivePatient,
  filterKey: ErWorkZoneFilterKey,
): boolean {
  switch (filterKey) {
    case 'all':
      return true;
    case 'trauma_ry':
      return (
        patient.zone === 'Resuscitation' ||
        patient.zone === 'Acute Care' ||
        patient.triageLevel <= 2
      );
    case 'red_resus':
      return patient.zone === 'Resuscitation' || patient.triageLevel === 1;
    case 'yellow_acute':
      return (
        patient.zone === 'Acute Care' ||
        (patient.triageLevel === 2 && patient.zone !== 'Resuscitation')
      );
    case 'observation':
      return patient.zone === 'Observation';
    case 'green_general':
      return patient.zone === 'Fast Track' || patient.zone === 'Waiting';
    case 'pediatric':
      return isPediatricPatient(patient);
    case 'triage':
      return patient.zone === 'Triage' || patient.stage === 'รอคัดกรอง';
  }
}

export function matchesZoneSearchQuery(
  patient: ErActivePatient,
  lowerQuery: string,
): boolean {
  if (!lowerQuery) return false;
  if (patient.zone.toLowerCase().includes(lowerQuery)) return true;

  for (const key of ER_WORK_ZONE_ORDER) {
    if (!matchesWorkZoneFilter(patient, key)) continue;
    const meta = ER_WORK_ZONE_META[key];
    if (
      meta.label.toLowerCase().includes(lowerQuery) ||
      meta.shortLabel.toLowerCase().includes(lowerQuery) ||
      meta.searchKeywords.some((kw) => lowerQuery.includes(kw) || kw.includes(lowerQuery))
    ) {
      return true;
    }
  }
  return false;
}
