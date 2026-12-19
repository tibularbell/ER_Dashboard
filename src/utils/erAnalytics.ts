import { AVAILABLE_MONTHS } from '../data/erSeedEngine';
import {
  AlertActionItem,
  DispositionType,
  ErActivePatient,
  ErTargetConfig,
  ErVisitRecord,
  InsuranceBreakdownItem,
  InsuranceRightType,
  MonthlySummaryMetrics,
  ReferDestinationHospital,
  ReferDestinationItem,
  ReplayPatientSnapshot,
  TriageLevel,
} from '../types/er';
import { computeNurseShiftWorkload } from './nurseWorkload';
import { computeTraumaRoadAccidentSummary } from './traumaAnalytics';

const INSURANCE_ORDER: { name: InsuranceRightType; shortLabel: string }[] = [
  { name: 'สิทธิบัตรทอง (UC)', shortLabel: 'บัตรทอง (UC)' },
  { name: 'ประกันสังคม (SSS)', shortLabel: 'ประกันสังคม' },
  { name: 'ข้าราชการ / อปท.', shortLabel: 'ข้าราชการ' },
  { name: 'พรบ. / กองทุนทดแทน', shortLabel: 'พรบ. / กท.' },
  { name: 'ชำระเงินเอง / อื่นๆ', shortLabel: 'ชำระเงินเอง' },
];

const REFER_DESTINATIONS: { name: ReferDestinationHospital; shortLabel: string }[] = [
  { name: 'รพ.สระบุรี', shortLabel: 'รพ.สระบุรี' },
  { name: 'รพ.พระพุทธบาท', shortLabel: 'รพ.พระพุทธบาท' },
  { name: 'รพ.พระนารายณ์มหาราช', shortLabel: 'รพ.พระนารายณ์ฯ' },
  { name: 'รพ.พระนครศรีอยุธยา', shortLabel: 'รพ.อยุธยา' },
  { name: 'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง', shortLabel: 'รพ.มธ./ศูนย์' },
  { name: 'รพ.เอกชน / ขอกลับภูมิลำเนา', shortLabel: 'เอกชน/ภูมิลำเนา' },
];

const FALLBACK_COST_BY_TRIAGE: Record<TriageLevel, number> = {
  1: 3800,
  2: 1950,
  3: 980,
  4: 500,
  5: 340,
};

export function computeSummaryMetrics(
  monthKey: string,
  allVisits: ErVisitRecord[],
  targets: ErTargetConfig,
  selectedDay: number | null = null,
): MonthlySummaryMetrics {
  const desc =
    AVAILABLE_MONTHS.find((m) => m.monthKey === monthKey) ?? AVAILABLE_MONTHS[0];
  const visits =
    selectedDay === null
      ? allVisits
      : allVisits.filter((v) => v.day === selectedDay);

  const totalVisits = visits.length;

  // Daily breakdown always covers the whole month for chart context
  const dailyMap = new Map<number, { count: number; t12: number; over4h: number }>();
  for (let d = 1; d <= desc.daysInMonth; d++) {
    dailyMap.set(d, { count: 0, t12: 0, over4h: 0 });
  }
  for (const v of allVisits) {
    const entry = dailyMap.get(v.day);
    if (entry) {
      entry.count += 1;
      if (v.triageLevel <= 2) entry.t12 += 1;
      if (v.losMin > 240) entry.over4h += 1;
    }
  }

  const dailyPoints = Array.from(dailyMap.entries()).map(([day, val]) => ({
    day,
    label: `${day}`,
    count: val.count,
    triage1And2: val.t12,
    over4h: val.over4h,
  }));

  const nonZeroDays = dailyPoints.filter((d) => d.count > 0);
  const maxDay =
    nonZeroDays.length > 0
      ? nonZeroDays.reduce((a, b) => (b.count > a.count ? b : a))
      : { day: 1, count: 0 };
  const minDay =
    nonZeroDays.length > 0
      ? nonZeroDays.reduce((a, b) => (b.count < a.count ? b : a))
      : { day: 1, count: 0 };

  const activeDayCount = selectedDay === null ? Math.max(1, desc.daysInMonth) : 1;
  const avgPerDay = Number((totalVisits / activeDayCount).toFixed(1));

  const triageCounts: Record<TriageLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const waitSums: Record<TriageLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  let triage1DelayedCount = 0;
  let triage2OverTargetCount = 0;

  const losList: number[] = [];
  const losBuckets = { under1h: 0, h1to2: 0, h2to4: 0, h4to6: 0, over6h: 0 };
  let losOver4hCount = 0;
  let losOver6hCount = 0;

  const dispositions: Record<DispositionType, number> = {
    'จำหน่ายกลับบ้าน': 0,
    'รับไว้ในโรงพยาบาล': 0,
    'ส่งต่อ รพ.สระบุรี/ศูนย์': 0,
    'ปฏิเสธการรักษา/หนีกลับ': 0,
    'เสียชีวิตที่ ER': 0,
  };

  const clinicMap = new Map<string, number>();
  const dxMap = new Map<string, number>();
  const hourlyCounts = new Array<number>(24).fill(0);
  const dowDaySet = Array.from({ length: 7 }, () => new Set<number>());
  const heatmapRaw = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));

  let underTriageCount = 0;
  let overTriageCount = 0;
  let exactTriageCount = 0;
  let revisit48hCount = 0;
  let revisit48hAdmittedCount = 0;
  let revisit72hCount = 0;

  const insuranceCountMap = new Map<InsuranceRightType, number>();
  const insuranceCostMap = new Map<InsuranceRightType, number>();
  for (const item of INSURANCE_ORDER) {
    insuranceCountMap.set(item.name, 0);
    insuranceCostMap.set(item.name, 0);
  }
  let totalEstimatedCostThb = 0;

  const referMap = new Map<
    ReferDestinationHospital,
    { count: number; t12: number; losSum: number; dxCounts: Map<string, number> }
  >();
  for (const dest of REFER_DESTINATIONS) {
    referMap.set(dest.name, { count: 0, t12: 0, losSum: 0, dxCounts: new Map() });
  }
  let totalReferOutCount = 0;

  for (const v of visits) {
    triageCounts[v.triageLevel] += 1;
    waitSums[v.triageLevel] += v.doctorWaitMin;

    if (v.triageLevel === 1 && v.doctorWaitMin > targets.triage1MaxWaitMin) {
      triage1DelayedCount += 1;
    }
    if (v.triageLevel === 2 && v.doctorWaitMin > targets.triage2MaxWaitMin) {
      triage2OverTargetCount += 1;
    }

    losList.push(v.losMin);
    if (v.losMin < 60) losBuckets.under1h += 1;
    else if (v.losMin < 120) losBuckets.h1to2 += 1;
    else if (v.losMin < 240) losBuckets.h2to4 += 1;
    else if (v.losMin <= 360) losBuckets.h4to6 += 1;
    else losBuckets.over6h += 1;

    if (v.losMin > 240) losOver4hCount += 1;
    if (v.losMin > 360) losOver6hCount += 1;

    dispositions[v.disposition] = (dispositions[v.disposition] || 0) + 1;
    clinicMap.set(v.clinic, (clinicMap.get(v.clinic) || 0) + 1);
    dxMap.set(v.diagnosis, (dxMap.get(v.diagnosis) || 0) + 1);

    const h = Math.min(23, Math.max(0, Math.floor(v.arrivalMin / 60)));
    hourlyCounts[h] += 1;
    heatmapRaw[v.dayOfWeek][h] += 1;
    dowDaySet[v.dayOfWeek].add(v.day);

    if (v.reassessedTriage < v.triageLevel) underTriageCount += 1;
    else if (v.reassessedTriage > v.triageLevel) overTriageCount += 1;
    else exactTriageCount += 1;

    if (v.revisit48h) {
      revisit48hCount += 1;
      if (v.triageLevel <= 3) revisit48hAdmittedCount += 1;
    }
    if (v.revisit72h) revisit72hCount += 1;

    const right: InsuranceRightType = v.insuranceRight ?? 'สิทธิบัตรทอง (UC)';
    const cost =
      typeof v.estimatedCostThb === 'number' && v.estimatedCostThb > 0
        ? v.estimatedCostThb
        : FALLBACK_COST_BY_TRIAGE[v.triageLevel];
    insuranceCountMap.set(right, (insuranceCountMap.get(right) || 0) + 1);
    insuranceCostMap.set(right, (insuranceCostMap.get(right) || 0) + cost);
    totalEstimatedCostThb += cost;

    if (v.disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') {
      totalReferOutCount += 1;
      const destKey: ReferDestinationHospital = v.referDestination ?? 'รพ.สระบุรี';
      const entry = referMap.get(destKey);
      if (entry) {
        entry.count += 1;
        if (v.triageLevel <= 2) entry.t12 += 1;
        entry.losSum += v.losMin;
        const shortDx = v.diagnosis.split(' (')[0];
        entry.dxCounts.set(shortDx, (entry.dxCounts.get(shortDx) || 0) + 1);
      }
    }
  }

  const avgWaitByTriage: Record<TriageLevel, number> = {
    1: triageCounts[1] ? Number((waitSums[1] / triageCounts[1]).toFixed(1)) : 0,
    2: triageCounts[2] ? Number((waitSums[2] / triageCounts[2]).toFixed(1)) : 0,
    3: triageCounts[3] ? Number((waitSums[3] / triageCounts[3]).toFixed(1)) : 0,
    4: triageCounts[4] ? Number((waitSums[4] / triageCounts[4]).toFixed(1)) : 0,
    5: triageCounts[5] ? Number((waitSums[5] / triageCounts[5]).toFixed(1)) : 0,
  };

  losList.sort((a, b) => a - b);
  const medianLosMin = losList.length
    ? losList[Math.floor(losList.length / 2)]
    : 0;
  const avgLosMin = losList.length
    ? Math.round(losList.reduce((a, b) => a + b, 0) / losList.length)
    : 0;

  const pct = (n: number, denom = totalVisits) =>
    denom > 0 ? Number(((n / denom) * 100).toFixed(1)) : 0;

  const heatmapMatrix = heatmapRaw.map((row, dow) => {
    const daysCount = Math.max(1, dowDaySet[dow].size);
    return row.map((sum) => Number((sum / daysCount).toFixed(1)));
  });

  const clinics = Array.from(clinicMap.entries())
    .map(([name, count]) => ({ name, count, pct: pct(count) }))
    .sort((a, b) => b.count - a.count);

  const topDiagnoses = Array.from(dxMap.entries())
    .map(([name, count]) => ({ name, count, pct: pct(count) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const insuranceBreakdown: InsuranceBreakdownItem[] = INSURANCE_ORDER.map((item) => {
    const count = insuranceCountMap.get(item.name) || 0;
    const totalCostThb = Math.round(insuranceCostMap.get(item.name) || 0);
    return {
      name: item.name,
      shortLabel: item.shortLabel,
      count,
      pct: pct(count),
      totalCostThb,
      avgCostThb: count > 0 ? Math.round(totalCostThb / count) : 0,
      costPct:
        totalEstimatedCostThb > 0
          ? Number(((totalCostThb / totalEstimatedCostThb) * 100).toFixed(1))
          : 0,
    };
  }).sort((a, b) => b.count - a.count);

  const avgCostPerVisitThb =
    totalVisits > 0 ? Math.round(totalEstimatedCostThb / totalVisits) : 0;

  const referDestinations: ReferDestinationItem[] = REFER_DESTINATIONS.map((dest) => {
    const entry = referMap.get(dest.name);
    const count = entry?.count ?? 0;
    let topDiagnosis = '-';
    if (entry && entry.dxCounts.size > 0) {
      topDiagnosis = Array.from(entry.dxCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
    }
    return {
      name: dest.name,
      shortLabel: dest.shortLabel,
      count,
      pct: pct(count, totalReferOutCount),
      triage12Count: entry?.t12 ?? 0,
      avgLosMin: count > 0 ? Math.round((entry?.losSum ?? 0) / count) : 0,
      topDiagnosis,
    };
  })
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count);

  const nurseShiftWorkload = computeNurseShiftWorkload(
    visits,
    desc.daysInMonth,
    selectedDay,
  );

  const traumaAnalytics = computeTraumaRoadAccidentSummary(visits);

  // Peak 4-hour window (e.g. 09:00-13:00)
  let bestStart = 9;
  let bestSum = 0;
  for (let h = 0; h <= 20; h++) {
    const s = hourlyCounts[h] + hourlyCounts[h + 1] + hourlyCounts[h + 2] + hourlyCounts[h + 3];
    if (s > bestSum) {
      bestSum = s;
      bestStart = h;
    }
  }
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const peakWindowLabel = `${pad2(bestStart)}:00-${pad2(bestStart + 4)}:00`;
  const peakWindowPct = pct(bestSum);

  // Estimate peak concurrent occupancy from hourly arrivals & average LOS
  const peakHourlyAvg = Math.max(
    ...hourlyCounts.map((c) => c / activeDayCount),
    0,
  );
  const avgHourlyPatients = (avgPerDay / 24) * (avgLosMin / 60);
  const peakConcurrentPatients = Math.max(
    1,
    Math.round(peakHourlyAvg * Math.min(3.2, Math.max(1.2, avgLosMin / 60))),
  );
  const avgOccupancyPct = Number(
    ((avgHourlyPatients / Math.max(1, targets.erBedCapacity)) * 100).toFixed(1),
  );
  const peakOccupancyRatio = peakConcurrentPatients / Math.max(1, targets.erBedCapacity);
  const overcrowdingStatus =
    peakOccupancyRatio >= 1.15
      ? 'แออัดสูง (Level 4-5)'
      : peakOccupancyRatio >= 0.85
        ? 'หนาแน่นปานกลาง (Level 3)'
        : 'ปกติ (Level 1-2)';

  const losOver4hPct = pct(losOver4hCount);
  const losOver6hPct = pct(losOver6hCount);
  const underTriagePct = pct(underTriageCount);
  const overTriagePct = pct(overTriageCount);
  const exactTriagePct = pct(exactTriageCount);
  const revisit48hPct = pct(revisit48hCount);
  const revisit72hPct = pct(revisit72hCount);
  const admitRatePct = pct(dispositions['รับไว้ในโรงพยาบาล']);
  const referRatePct = pct(dispositions['ส่งต่อ รพ.สระบุรี/ศูนย์']);
  const amaOrAbscondCount = dispositions['ปฏิเสธการรักษา/หนีกลับ'];
  const deathCount = dispositions['เสียชีวิตที่ ER'];

  // Build clinical Alert & Action checklist
  const alerts: AlertActionItem[] = [
    {
      id: 'alert-los6',
      severity: losOver6hPct > targets.losOver6hMaxPct ? 'critical' : 'nominal',
      title: 'อยู่ใน ER นานเกิน 6 ชั่วโมง',
      detail: `${losOver6hCount.toLocaleString()} ราย (${losOver6hPct}%) · เป้าหมาย ≤ ${targets.losOver6hMaxPct}%`,
      statusLabel:
        losOver6hPct > targets.losOver6hMaxPct ? 'เร่งดำเนินการ' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-8',
    },
    {
      id: 'alert-ama',
      severity: amaOrAbscondCount > Math.max(3, Math.round(totalVisits * 0.01)) ? 'critical' : 'nominal',
      title: 'หนีกลับ / ปฏิเสธการรักษา',
      detail: `${amaOrAbscondCount.toLocaleString()} ราย (${pct(amaOrAbscondCount)}%)`,
      statusLabel:
        amaOrAbscondCount > Math.max(3, Math.round(totalVisits * 0.01))
          ? 'เร่งดำเนินการ'
          : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-6',
    },
    {
      id: 'alert-t2-wait',
      severity:
        triageCounts[2] > 0 && triage2OverTargetCount / triageCounts[2] > 0.15
          ? 'warning'
          : 'nominal',
      title: `Triage 2 รอแพทย์เกิน ${targets.triage2MaxWaitMin} นาที`,
      detail: `${triage2OverTargetCount.toLocaleString()} จาก ${triageCounts[2].toLocaleString()} ราย (${pct(triage2OverTargetCount, triageCounts[2])}%)`,
      statusLabel:
        triageCounts[2] > 0 && triage2OverTargetCount / triageCounts[2] > 0.15
          ? 'ติดตาม'
          : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-5',
    },
    {
      id: 'alert-death',
      severity: deathCount > 0 ? 'warning' : 'nominal',
      title: 'เสียชีวิตที่ ER — ทบทวนทุกราย',
      detail: `${deathCount.toLocaleString()} ราย`,
      statusLabel: deathCount > 0 ? 'ติดตาม' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-6',
    },
    {
      id: 'alert-peak',
      severity: peakWindowPct >= 24 ? 'warning' : 'nominal',
      title: `ชั่วโมงเร่งด่วน ${peakWindowLabel}`,
      detail: `พิจารณาเสริมอัตรากำลังช่วงนี้ (${peakWindowPct}% ของผู้ป่วย)`,
      statusLabel: peakWindowPct >= 24 ? 'ติดตาม' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-12',
    },
    {
      id: 'alert-t1',
      severity: triage1DelayedCount > 0 ? 'warning' : 'nominal',
      title: 'Triage 1 ไม่ได้พบแพทย์ทันที',
      detail: `${triage1DelayedCount.toLocaleString()} จาก ${triageCounts[1].toLocaleString()} ราย (${pct(triage1DelayedCount, triageCounts[1])}%)`,
      statusLabel: triage1DelayedCount > 0 ? 'ติดตาม' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-5',
    },
    {
      id: 'alert-admit',
      severity: admitRatePct > 28 ? 'warning' : 'nominal',
      title: 'อัตรา Admit — ติดตามเตียงรับผู้ป่วย',
      detail: `${admitRatePct}% (${dispositions['รับไว้ในโรงพยาบาล'].toLocaleString()} ราย)`,
      statusLabel: admitRatePct > 28 ? 'ติดตาม' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-6',
    },
    {
      id: 'alert-undertriage',
      severity: underTriagePct > targets.underTriageMaxPct ? 'critical' : 'nominal',
      title: `Under-triage (เป้า ≤ ${targets.underTriageMaxPct}%)`,
      detail: `${underTriageCount.toLocaleString()} ราย (${underTriagePct}%) — ทบทวนรายเคส`,
      statusLabel:
        underTriagePct > targets.underTriageMaxPct ? 'เร่งดำเนินการ' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-13',
    },
    {
      id: 'alert-overtriage',
      severity: overTriagePct > targets.overTriageMaxPct ? 'warning' : 'nominal',
      title: `Over-triage (เป้า ≤ ${targets.overTriageMaxPct}%)`,
      detail: `${overTriageCount.toLocaleString()} ราย (${overTriagePct}%)`,
      statusLabel:
        overTriagePct > targets.overTriageMaxPct ? 'ติดตาม' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-13',
    },
    {
      id: 'alert-revisit',
      severity: revisit48hPct > targets.revisit48hMaxPct ? 'critical' : 'nominal',
      title: `กลับมาซ้ำภายใน 48 ชม. (เป้า ≤ ${targets.revisit48hMaxPct}%)`,
      detail: `${revisit48hCount.toLocaleString()} ราย (${revisit48hPct}%) · Admit ${revisit48hAdmittedCount} ราย`,
      statusLabel:
        revisit48hPct > targets.revisit48hMaxPct ? 'เร่งดำเนินการ' : 'อยู่ในเกณฑ์',
      targetSectionId: 'sec-14',
    },
  ];

  return {
    monthKey,
    thaiMonthLabel: desc.thaiLabel,
    thaiMonthShort: desc.thaiShort,
    daysInMonth: desc.daysInMonth,
    totalVisits,
    avgPerDay,
    maxDay,
    minDay,
    triageCounts,
    avgWaitByTriage,
    triage1ImmediateCount: triageCounts[1] - triage1DelayedCount,
    triage1DelayedCount,
    triage2OverTargetCount,
    medianLosMin,
    avgLosMin,
    losBuckets,
    losOver4hCount,
    losOver4hPct,
    losOver6hCount,
    losOver6hPct,
    dispositions,
    admitRatePct,
    referRatePct,
    amaOrAbscondCount,
    deathCount,
    clinics,
    topDiagnoses,
    hourlyCounts,
    dailyPoints,
    heatmapMatrix,
    underTriageCount,
    underTriagePct,
    overTriageCount,
    overTriagePct,
    exactTriagePct,
    revisit48hCount,
    revisit48hPct,
    revisit48hAdmittedCount,
    revisit72hCount,
    revisit72hPct,
    peakConcurrentPatients,
    avgOccupancyPct,
    overcrowdingStatus,
    peakWindowLabel,
    peakWindowPct,
    insuranceBreakdown,
    totalEstimatedCostThb: Math.round(totalEstimatedCostThb),
    avgCostPerVisitThb,
    referDestinations,
    totalReferOutCount,
    nurseShiftWorkload,
    traumaAnalytics,
    alerts,
  };
}

export function getReplaySnapshotAtMinute(
  dayVisits: ErVisitRecord[],
  minuteOfDay: number,
): ReplayPatientSnapshot[] {
  const active: ReplayPatientSnapshot[] = [];
  for (const v of dayVisits) {
    const departureMin = v.arrivalMin + v.losMin;
    if (v.arrivalMin <= minuteOfDay && departureMin > minuteOfDay) {
      const elapsedMin = minuteOfDay - v.arrivalMin;
      const waitingDoctor = elapsedMin < v.triageWaitMin + v.doctorWaitMin;
      active.push({
        id: v.id,
        triageLevel: v.triageLevel,
        zone: elapsedMin < v.triageWaitMin ? 'Triage' : v.zone,
        clinic: v.clinic,
        diagnosis: v.diagnosis,
        elapsedMin,
        waitingDoctor,
        progressPct: Math.min(100, Math.round((elapsedMin / Math.max(1, v.losMin)) * 100)),
      });
    }
  }
  return active.sort((a, b) => a.triageLevel - b.triageLevel || b.elapsedMin - a.elapsedMin);
}

export interface ActivePatientAlertEvaluation {
  patient: ErActivePatient;
  waitDoctorMin: number;
  losMin: number;
  waitExceeded: boolean;
  losWarning4h: boolean;
  losCritical6h: boolean;
  alertLevel: 'critical' | 'warning' | 'nominal';
  alertReason: string;
}

export function evaluateActivePatientStatus(
  patient: ErActivePatient,
  nowMs: number,
  targets: ErTargetConfig,
): ActivePatientAlertEvaluation {
  const arrivalMs = new Date(patient.arrivalIso).getTime();
  const losMin = Math.max(0, Math.round((nowMs - arrivalMs) / 60_000));

  const seenMs = patient.doctorSeenIso
    ? new Date(patient.doctorSeenIso).getTime()
    : nowMs;
  const waitDoctorMin = Math.max(0, Math.round((seenMs - arrivalMs) / 60_000));

  const maxWaitByTriage: Record<TriageLevel, number> = {
    1: targets.triage1MaxWaitMin,
    2: targets.triage2MaxWaitMin,
    3: targets.triage3MaxWaitMin,
    4: targets.triage4MaxWaitMin,
    5: targets.triage5MaxWaitMin,
  };

  const targetWait = maxWaitByTriage[patient.triageLevel];
  const isStillWaiting =
    patient.stage === 'รอคัดกรอง' || patient.stage === 'รอพบแพทย์';
  const waitExceeded = isStillWaiting && waitDoctorMin > targetWait;
  const losCritical6h = losMin >= 360;
  const losWarning4h = !losCritical6h && losMin >= 240;

  let alertLevel: 'critical' | 'warning' | 'nominal' = 'nominal';
  let alertReason = 'อยู่ในเกณฑ์เวลา';

  if (losCritical6h) {
    alertLevel = 'critical';
    alertReason = `อยู่ใน ER เกิน 6 ชม. (${Math.floor(losMin / 60)} ชม. ${losMin % 60} น.)`;
  } else if (patient.triageLevel <= 2 && waitExceeded) {
    alertLevel = 'critical';
    alertReason = `Triage ${patient.triageLevel} รอแพทย์เกิน ${targetWait} นาที`;
  } else if (losWarning4h) {
    alertLevel = 'warning';
    alertReason = `อยู่ใน ER เกิน 4 ชม. (${Math.floor(losMin / 60)} ชม. ${losMin % 60} น.)`;
  } else if (waitExceeded) {
    alertLevel = 'warning';
    alertReason = `รอพบแพทย์เกินเกณฑ์ ${targetWait} นาที`;
  }

  return {
    patient,
    waitDoctorMin,
    losMin,
    waitExceeded,
    losWarning4h,
    losCritical6h,
    alertLevel,
    alertReason,
  };
}
