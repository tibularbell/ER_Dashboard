import {
  ErVisitRecord,
  TrafficAgeGroupStat,
  TrafficTimeBandKey,
  TrafficTimeBandStat,
  TrafficVehicleStat,
  TrafficVehicleType,
  TraumaRoadAccidentSummary,
} from '../types/er';

export const TRAFFIC_VEHICLE_ORDER: {
  type: TrafficVehicleType;
  shortLabel: string;
  hex: string;
  swatchClass: string;
}[] = [
  { type: 'จักรยานยนต์', shortLabel: 'จยย.', hex: '#B91C1C', swatchClass: 'bg-red-700' },
  { type: 'รถยนต์ส่วนบุคคล', shortLabel: 'รถยนต์', hex: '#1D4ED8', swatchClass: 'bg-blue-700' },
  { type: 'รถกระบะ/บรรทุก', shortLabel: 'กระบะ/บรรทุก', hex: '#0F294A', swatchClass: 'bg-[#0F294A]' },
  { type: 'จักรยาน', shortLabel: 'จักรยาน', hex: '#0F766E', swatchClass: 'bg-teal-700' },
  { type: 'คนเดินเท้า', shortLabel: 'คนเดินเท้า', hex: '#D97706', swatchClass: 'bg-amber-600' },
  { type: 'รถโดยสาร/อื่นๆ', shortLabel: 'โดยสาร/อื่นๆ', hex: '#64748B', swatchClass: 'bg-slate-500' },
];

export const HELMET_TARGET_PCT = 80;

function round1(num: number, denom: number): number {
  if (denom <= 0) return 0;
  return Number(((num / denom) * 100).toFixed(1));
}

function getTimeBand(arrivalMin: number): TrafficTimeBandKey {
  const hour = Math.floor(arrivalMin / 60);
  if (hour >= 6 && hour < 16) return 'day';
  if (hour >= 16 && hour < 21) return 'evening';
  return 'night';
}

function isTrafficRecord(v: ErVisitRecord): boolean {
  if (typeof v.isRoadAccident === 'boolean') return v.isRoadAccident;
  // Fallback for imported CSV records without explicit road-accident flags
  return (
    v.diagnosis.includes('Motorcycle accident') ||
    v.diagnosis.includes('V29') ||
    v.diagnosis.toLowerCase().includes('traffic') ||
    v.diagnosis.includes('อุบัติเหตุ')
  );
}

export function computeTraumaRoadAccidentSummary(
  visits: ErVisitRecord[],
): TraumaRoadAccidentSummary {
  const totalAllVisits = visits.length;
  const trafficVisits = visits.filter(isTrafficRecord);
  const totalTrafficCases = trafficVisits.length;

  const vehicleMap = new Map<
    TrafficVehicleType,
    { count: number; triage12: number; headInjury: number; refer: number }
  >();
  for (const v of TRAFFIC_VEHICLE_ORDER) {
    vehicleMap.set(v.type, { count: 0, triage12: 0, headInjury: 0, refer: 0 });
  }

  const timeBandMap: Record<
    TrafficTimeBandKey,
    { count: number; noHelmet: number; alcohol: number }
  > = {
    day: { count: 0, noHelmet: 0, alcohol: 0 },
    evening: { count: 0, noHelmet: 0, alcohol: 0 },
    night: { count: 0, noHelmet: 0, alcohol: 0 },
  };

  const ageMap: Record<
    'เด็ก (0-14)' | 'วัยทำงาน (15-59)' | 'ผู้สูงอายุ (60+)',
    { count: number; motorcycle: number }
  > = {
    'เด็ก (0-14)': { count: 0, motorcycle: 0 },
    'วัยทำงาน (15-59)': { count: 0, motorcycle: 0 },
    'ผู้สูงอายุ (60+)': { count: 0, motorcycle: 0 },
  };

  const hourlyCounts = new Array<number>(24).fill(0);

  let motorcycleCases = 0;
  let helmetWornCount = 0;
  let noHelmetCount = 0;
  let helmetUnknownCount = 0;
  let helmetWornSevereCount = 0;
  let noHelmetSevereCount = 0;
  let alcoholSuspectedCount = 0;
  let triage12Count = 0;
  let headInjuryCount = 0;
  let admitCount = 0;
  let referCount = 0;
  let deathCount = 0;

  for (const v of trafficVisits) {
    const vehicle: TrafficVehicleType = v.vehicleType ?? 'จักรยานยนต์';
    const isSevere = v.triageLevel <= 2 || v.diagnosis.includes('Head injury');
    const isHeadInjury =
      v.diagnosis.includes('Head injury') ||
      (v.vehicleType === 'จักรยานยนต์' && v.helmetStatus === 'ไม่สวมหมวกกันน็อก' && v.triageLevel <= 2);

    const vehEntry = vehicleMap.get(vehicle);
    if (vehEntry) {
      vehEntry.count += 1;
      if (v.triageLevel <= 2) vehEntry.triage12 += 1;
      if (isHeadInjury) vehEntry.headInjury += 1;
      if (v.disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') vehEntry.refer += 1;
    }

    if (vehicle === 'จักรยานยนต์') {
      motorcycleCases += 1;
      const status = v.helmetStatus ?? 'ไม่ระบุ';
      if (status === 'สวมหมวกกันน็อก') {
        helmetWornCount += 1;
        if (isSevere) helmetWornSevereCount += 1;
      } else if (status === 'ไม่สวมหมวกกันน็อก') {
        noHelmetCount += 1;
        if (isSevere) noHelmetSevereCount += 1;
      } else {
        helmetUnknownCount += 1;
      }
    }

    if (v.alcoholRelated) alcoholSuspectedCount += 1;
    if (v.triageLevel <= 2) triage12Count += 1;
    if (isHeadInjury) headInjuryCount += 1;
    if (v.disposition === 'รับไว้ในโรงพยาบาล') admitCount += 1;
    if (v.disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') referCount += 1;
    if (v.disposition === 'เสียชีวิตที่ ER') deathCount += 1;

    const hour = Math.min(23, Math.max(0, Math.floor(v.arrivalMin / 60)));
    hourlyCounts[hour] += 1;

    const band = getTimeBand(v.arrivalMin);
    timeBandMap[band].count += 1;
    if (vehicle === 'จักรยานยนต์' && v.helmetStatus === 'ไม่สวมหมวกกันน็อก') {
      timeBandMap[band].noHelmet += 1;
    }
    if (v.alcoholRelated) timeBandMap[band].alcohol += 1;

    const ag = ageMap[v.ageGroup];
    if (ag) {
      ag.count += 1;
      if (vehicle === 'จักรยานยนต์') ag.motorcycle += 1;
    }
  }

  let peakHour = 17;
  let peakHourCount = -1;
  for (let h = 0; h < 24; h++) {
    if (hourlyCounts[h] > peakHourCount) {
      peakHourCount = hourlyCounts[h];
      peakHour = h;
    }
  }
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const peakHourLabel =
    totalTrafficCases > 0 ? `${pad2(peakHour)}:00–${pad2((peakHour + 1) % 24)}:00` : '-';

  const vehicleBreakdown: TrafficVehicleStat[] = TRAFFIC_VEHICLE_ORDER.map((meta) => {
    const entry = vehicleMap.get(meta.type);
    const count = entry?.count ?? 0;
    return {
      vehicleType: meta.type,
      shortLabel: meta.shortLabel,
      count,
      pct: round1(count, totalTrafficCases),
      triage12Count: entry?.triage12 ?? 0,
      headInjuryCount: entry?.headInjury ?? 0,
      referCount: entry?.refer ?? 0,
    };
  })
    .filter((v) => v.count > 0)
    .sort((a, b) => b.count - a.count);

  const timeBandMeta: { key: TrafficTimeBandKey; label: string; timeRange: string }[] = [
    { key: 'day', label: 'กลางวัน', timeRange: '06:00–15:59' },
    { key: 'evening', label: 'ช่วงเย็นเร่งด่วน', timeRange: '16:00–20:59' },
    { key: 'night', label: 'กลางคืน/ดึก', timeRange: '21:00–05:59' },
  ];

  const timeBandBreakdown: TrafficTimeBandStat[] = timeBandMeta.map((b) => {
    const data = timeBandMap[b.key];
    return {
      key: b.key,
      label: b.label,
      timeRange: b.timeRange,
      count: data.count,
      pct: round1(data.count, totalTrafficCases),
      noHelmetCount: data.noHelmet,
      noHelmetPct: round1(data.noHelmet, data.count),
      alcoholCount: data.alcohol,
      alcoholPct: round1(data.alcohol, data.count),
    };
  });

  const ageGroupOrder: ('เด็ก (0-14)' | 'วัยทำงาน (15-59)' | 'ผู้สูงอายุ (60+)')[] = [
    'เด็ก (0-14)',
    'วัยทำงาน (15-59)',
    'ผู้สูงอายุ (60+)',
  ];
  const ageGroupBreakdown: TrafficAgeGroupStat[] = ageGroupOrder.map((ageGroup) => ({
    ageGroup,
    count: ageMap[ageGroup].count,
    pct: round1(ageMap[ageGroup].count, totalTrafficCases),
    motorcycleCount: ageMap[ageGroup].motorcycle,
  }));

  const helmetKnownTotal = helmetWornCount + noHelmetCount;
  const helmetCompliancePct = round1(helmetWornCount, helmetKnownTotal);
  const helmetWornSeverePct = round1(helmetWornSevereCount, helmetWornCount);
  const noHelmetSeverePct = round1(noHelmetSevereCount, noHelmetCount);

  const safetyStatus =
    helmetKnownTotal === 0 || helmetCompliancePct >= HELMET_TARGET_PCT
      ? 'อยู่ในเกณฑ์ดี'
      : helmetCompliancePct >= 60
        ? 'เฝ้าระวังปานกลาง'
        : 'เสี่ยงสูง ต้องเร่งรณรงค์';

  return {
    totalTrafficCases,
    pctOfAllVisits: round1(totalTrafficCases, totalAllVisits),
    motorcycleCases,
    motorcyclePct: round1(motorcycleCases, totalTrafficCases),
    helmetWornCount,
    noHelmetCount,
    helmetUnknownCount,
    helmetKnownTotal,
    helmetCompliancePct,
    helmetWornSevereCount,
    helmetWornSeverePct,
    noHelmetSevereCount,
    noHelmetSeverePct,
    alcoholSuspectedCount,
    alcoholPct: round1(alcoholSuspectedCount, totalTrafficCases),
    triage12Count,
    triage12Pct: round1(triage12Count, totalTrafficCases),
    headInjuryCount,
    admitCount,
    referCount,
    deathCount,
    peakHour,
    peakHourLabel,
    peakHourCount: Math.max(0, peakHourCount),
    hourlyCounts,
    vehicleBreakdown,
    timeBandBreakdown,
    ageGroupBreakdown,
    safetyStatus,
  };
}
