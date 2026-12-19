import {
  DispositionType,
  ErTargetConfig,
  ErVisitRecord,
  ErZone,
  InsuranceRightType,
  MonthlySummaryMetrics,
  ReferDestinationHospital,
  TriageLevel,
} from '../types/er';
import { ActivePatientAlertEvaluation } from './erAnalytics';
import { HELMET_TARGET_PCT } from './traumaAnalytics';

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportMultiMonthCsv(
  summaries: MonthlySummaryMetrics[],
  targets: ErTargetConfig,
) {
  const headers = [
    'เดือน',
    'ผู้ป่วยทั้งหมด (ราย)',
    'เฉลี่ย/วัน (ราย)',
    'Triage 1 (ราย)',
    'Triage 2 (ราย)',
    'เวลารอแพทย์ T2 เฉลี่ย (นาที)',
    `เป้า T2 (<= ${targets.triage2MaxWaitMin} น.)`,
    'มัธยฐาน LOS (นาที)',
    'อยู่ใน ER > 4 ชม. (%)',
    'อยู่ใน ER > 6 ชม. (%)',
    'อัตรา Admit (%)',
    'อัตรา Refer (%)',
    'Under-triage (%)',
    'Over-triage (%)',
    'Revisit 48 ชม. (%)',
    'ระดับความแออัด',
  ];

  const rows = summaries.map((m) => [
    m.thaiMonthShort,
    m.totalVisits,
    m.avgPerDay,
    m.triageCounts[1],
    m.triageCounts[2],
    m.avgWaitByTriage[2],
    m.avgWaitByTriage[2] <= targets.triage2MaxWaitMin ? 'ผ่าน' : 'เกินเกณฑ์',
    m.medianLosMin,
    m.losOver4hPct,
    m.losOver6hPct,
    m.admitRatePct,
    m.referRatePct,
    m.underTriagePct,
    m.overTriagePct,
    m.revisit48hPct,
    m.overcrowdingStatus,
  ]);

  downloadCsvFile('donphut-er-12months-summary.csv', headers, rows);
}

export function exportMonthlyReportCsv(
  summary: MonthlySummaryMetrics,
  dayFilter: number | null,
) {
  const periodLabel = dayFilter ? `วันที่ ${dayFilter} ${summary.thaiMonthLabel}` : summary.thaiMonthLabel;
  const headers = ['หมวดข้อมูล', 'รายการ', 'ค่าตัวเลข', 'สัดส่วน/หมายเหตุ'];
  const rows: (string | number)[][] = [
    ['ช่วงเวลา', periodLabel, summary.totalVisits, `เฉลี่ย ${summary.avgPerDay} ราย/วัน`],
    ['Triage', 'ระดับ 1 (Resuscitation)', summary.triageCounts[1], `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[1]} นาที`],
    ['Triage', 'ระดับ 2 (Emergency)', summary.triageCounts[2], `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[2]} นาที`],
    ['Triage', 'ระดับ 3 (Urgency)', summary.triageCounts[3], `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[3]} นาที`],
    ['Triage', 'ระดับ 4 (Semi-urgency)', summary.triageCounts[4], `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[4]} นาที`],
    ['Triage', 'ระดับ 5 (Non-urgency)', summary.triageCounts[5], `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[5]} นาที`],
    ['ระยะเวลาใน ER', 'มัธยฐาน LOS (นาที)', summary.medianLosMin, `เฉลี่ย ${summary.avgLosMin} นาที`],
    ['ระยะเวลาใน ER', 'อยู่ใน ER > 4 ชั่วโมง', summary.losOver4hCount, `${summary.losOver4hPct}%`],
    ['ระยะเวลาใน ER', 'อยู่ใน ER > 6 ชั่วโมง', summary.losOver6hCount, `${summary.losOver6hPct}%`],
    ['คุณภาพการคัดกรอง', 'Under-triage', summary.underTriageCount, `${summary.underTriagePct}%`],
    ['คุณภาพการคัดกรอง', 'Over-triage', summary.overTriageCount, `${summary.overTriagePct}%`],
    ['คุณภาพการดูแล', 'กลับมาซ้ำภายใน 48 ชม.', summary.revisit48hCount, `${summary.revisit48hPct}% (Admit ${summary.revisit48hAdmittedCount})`],
    ['ความแออัด', 'จำนวนผู้ป่วยพร้อมกันสูงสุด', summary.peakConcurrentPatients, summary.overcrowdingStatus],
    ...summary.insuranceBreakdown.map((ins) => [
      'สิทธิ์การรักษา',
      ins.name,
      ins.count,
      `${ins.pct}% · ประมาณการค่าใช้จ่าย ${ins.totalCostThb.toLocaleString()} บาท (${ins.costPct}%)`,
    ]),
    ...summary.referDestinations.map((dest) => [
      'ปลายทางส่งต่อ (Refer Out)',
      dest.name,
      dest.count,
      `${dest.pct}% · T1-T2 ${dest.triage12Count} ราย · เฉลี่ย ${dest.avgLosMin} นาที · โรคหลัก: ${dest.topDiagnosis}`,
    ]),
    ...summary.nurseShiftWorkload.map((sw) => [
      'ภาระงานพยาบาลต่อเวร',
      `${sw.label} (${sw.timeRange})`,
      sw.totalPatients,
      `${sw.pct}% · T1-T2 ${sw.highAcuityCount} ราย · ${sw.patientsPerNursePerShift} ราย/RN/เวร (${sw.staffingStatus})`,
    ]),
    [
      'อุบัติเหตุจราจร',
      'รวมเคสอุบัติเหตุจราจรทั้งหมด',
      summary.traumaAnalytics.totalTrafficCases,
      `${summary.traumaAnalytics.pctOfAllVisits}% ของผู้ป่วย ER · ช่วงพีค ${summary.traumaAnalytics.peakHourLabel} · แอลกอฮอล์ ${summary.traumaAnalytics.alcoholPct}%`,
    ],
    [
      'อุบัติเหตุจราจร',
      'การสวมหมวกกันน็อก (รถจักรยานยนต์)',
      summary.traumaAnalytics.helmetWornCount,
      `สวม ${summary.traumaAnalytics.helmetCompliancePct}% · ไม่สวม ${summary.traumaAnalytics.noHelmetCount} ราย · ไม่ระบุ ${summary.traumaAnalytics.helmetUnknownCount} ราย`,
    ],
    ...summary.traumaAnalytics.vehicleBreakdown.map((v) => [
      'อุบัติเหตุตามยานพาหนะ',
      v.vehicleType,
      v.count,
      `${v.pct}% · T1-T2 ${v.triage12Count} ราย · บาดเจ็บศีรษะ ${v.headInjuryCount} ราย · ส่งต่อ ${v.referCount} ราย`,
    ]),
    ...summary.topDiagnoses.map((d, i) => ['Top 10 Dx', `${i + 1}. ${d.name}`, d.count, `${d.pct}%`]),
  ];

  downloadCsvFile(`donphut-er-report-${summary.monthKey}${dayFilter ? `-d${dayFilter}` : ''}.csv`, headers, rows);
}

export function exportTraumaRoadAccidentCsv(
  summary: MonthlySummaryMetrics,
  dayFilter?: number | null,
) {
  const data = summary.traumaAnalytics;
  const periodLabel = dayFilter
    ? `วันที่ ${dayFilter} ${summary.thaiMonthLabel}`
    : summary.thaiMonthLabel;

  const severityRatio =
    data.helmetWornSeverePct > 0
      ? (data.noHelmetSeverePct / data.helmetWornSeverePct).toFixed(1)
      : null;

  const headers = [
    'หมวดรายงาน',
    'หัวข้อ/รายการ',
    'จำนวน (ราย)',
    'สัดส่วน (%)',
    'T1–T2 / วิกฤต (ราย)',
    'บาดเจ็บศีรษะ / ไม่สวมหมวก (ราย)',
    'ส่งต่อ / แอลกอฮอล์ (ราย)',
    'หมายเหตุ',
  ];

  const rows: (string | number)[][] = [
    [
      'ภาพรวมอุบัติเหตุจราจร',
      `ช่วงเวลา: ${periodLabel}`,
      data.totalTrafficCases,
      data.pctOfAllVisits,
      data.triage12Count,
      data.headInjuryCount,
      data.referCount,
      `สัดส่วนจากผู้ป่วย ER ทั้งหมด ${summary.totalVisits.toLocaleString()} ราย · สถานะความปลอดภัย: ${data.safetyStatus}`,
    ],
    [
      'ภาพรวมอุบัติเหตุจราจร',
      'อุบัติเหตุรถจักรยานยนต์ (จยย.)',
      data.motorcycleCases,
      data.motorcyclePct,
      '',
      '',
      '',
      'คิดเป็นร้อยละของเคสอุบัติเหตุจราจรทั้งหมด',
    ],
    [
      'ภาพรวมอุบัติเหตุจราจร',
      'เคสที่เกี่ยวข้องกับแอลกอฮอล์',
      data.alcoholSuspectedCount,
      data.alcoholPct,
      '',
      '',
      data.alcoholSuspectedCount,
      `ชั่วโมงพีคสูงสุด: ${data.peakHourLabel} (${data.peakHourCount} ราย)`,
    ],
    [
      'ผลลัพธ์การรักษา',
      'รับไว้รักษา (Admit) / ส่งต่อ (Refer) / เสียชีวิต',
      data.admitCount,
      '',
      data.deathCount,
      '',
      data.referCount,
      `Admit ${data.admitCount} ราย · Refer ${data.referCount} ราย · เสียชีวิตที่ ER ${data.deathCount} ราย`,
    ],
    [
      'สถิติหมวกกันน็อก (จยย.)',
      'สวมหมวกกันน็อก',
      data.helmetWornCount,
      data.helmetKnownTotal > 0 ? data.helmetCompliancePct : 0,
      data.helmetWornSevereCount,
      '',
      '',
      `เป้าหมาย สสจ. >= ${HELMET_TARGET_PCT}% (อัตราวิกฤต/ศีรษะในกลุ่มสวม ${data.helmetWornSeverePct}%)`,
    ],
    [
      'สถิติหมวกกันน็อก (จยย.)',
      'ไม่สวมหมวกกันน็อก',
      data.noHelmetCount,
      data.helmetKnownTotal > 0
        ? Number((100 - data.helmetCompliancePct).toFixed(1))
        : 0,
      data.noHelmetSevereCount,
      data.noHelmetCount,
      '',
      `อัตราวิกฤต/ศีรษะในกลุ่มไม่สวม ${data.noHelmetSeverePct}%${
        severityRatio ? ` (สูงกว่ากลุ่มสวม ${severityRatio} เท่า)` : ''
      }`,
    ],
    [
      'สถิติหมวกกันน็อก (จยย.)',
      'ไม่ระบุสถานะหมวกกันน็อก',
      data.helmetUnknownCount,
      data.motorcycleCases > 0
        ? Number(((data.helmetUnknownCount / data.motorcycleCases) * 100).toFixed(1))
        : 0,
      '',
      '',
      '',
      `ทราบสถานะชัดเจนรวม ${data.helmetKnownTotal} จาก ${data.motorcycleCases} ราย`,
    ],
    ...data.vehicleBreakdown.map((v) => [
      'แยกตามประเภทยานพาหนะ',
      v.vehicleType,
      v.count,
      v.pct,
      v.triage12Count,
      v.headInjuryCount,
      v.referCount,
      `คอลัมน์วิกฤต=T1-T2 · บาดเจ็บศีรษะ=${v.headInjuryCount} · ส่งต่อ=${v.referCount}`,
    ]),
    ...data.timeBandBreakdown.map((band) => [
      'แยกตามช่วงเวลาเสี่ยง',
      `${band.label} (${band.timeRange})`,
      band.count,
      band.pct,
      '',
      band.noHelmetCount,
      band.alcoholCount,
      `ไม่สวมหมวก ${band.noHelmetPct}% · แอลกอฮอล์ ${band.alcoholPct}%`,
    ]),
    ...data.ageGroupBreakdown.map((ag) => [
      'แยกตามกลุ่มอายุ',
      ag.ageGroup,
      ag.count,
      ag.pct,
      '',
      '',
      '',
      `ผู้บาดเจ็บรถ จยย. ${ag.motorcycleCount} ราย`,
    ]),
    ...data.hourlyCounts.map((count, hour) => {
      const pad = (n: number) => String(n).padStart(2, '0');
      const pct =
        data.totalTrafficCases > 0
          ? Number(((count / data.totalTrafficCases) * 100).toFixed(1))
          : 0;
      return [
        'ความถี่รายชั่วโมง (24 ชม.)',
        `${pad(hour)}:00–${pad((hour + 1) % 24)}:00`,
        count,
        pct,
        '',
        '',
        '',
        hour === data.peakHour ? 'ชั่วโมงสูงสุด (Peak Hour)' : '',
      ];
    }),
  ];

  downloadCsvFile(
    `donphut-trauma-road-safety-${summary.monthKey}${dayFilter ? `-d${dayFilter}` : ''}.csv`,
    headers,
    rows,
  );
}

export function exportActiveQueueCsv(items: ActivePatientAlertEvaluation[]) {
  const headers = [
    'รหัสคิว',
    'ผู้ป่วย',
    'อายุ',
    'เพศ',
    'Triage',
    'โซน/เตียง',
    'สถานะปัจจุบัน',
    'คลินิก',
    'อาการสำคัญ',
    'รอแพทย์ (นาที)',
    'อยู่ใน ER (นาที)',
    'ผลการเฝ้าระวังอัตโนมัติ',
  ];
  const rows = items.map((item) => [
    item.patient.queueCode,
    item.patient.maskedLabel,
    item.patient.age,
    item.patient.sex,
    `Level ${item.patient.triageLevel}`,
    `${item.patient.zone} (${item.patient.bedLabel})`,
    item.patient.stage,
    item.patient.clinic,
    item.patient.chiefComplaint,
    item.waitDoctorMin,
    item.losMin,
    item.alertReason,
  ]);
  downloadCsvFile('donphut-er-live-queue.csv', headers, rows);
}

export function downloadCsvTemplate() {
  const headers = [
    'day',
    'arrival_time',
    'triage_level',
    'doctor_wait_min',
    'los_min',
    'clinic',
    'diagnosis',
    'disposition',
    'revisit_48h',
    'insurance_right',
    'cost_thb',
    'refer_destination',
  ];
  const sampleRows = [
    [1, '09:15', 2, 8, 185, 'อายุรกรรม', 'Chest pain / ACS rule out (R07.4)', 'ส่งต่อ รพ.สระบุรี/ศูนย์', 0, 'สิทธิบัตรทอง (UC)', 2850, 'รพ.สระบุรี'],
    [1, '10:30', 3, 18, 125, 'ศัลยกรรม', 'Motorcycle accident (V29)', 'จำหน่ายกลับบ้าน', 0, 'พรบ. / กองทุนทดแทน', 1280, ''],
    [2, '14:20', 4, 28, 72, 'อายุรกรรม', 'FEVER (R50.9)', 'จำหน่ายกลับบ้าน', 0, 'ประกันสังคม (SSS)', 540, ''],
  ];
  downloadCsvFile('donphut-hosxp-er-template.csv', headers, sampleRows);
}

export function parseErVisitsCsv(
  csvText: string,
  monthKey: string,
): { visits: ErVisitRecord[]; error?: string } {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { visits: [], error: 'ไฟล์ CSV ต้องมีหัวตารางและข้อมูลอย่างน้อย 1 แถว' };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const dayIdx = idx('day');
  const timeIdx = idx('arrival_time');
  const triageIdx = idx('triage_level');
  const waitIdx = idx('doctor_wait_min');
  const losIdx = idx('los_min');
  const clinicIdx = idx('clinic');
  const dxIdx = idx('diagnosis');
  const dispIdx = idx('disposition');
  const revIdx = idx('revisit_48h');
  const insIdx = idx('insurance_right');
  const costIdx = idx('cost_thb');
  const referDestIdx = idx('refer_destination');

  if (dayIdx === -1 || triageIdx === -1 || losIdx === -1) {
    return {
      visits: [],
      error: 'ไม่พบคอลัมน์บังคับ (day, triage_level, los_min) กรุณาดาวน์โหลดไฟล์ตัวอย่างเพื่อดูรูปแบบ',
    };
  }

  const [yearNum, monNum] = monthKey.split('-').map(Number);
  const visits: ErVisitRecord[] = [];
  const validDispositions: DispositionType[] = [
    'จำหน่ายกลับบ้าน',
    'รับไว้ในโรงพยาบาล',
    'ส่งต่อ รพ.สระบุรี/ศูนย์',
    'ปฏิเสธการรักษา/หนีกลับ',
    'เสียชีวิตที่ ER',
  ];

  for (let i = 1; i < Math.min(lines.length, 15000); i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const day = Math.min(31, Math.max(1, Number(cols[dayIdx]) || 1));
    const tRaw = Number(cols[triageIdx]);
    const triageLevel: TriageLevel =
      tRaw >= 1 && tRaw <= 5 ? (Math.round(tRaw) as TriageLevel) : 3;

    let arrivalMin = 540;
    if (timeIdx !== -1 && cols[timeIdx]?.includes(':')) {
      const [hh, mm] = cols[timeIdx].split(':').map(Number);
      arrivalMin = Math.min(1439, Math.max(0, (hh || 0) * 60 + (mm || 0)));
    }

    const doctorWaitMin = Math.max(0, Math.min(600, Number(cols[waitIdx]) || 12));
    const losMin = Math.max(5, Math.min(1440, Number(cols[losIdx]) || 90));
    const clinic = (clinicIdx !== -1 && cols[clinicIdx]?.slice(0, 48)) || 'อายุรกรรม';
    const diagnosis = (dxIdx !== -1 && cols[dxIdx]?.slice(0, 80)) || 'FEVER (R50.9)';
    const dispRaw = dispIdx !== -1 ? (cols[dispIdx] as DispositionType) : 'จำหน่ายกลับบ้าน';
    const disposition = validDispositions.includes(dispRaw) ? dispRaw : 'จำหน่ายกลับบ้าน';
    const revisit48h = revIdx !== -1 && (cols[revIdx] === '1' || cols[revIdx]?.toLowerCase() === 'true');

    const dateObj = new Date(yearNum, monNum - 1, day);
    const dayOfWeek = (dateObj.getDay() + 6) % 7;

    let zone: ErZone = 'Waiting';
    if (triageLevel === 1) zone = 'Resuscitation';
    else if (triageLevel === 2) zone = 'Acute Care';
    else if (triageLevel === 3) zone = losMin > 180 ? 'Observation' : 'Acute Care';
    else zone = 'Fast Track';

    let insuranceRight: InsuranceRightType = 'สิทธิบัตรทอง (UC)';
    if (insIdx !== -1 && cols[insIdx]) {
      const rawIns = cols[insIdx].toLowerCase();
      if (rawIns.includes('ประกันสังคม') || rawIns.includes('sss')) {
        insuranceRight = 'ประกันสังคม (SSS)';
      } else if (rawIns.includes('ข้าราชการ') || rawIns.includes('อปท') || rawIns.includes('ofc')) {
        insuranceRight = 'ข้าราชการ / อปท.';
      } else if (rawIns.includes('พรบ') || rawIns.includes('ทดแทน') || rawIns.includes('wcf')) {
        insuranceRight = 'พรบ. / กองทุนทดแทน';
      } else if (rawIns.includes('ชำระ') || rawIns.includes('เงินสด') || rawIns.includes('self')) {
        insuranceRight = 'ชำระเงินเอง / อื่นๆ';
      }
    }
    const parsedCost = costIdx !== -1 ? Number(cols[costIdx]) : NaN;
    const estimatedCostThb =
      Number.isFinite(parsedCost) && parsedCost > 0
        ? Math.round(parsedCost)
        : undefined;

    let referDestination: ReferDestinationHospital | undefined;
    if (disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') {
      const rawRef = referDestIdx !== -1 ? cols[referDestIdx] || '' : '';
      if (rawRef.includes('พระพุทธบาท')) referDestination = 'รพ.พระพุทธบาท';
      else if (rawRef.includes('พระนารายณ์')) referDestination = 'รพ.พระนารายณ์มหาราช';
      else if (rawRef.includes('อยุธยา')) referDestination = 'รพ.พระนครศรีอยุธยา';
      else if (rawRef.includes('ธรรมศาสตร์') || rawRef.includes('มธ') || rawRef.includes('เฉพาะทาง')) {
        referDestination = 'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง';
      } else if (rawRef.includes('เอกชน') || rawRef.includes('ภูมิลำเนา')) {
        referDestination = 'รพ.เอกชน / ขอกลับภูมิลำเนา';
      } else {
        referDestination = 'รพ.สระบุรี';
      }
    }

    visits.push({
      id: `csv-${monthKey}-${i}`,
      monthKey,
      day,
      dayOfWeek,
      arrivalMin,
      triageWaitMin: 3,
      doctorWaitMin,
      losMin,
      triageLevel,
      reassessedTriage: triageLevel,
      clinic,
      diagnosis,
      disposition,
      revisit48h,
      revisit72h: revisit48h,
      zone,
      ageGroup: 'วัยทำงาน (15-59)',
      insuranceRight,
      estimatedCostThb,
      referDestination,
    });
  }

  return { visits };
}
