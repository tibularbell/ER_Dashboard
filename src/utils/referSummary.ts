import { ErActivePatient, ErTargetConfig, ReferDestinationHospital } from '../types/er';
import { ActivePatientAlertEvaluation } from './erAnalytics';
import { HIGH_CONTRAST_TRIAGE } from '../components/TriageBadge';
import {
  formatChronicTagsThai,
  getPatientChronicTags,
} from './chronicDisease';

export const REFER_HOSPITAL_OPTIONS: ReferDestinationHospital[] = [
  'รพ.สระบุรี',
  'รพ.พระพุทธบาท',
  'รพ.พระนารายณ์มหาราช',
  'รพ.พระนครศรีอยุธยา',
  'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง',
  'รพ.เอกชน / ขอกลับภูมิลำเนา',
];

export const QUICK_TREATMENT_SNIPPETS = [
  'On O2 support',
  'IV Fluid (NSS/RLS)',
  'EKG 12 leads',
  'On ET tube / Assisted ventilation',
  'ให้ยาบรรเทาอาการ/ฆ่าเชื้อเบื้องต้น',
  'ส่งผล Lab/CXR ประกอบแล้ว',
  'ประสานทีมแพทย์ปลายทางแล้ว',
  'ญาติรับทราบและยินยอมส่งต่อ',
];

export interface ReferSummaryInput {
  evalItem: ActivePatientAlertEvaluation;
  targets: ErTargetConfig;
  destinationHospital?: string;
  vitalSigns?: string;
  prelimDiagnosis?: string;
  treatmentGiven?: string;
  referReason?: string;
  doctorName?: string;
  doctorExt?: string;
}

function formatDurationThaiPlain(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} นาที`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h} ชม. ${m} นาที`;
}

export function buildReferSummaryText({
  evalItem,
  targets,
  destinationHospital = 'รพ.สระบุรี',
  vitalSigns = '',
  prelimDiagnosis = '',
  treatmentGiven = '',
  referReason = '',
  doctorName = '',
  doctorExt = '',
}: ReferSummaryInput): string {
  const p: ErActivePatient = evalItem.patient;
  const tSpec = HIGH_CONTRAST_TRIAGE[p.triageLevel];
  const now = new Date();
  const dateStr = now.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const arrivalStr = new Date(p.arrivalIso).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const chronicTags = getPatientChronicTags(p);

  const lines: string[] = [
    `[สรุปส่งต่อผู้ป่วย ER - ${targets.hospitalName}]`,
    `วันที่/เวลาส่งข้อมูล: ${dateStr} เวลา ${timeStr} น.`,
    `โรงพยาบาลปลายทาง: ${destinationHospital || '-'}`,
    `ระดับความเร่งด่วน: ${tSpec.name}`,
    `ผู้ป่วย: ${p.maskedLabel} (คิว ${p.queueCode}) | ${p.sex} อายุ ${p.age} ปี`,
    `ตำแหน่ง/สถานะ: ${p.bedLabel} (${p.zone}) | ${p.stage}`,
    `แผนกคลินิก: ${p.clinic}`,
    `ลงทะเบียน ER: ${arrivalStr} น. | รอแพทย์: ${formatDurationThaiPlain(evalItem.waitDoctorMin)} | อยู่ใน ER: ${formatDurationThaiPlain(evalItem.losMin)}`,
    ``,
    `อาการสำคัญ (CC): ${p.chiefComplaint}`,
    `โรคประจำตัว/กลุ่มเสี่ยง (NCDs): ${formatChronicTagsThai(chronicTags)}`,
    `สัญญาณชีพ (V/S): ${vitalSigns.trim() || 'BP .../... mmHg, PR ... /min, RR ... /min, T ... °C, SpO2 ... %'}`,
    `การวินิจฉัยเบื้องต้น (Imp): ${prelimDiagnosis.trim() || '-'}`,
    `การรักษา/หัตถการที่ให้แล้ว (Tx): ${treatmentGiven.trim() || '-'}`,
    `เหตุผลในการส่งต่อ: ${referReason.trim() || 'เกินศักยภาพ/ต้องการแพทย์เฉพาะทางประเมินและรักษาต่อ'}`,
  ];

  if (evalItem.alertLevel !== 'nominal') {
    lines.push(`ข้อควรเฝ้าระวัง: ${evalItem.alertReason}`);
  }

  lines.push('');
  if (doctorName.trim()) {
    lines.push(
      `ผู้ประสาน/แพทย์เวร ER: ${doctorName.trim()}${doctorExt ? ` (ต่อ ${doctorExt})` : ''}`,
    );
  } else {
    lines.push(`ผู้ประสาน/แพทย์เวร ER: ทีมห้องฉุกเฉิน ${targets.hospitalName}`);
  }
  lines.push(`(หมายเหตุ: ข้อความย่อแบบปกปิดตัวตนบางส่วนเพื่อความปลอดภัยข้อมูล PDPA)`);

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below for restricted iframe/browser contexts
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
