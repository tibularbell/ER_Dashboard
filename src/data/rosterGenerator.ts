import * as XLSX from 'xlsx';
import { AVAILABLE_MONTHS } from './erSeedEngine';
import {
  DailyDutyRoster,
  ShiftAssignment,
  ShiftKey,
  StaffMemberProfile,
} from '../types/er';

export const DONPHUT_ER_STAFF: StaffMemberProfile[] = [
  { id: 'doc-1', name: 'นพ.สมชาย ใจดี', role: 'doctor', position: 'นายแพทย์ชำนาญการ (ER)', ext: '1101' },
  { id: 'doc-2', name: 'พญ.สุภาพร รักษ์ไทย', role: 'doctor', position: 'นายแพทย์ปฏิบัติการ', ext: '1102' },
  { id: 'doc-3', name: 'นพ.กิตติพงษ์ วิริยะ', role: 'doctor', position: 'นายแพทย์ชำนาญการ', ext: '1103' },
  { id: 'doc-4', name: 'พญ.ณัฐธิดา ศรีสุข', role: 'doctor', position: 'แพทย์เวชปฏิบัติฉุกเฉิน', ext: '1104' },
  { id: 'doc-5', name: 'นพ.ธนากร มั่นคง', role: 'doctor', position: 'นายแพทย์ปฏิบัติการ', ext: '1105' },
  { id: 'rn-1', name: 'พว.วิภาดา แสงทอง', role: 'nurse', position: 'หัวหน้างาน ER (RN)', ext: '1201' },
  { id: 'rn-2', name: 'พว.จิราภรณ์ สุขสม', role: 'nurse', position: 'พยาบาลวิชาชีพชำนาญการ', ext: '1202' },
  { id: 'rn-3', name: 'พว.อรุณี วัฒนะ', role: 'nurse', position: 'พยาบาลวิชาชีพชำนาญการ', ext: '1203' },
  { id: 'rn-4', name: 'พว.ปิยะนุช จันทร์เพ็ญ', role: 'nurse', position: 'พยาบาลวิชาชีพปฏิบัติการ', ext: '1204' },
  { id: 'rn-5', name: 'พว.ธนพร เกษมสุข', role: 'nurse', position: 'พยาบาลวิชาชีพปฏิบัติการ', ext: '1205' },
  { id: 'rn-6', name: 'พว.กนกวรรณ พูลผล', role: 'nurse', position: 'พยาบาลวิชาชีพปฏิบัติการ', ext: '1206' },
  { id: 'rn-7', name: 'พว.ศิริลักษณ์ ทองดี', role: 'nurse', position: 'พยาบาลวิชาชีพ (ENP)', ext: '1207' },
  { id: 'rn-8', name: 'พว.นฤมล ชัยชนะ', role: 'nurse', position: 'พยาบาลวิชาชีพปฏิบัติการ', ext: '1208' },
];

export const ER_DOCTORS = DONPHUT_ER_STAFF.filter((s) => s.role === 'doctor');
export const ER_NURSES = DONPHUT_ER_STAFF.filter((s) => s.role === 'nurse');

export const SHIFT_META: Record<
  ShiftKey,
  { label: string; timeRange: string; shortLabel: string }
> = {
  morning: { label: 'เวรเช้า', timeRange: '08:00–16:00 น.', shortLabel: 'ช' },
  afternoon: { label: 'เวรบ่าย', timeRange: '16:00–24:00 น.', shortLabel: 'บ' },
  night: { label: 'เวรดึก', timeRange: '00:00–08:00 น.', shortLabel: 'ด' },
};

const THAI_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function getCurrentShiftKey(date = new Date()): ShiftKey {
  const hour = date.getHours();
  if (hour >= 8 && hour < 16) return 'morning';
  if (hour >= 16 && hour < 24) return 'afternoon';
  return 'night';
}

export function generateBalancedMonthlyRoster(
  monthKey: string,
  rotationOffset = 0,
): DailyDutyRoster[] {
  const desc =
    AVAILABLE_MONTHS.find((m) => m.monthKey === monthKey) ?? AVAILABLE_MONTHS[0];
  const [yearNum, monNum] = monthKey.split('-').map(Number);

  const rosters: DailyDutyRoster[] = [];
  const docCount = ER_DOCTORS.length;
  const rnCount = ER_NURSES.length;

  for (let day = 1; day <= desc.daysInMonth; day++) {
    const dt = new Date(yearNum, monNum - 1, day);
    const dow = dt.getDay(); // 0=Sun..6=Sat
    const isWeekend = dow === 0 || dow === 6;

    // Fair rotation preventing consecutive night -> morning shifts for same doctor
    const baseIdx = day + rotationOffset;
    const morningDoc = ER_DOCTORS[(baseIdx * 3) % docCount].name;
    const afternoonDoc = ER_DOCTORS[(baseIdx * 3 + 1) % docCount].name;
    const nightDoc = ER_DOCTORS[(baseIdx * 3 + 2) % docCount].name;

    const pickNurses = (startIdx: number, count: number) => {
      const picked: string[] = [];
      for (let i = 0; i < count; i++) {
        picked.push(ER_NURSES[(startIdx + i) % rnCount].name);
      }
      return picked;
    };

    // Peak morning / weekend days receive 3 RNs, night receives 2 RNs
    const morningShift: ShiftAssignment = {
      doctorName: morningDoc,
      backupDoctorName: ER_DOCTORS[(baseIdx * 3 + 3) % docCount].name,
      nurses: pickNurses(day + rotationOffset, isWeekend || dow === 1 ? 3 : 3),
      emtCount: 2,
      note: dow === 1 ? 'เสริมอัตรากำลังช่วง Peak 09:00–13:00 น.' : '',
    };

    const afternoonShift: ShiftAssignment = {
      doctorName: afternoonDoc,
      backupDoctorName: ER_DOCTORS[(baseIdx * 3 + 4) % docCount].name,
      nurses: pickNurses(day + 3 + rotationOffset, 3),
      emtCount: 2,
      note: isWeekend ? 'เฝ้าระวังอุบัติเหตุจราจรช่วงเย็น' : '',
    };

    const nightShift: ShiftAssignment = {
      doctorName: nightDoc,
      backupDoctorName: morningDoc,
      nurses: pickNurses(day + 6 + rotationOffset, 2),
      emtCount: 1,
      note: '',
    };

    rosters.push({
      day,
      dayOfWeekLabel: THAI_DOW[dow],
      isWeekend,
      shifts: {
        morning: morningShift,
        afternoon: afternoonShift,
        night: nightShift,
      },
    });
  }

  return rosters;
}

export function exportRosterExcel(
  monthKey: string,
  thaiMonthLabel: string,
  rosters: DailyDutyRoster[],
) {
  const wb = XLSX.utils.book_new();

  const shiftRows: Record<string, string | number>[] = [];
  const workload = new Map<
    string,
    { role: string; morning: number; afternoon: number; night: number }
  >();

  for (const s of DONPHUT_ER_STAFF) {
    workload.set(s.name, {
      role: s.role === 'doctor' ? 'แพทย์เวร ER' : 'พยาบาลวิชาชีพ (RN)',
      morning: 0,
      afternoon: 0,
      night: 0,
    });
  }

  for (const dayRow of rosters) {
    (['morning', 'afternoon', 'night'] as ShiftKey[]).forEach((sk) => {
      const sh = dayRow.shifts[sk];
      shiftRows.push({
        วันที่: `${dayRow.day} (${dayRow.dayOfWeekLabel})`,
        เดือน: thaiMonthLabel,
        เวร: `${SHIFT_META[sk].label} (${SHIFT_META[sk].timeRange})`,
        แพทย์เวร_ER: sh.doctorName || '-',
        แพทย์สำรอง_OnCall: sh.backupDoctorName || '-',
        ทีมพยาบาล_RN: sh.nurses.join(', '),
        จำนวน_RN: sh.nurses.length,
        EMT_พนักงานเปล: sh.emtCount,
        หมายเหตุ: sh.note || '',
      });

      if (sh.doctorName && workload.has(sh.doctorName)) {
        workload.get(sh.doctorName)![sk] += 1;
      }
      for (const rn of sh.nurses) {
        if (workload.has(rn)) {
          workload.get(rn)![sk] += 1;
        }
      }
    });
  }

  const ws1 = XLSX.utils.json_to_sheet(shiftRows);
  ws1['!cols'] = [
    { wch: 12 },
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 46 },
    { wch: 10 },
    { wch: 14 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'ตารางเวร ER ประจำเดือน');

  const summaryRows = Array.from(workload.entries()).map(([name, w]) => ({
    ชื่อบุคลากร: name,
    ตำแหน่ง: w.role,
    เวรเช้า: w.morning,
    เวรบ่าย: w.afternoon,
    เวรดึก: w.night,
    รวมทั้งหมด: w.morning + w.afternoon + w.night,
  }));
  const ws2 = XLSX.utils.json_to_sheet(summaryRows);
  ws2['!cols'] = [
    { wch: 26 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'สรุปจำนวนเวรรายบุคคล');

  XLSX.writeFile(wb, `donphut-er-roster-${monthKey}.xlsx`);
}
