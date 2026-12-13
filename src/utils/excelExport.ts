import * as XLSX from 'xlsx';
import {
  ErTargetConfig,
  ErVisitRecord,
  MonthlySummaryMetrics,
} from '../types/er';

function formatArrivalTime(arrivalMin: number): string {
  const hh = Math.floor(arrivalMin / 60) % 24;
  const mm = arrivalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function exportSsjExcelWorkbook(params: {
  summary: MonthlySummaryMetrics;
  monthVisits: ErVisitRecord[];
  targets: ErTargetConfig;
  selectedDay: number | null;
}) {
  const { summary, monthVisits, targets, selectedDay } = params;
  const wb = XLSX.utils.book_new();

  const periodLabel = selectedDay
    ? `วันที่ ${selectedDay} ${summary.thaiMonthLabel}`
    : `ตลอดเดือน ${summary.thaiMonthLabel}`;

  // Sheet 1: สรุปสถิติ สสจ.
  const kpiRows = [
    {
      หมวดหมู่: 'ข้อมูลทั่วไป',
      ตัวชี้วัด: 'โรงพยาบาล',
      ผลงาน: targets.hospitalName,
      เป้าหมาย_สธ: '-',
      ผลการประเมิน: '-',
    },
    {
      หมวดหมู่: 'ข้อมูลทั่วไป',
      ตัวชี้วัด: 'ช่วงเวลาที่รายงาน',
      ผลงาน: periodLabel,
      เป้าหมาย_สธ: '-',
      ผลการประเมิน: '-',
    },
    {
      หมวดหมู่: 'ปริมาณผู้ป่วย',
      ตัวชี้วัด: 'ผู้ป่วยมารับบริการทั้งหมด (ราย)',
      ผลงาน: summary.totalVisits,
      เป้าหมาย_สธ: `เฉลี่ย ${summary.avgPerDay} ราย/วัน`,
      ผลการประเมิน: 'ข้อมูลสรุป',
    },
    {
      หมวดหมู่: 'ความเร่งด่วน (Triage)',
      ตัวชี้วัด: 'Triage 1 — วิกฤต (ราย)',
      ผลงาน: summary.triageCounts[1],
      เป้าหมาย_สธ: `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[1]} น. (เป้า ≤ ${targets.triage1MaxWaitMin} น.)`,
      ผลการประเมิน: summary.triage1DelayedCount === 0 ? 'ผ่านเกณฑ์' : 'ติดตาม',
    },
    {
      หมวดหมู่: 'ความเร่งด่วน (Triage)',
      ตัวชี้วัด: 'Triage 2 — ฉุกเฉิน (ราย)',
      ผลงาน: summary.triageCounts[2],
      เป้าหมาย_สธ: `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[2]} น. (เป้า ≤ ${targets.triage2MaxWaitMin} น.)`,
      ผลการประเมิน:
        summary.avgWaitByTriage[2] <= targets.triage2MaxWaitMin ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ความเร่งด่วน (Triage)',
      ตัวชี้วัด: 'Triage 3 — เร่งด่วน (ราย)',
      ผลงาน: summary.triageCounts[3],
      เป้าหมาย_สธ: `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[3]} น. (เป้า ≤ ${targets.triage3MaxWaitMin} น.)`,
      ผลการประเมิน:
        summary.avgWaitByTriage[3] <= targets.triage3MaxWaitMin ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ความเร่งด่วน (Triage)',
      ตัวชี้วัด: 'Triage 4 — กึ่งเร่งด่วน (ราย)',
      ผลงาน: summary.triageCounts[4],
      เป้าหมาย_สธ: `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[4]} น. (เป้า ≤ ${targets.triage4MaxWaitMin} น.)`,
      ผลการประเมิน:
        summary.avgWaitByTriage[4] <= targets.triage4MaxWaitMin ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ความเร่งด่วน (Triage)',
      ตัวชี้วัด: 'Triage 5 — ไม่เร่งด่วน (ราย)',
      ผลงาน: summary.triageCounts[5],
      เป้าหมาย_สธ: `รอแพทย์เฉลี่ย ${summary.avgWaitByTriage[5]} น. (เป้า ≤ ${targets.triage5MaxWaitMin} น.)`,
      ผลการประเมิน:
        summary.avgWaitByTriage[5] <= targets.triage5MaxWaitMin ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ระยะเวลาใน ER (LOS)',
      ตัวชี้วัด: 'มัธยฐานระยะเวลาใน ER (นาที)',
      ผลงาน: summary.medianLosMin,
      เป้าหมาย_สธ: '< 240 นาที',
      ผลการประเมิน: summary.medianLosMin < 240 ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ระยะเวลาใน ER (LOS)',
      ตัวชี้วัด: 'อยู่ใน ER > 4 ชั่วโมง (%)',
      ผลงาน: `${summary.losOver4hPct}% (${summary.losOver4hCount} ราย)`,
      เป้าหมาย_สธ: `≤ ${targets.losOver4hMaxPct}%`,
      ผลการประเมิน:
        summary.losOver4hPct <= targets.losOver4hMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'ระยะเวลาใน ER (LOS)',
      ตัวชี้วัด: 'อยู่ใน ER > 6 ชั่วโมง (%)',
      ผลงาน: `${summary.losOver6hPct}% (${summary.losOver6hCount} ราย)`,
      เป้าหมาย_สธ: `≤ ${targets.losOver6hMaxPct}%`,
      ผลการประเมิน:
        summary.losOver6hPct <= targets.losOver6hMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'คุณภาพการคัดกรอง',
      ตัวชี้วัด: 'Under-triage (%)',
      ผลงาน: `${summary.underTriagePct}% (${summary.underTriageCount} ราย)`,
      เป้าหมาย_สธ: `≤ ${targets.underTriageMaxPct}%`,
      ผลการประเมิน:
        summary.underTriagePct <= targets.underTriageMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'คุณภาพการคัดกรอง',
      ตัวชี้วัด: 'Over-triage (%)',
      ผลงาน: `${summary.overTriagePct}% (${summary.overTriageCount} ราย)`,
      เป้าหมาย_สธ: `≤ ${targets.overTriageMaxPct}%`,
      ผลการประเมิน:
        summary.overTriagePct <= targets.overTriageMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'คุณภาพการดูแลต่อเนื่อง',
      ตัวชี้วัด: 'กลับมาซ้ำภายใน 48 ชั่วโมง (%)',
      ผลงาน: `${summary.revisit48hPct}% (${summary.revisit48hCount} ราย)`,
      เป้าหมาย_สธ: `≤ ${targets.revisit48hMaxPct}%`,
      ผลการประเมิน:
        summary.revisit48hPct <= targets.revisit48hMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
    },
    {
      หมวดหมู่: 'การจำหน่ายและส่งต่อ',
      ตัวชี้วัด: 'อัตรา Admit / ส่งต่อ Refer (%)',
      ผลงาน: `${summary.admitRatePct}% / ${summary.referRatePct}%`,
      เป้าหมาย_สธ: 'ติดตามเตียงรองรับ',
      ผลการประเมิน: 'ข้อมูลสรุป',
    },
    {
      หมวดหมู่: 'ความแออัด',
      ตัวชี้วัด: 'ระดับความแออัดเฉลี่ย',
      ผลงาน: summary.overcrowdingStatus,
      เป้าหมาย_สธ: `ความจุ ${targets.erBedCapacity} เตียง`,
      ผลการประเมิน: summary.overcrowdingStatus.includes('ปกติ') ? 'ผ่านเกณฑ์' : 'เฝ้าระวัง',
    },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(kpiRows);
  wsSummary['!cols'] = [
    { wch: 24 },
    { wch: 36 },
    { wch: 28 },
    { wch: 34 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปสถิติ สสจ.');

  // Sheet 2: สถิติรายวัน
  const dailyBucket = new Map<
    number,
    {
      total: number;
      t1: number;
      t2: number;
      t3: number;
      t4: number;
      t5: number;
      over4h: number;
      over6h: number;
      admit: number;
      refer: number;
      rev48: number;
    }
  >();
  for (let d = 1; d <= summary.daysInMonth; d++) {
    if (selectedDay !== null && d !== selectedDay) continue;
    dailyBucket.set(d, {
      total: 0,
      t1: 0,
      t2: 0,
      t3: 0,
      t4: 0,
      t5: 0,
      over4h: 0,
      over6h: 0,
      admit: 0,
      refer: 0,
      rev48: 0,
    });
  }
  for (const v of monthVisits) {
    const b = dailyBucket.get(v.day);
    if (!b) continue;
    b.total += 1;
    if (v.triageLevel === 1) b.t1 += 1;
    else if (v.triageLevel === 2) b.t2 += 1;
    else if (v.triageLevel === 3) b.t3 += 1;
    else if (v.triageLevel === 4) b.t4 += 1;
    else b.t5 += 1;
    if (v.losMin > 240) b.over4h += 1;
    if (v.losMin > 360) b.over6h += 1;
    if (v.disposition === 'รับไว้ในโรงพยาบาล') b.admit += 1;
    if (v.disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') b.refer += 1;
    if (v.revisit48h) b.rev48 += 1;
  }

  const dailyRows = Array.from(dailyBucket.entries()).map(([day, b]) => ({
    วันที่: `${day} ${summary.thaiMonthShort}`,
    ผู้ป่วยทั้งหมด: b.total,
    Triage_1: b.t1,
    Triage_2: b.t2,
    Triage_3: b.t3,
    Triage_4: b.t4,
    Triage_5: b.t5,
    'อยู่ใน_ER_เกิน_4ชม': b.over4h,
    'อยู่ใน_ER_เกิน_6ชม': b.over6h,
    Admit: b.admit,
    Refer: b.refer,
    'กลับมาซ้ำ_48ชม': b.rev48,
  }));
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  wsDaily['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDaily, 'สถิติรายวัน');

  // Sheet 3: รายการผู้ป่วยรายวัน (De-identified visit-level log)
  const filteredVisits =
    selectedDay === null
      ? monthVisits
      : monthVisits.filter((v) => v.day === selectedDay);
  const visitRows = filteredVisits.map((v, idx) => ({
    ลำดับ: idx + 1,
    รหัส_Visit: v.id,
    วันที่: `${v.day} ${summary.thaiMonthShort}`,
    เวลาที่มาถึง: formatArrivalTime(v.arrivalMin),
    กลุ่มอายุ: v.ageGroup,
    สิทธิ์การรักษา: v.insuranceRight ?? 'สิทธิบัตรทอง (UC)',
    ระดับ_Triage: v.triageLevel,
    โซนบริการ: v.zone,
    คลินิก: v.clinic,
    การวินิจฉัย_Dx: v.diagnosis,
    รอคัดกรอง_นาที: v.triageWaitMin,
    รอพบแพทย์_นาที: v.doctorWaitMin,
    ระยะเวลาใน_ER_นาที: v.losMin,
    การจำหน่าย_ส่งต่อ: v.disposition,
    ค่าใช้จ่ายประมาณการ_บาท: v.estimatedCostThb ?? 0,
    กลับมาซ้ำ_48ชม: v.revisit48h ? 'ใช่' : 'ไม่ใช่',
  }));
  const wsVisits = XLSX.utils.json_to_sheet(visitRows);
  wsVisits['!cols'] = [
    { wch: 8 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 12 },
    { wch: 15 },
    { wch: 16 },
    { wch: 34 },
    { wch: 15 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsVisits, 'ข้อมูลผู้ป่วยรายวัน');

  // Sheet 4: คลินิกและ Top 10 Dx
  const dxClinicRows = [
    ...summary.clinics.map((c) => ({
      ประเภท: 'แผนกคลินิก',
      รายการ: c.name,
      จำนวน_ราย: c.count,
      ร้อยละ: c.pct,
    })),
    ...summary.topDiagnoses.map((d, i) => ({
      ประเภท: `Top 10 Dx (#${i + 1})`,
      รายการ: d.name,
      จำนวน_ราย: d.count,
      ร้อยละ: d.pct,
    })),
  ];
  const wsDx = XLSX.utils.json_to_sheet(dxClinicRows);
  wsDx['!cols'] = [{ wch: 20 }, { wch: 36 }, { wch: 14 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsDx, 'คลินิกและ Top 10 Dx');

  // Sheet 5: สัดส่วนสิทธิ์การรักษาและค่าใช้จ่าย
  const insRows = summary.insuranceBreakdown.map((item) => ({
    ประเภทสิทธิ์การรักษา: item.name,
    จำนวนผู้ป่วย_ราย: item.count,
    สัดส่วนผู้ป่วย_ร้อยละ: item.pct,
    ค่าใช้จ่ายประมาณการรวม_บาท: item.totalCostThb,
    สัดส่วนค่าใช้จ่าย_ร้อยละ: item.costPct,
    ค่าใช้จ่ายเฉลี่ยต่อราย_บาท: item.avgCostThb,
  }));
  const wsIns = XLSX.utils.json_to_sheet(insRows);
  wsIns['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsIns, 'สิทธิ์การรักษาและค่าใช้จ่าย');

  const filename = `donphut-er-ssj-${summary.monthKey}${selectedDay ? `-day${selectedDay}` : ''}.xlsx`;
  XLSX.writeFile(wb, filename);
}

export function exportMultiMonthExcelWorkbook(
  summaries: MonthlySummaryMetrics[],
  targets: ErTargetConfig,
) {
  const wb = XLSX.utils.book_new();
  const rows = summaries.map((m) => ({
    เดือน: m.thaiMonthLabel,
    ผู้ป่วยทั้งหมด_ราย: m.totalVisits,
    เฉลี่ยต่อวัน_ราย: m.avgPerDay,
    Triage_1: m.triageCounts[1],
    Triage_2: m.triageCounts[2],
    Triage_3: m.triageCounts[3],
    Triage_4: m.triageCounts[4],
    Triage_5: m.triageCounts[5],
    รอแพทย์_T2_นาที: m.avgWaitByTriage[2],
    มัธยฐาน_LOS_นาที: m.medianLosMin,
    'อยู่ใน_ER_เกิน_4ชม_pct': m.losOver4hPct,
    'อยู่ใน_ER_เกิน_6ชม_pct': m.losOver6hPct,
    Admit_pct: m.admitRatePct,
    Refer_pct: m.referRatePct,
    Under_Triage_pct: m.underTriagePct,
    Over_Triage_pct: m.overTriagePct,
    Revisit_48ชม_pct: m.revisit48hPct,
    ระดับความแออัด: m.overcrowdingStatus,
  }));

  const wsMain = XLSX.utils.json_to_sheet(rows);
  wsMain['!cols'] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 15 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'เปรียบเทียบ 12 เดือน สสจ.');

  const targetSheet = XLSX.utils.json_to_sheet([
    {
      โรงพยาบาล: targets.hospitalName,
      จำนวนเตียง_ER: targets.erBedCapacity,
      เป้า_T1_นาที: targets.triage1MaxWaitMin,
      เป้า_T2_นาที: targets.triage2MaxWaitMin,
      เป้า_T3_นาที: targets.triage3MaxWaitMin,
      'เป้า_LOS_เกิน4ชม_pct': targets.losOver4hMaxPct,
      'เป้า_LOS_เกิน6ชม_pct': targets.losOver6hMaxPct,
      'เป้า_UnderTriage_pct': targets.underTriageMaxPct,
      'เป้า_Revisit48ชม_pct': targets.revisit48hMaxPct,
    },
  ]);
  XLSX.utils.book_append_sheet(wb, targetSheet, 'เกณฑ์เป้าหมาย สธ.');

  XLSX.writeFile(wb, 'donphut-er-ssj-12months.xlsx');
}
