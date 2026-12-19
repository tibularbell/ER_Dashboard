import { PatientSpecialStatusTag } from '../types/er';

export interface PatientSpecialStatusMeta {
  tag: PatientSpecialStatusTag;
  shortLabel: string;
  badgeLight: string;
  badgeDark: string;
  activeBtn: string;
  dotClass: string;
}

export const PATIENT_SPECIAL_STATUS_ORDER: PatientSpecialStatusTag[] = [
  'รอผลแล็บ',
  'รอเอ็กซเรย์',
  'เตรียม admit',
  'รอประสาน Refer',
  'สังเกตอาการใกล้ชิด',
  'รอปรึกษาแพทย์เฉพาะทาง',
];

export const PATIENT_SPECIAL_STATUS_META: Record<
  PatientSpecialStatusTag,
  PatientSpecialStatusMeta
> = {
  รอผลแล็บ: {
    tag: 'รอผลแล็บ',
    shortLabel: 'รอผลแล็บ',
    badgeLight: 'bg-cyan-50 text-cyan-950 border-cyan-300',
    badgeDark: 'bg-cyan-900/80 text-cyan-100 border-cyan-500/70',
    activeBtn: 'bg-cyan-700 text-white border-cyan-800',
    dotClass: 'bg-cyan-600',
  },
  รอเอ็กซเรย์: {
    tag: 'รอเอ็กซเรย์',
    shortLabel: 'รอ X-ray',
    badgeLight: 'bg-indigo-50 text-indigo-950 border-indigo-300',
    badgeDark: 'bg-indigo-900/80 text-indigo-100 border-indigo-500/70',
    activeBtn: 'bg-indigo-700 text-white border-indigo-800',
    dotClass: 'bg-indigo-600',
  },
  'เตรียม admit': {
    tag: 'เตรียม admit',
    shortLabel: 'เตรียม Admit',
    badgeLight: 'bg-fuchsia-50 text-fuchsia-950 border-fuchsia-300',
    badgeDark: 'bg-fuchsia-900/80 text-fuchsia-100 border-fuchsia-500/70',
    activeBtn: 'bg-fuchsia-700 text-white border-fuchsia-800',
    dotClass: 'bg-fuchsia-600',
  },
  'รอประสาน Refer': {
    tag: 'รอประสาน Refer',
    shortLabel: 'รอ Refer',
    badgeLight: 'bg-emerald-50 text-emerald-950 border-emerald-300',
    badgeDark: 'bg-emerald-900/80 text-emerald-100 border-emerald-500/70',
    activeBtn: 'bg-emerald-700 text-white border-emerald-800',
    dotClass: 'bg-emerald-600',
  },
  สังเกตอาการใกล้ชิด: {
    tag: 'สังเกตอาการใกล้ชิด',
    shortLabel: 'เฝ้าระวังใกล้ชิด',
    badgeLight: 'bg-red-50 text-red-950 border-red-300',
    badgeDark: 'bg-red-900/80 text-red-100 border-red-500/70',
    activeBtn: 'bg-red-700 text-white border-red-800',
    dotClass: 'bg-red-600',
  },
  รอปรึกษาแพทย์เฉพาะทาง: {
    tag: 'รอปรึกษาแพทย์เฉพาะทาง',
    shortLabel: 'รอ Consult',
    badgeLight: 'bg-amber-50 text-amber-950 border-amber-300',
    badgeDark: 'bg-amber-900/80 text-amber-100 border-amber-500/70',
    activeBtn: 'bg-amber-600 text-white border-amber-700',
    dotClass: 'bg-amber-600',
  },
};
