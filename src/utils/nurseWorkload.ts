import { ER_NURSES, SHIFT_META } from '../data/rosterGenerator';
import {
  DailyDutyRoster,
  ErVisitRecord,
  IndividualNurseWorkloadItem,
  NurseShiftWorkloadItem,
  ShiftKey,
  TriageLevel,
} from '../types/er';

const SHIFT_ORDER: ShiftKey[] = ['morning', 'afternoon', 'night'];

const DEFAULT_RN_PER_SHIFT: Record<ShiftKey, number> = {
  morning: 3,
  afternoon: 3,
  night: 2,
};

// Community hospital ER benchmark target (patients per RN per 8-hour shift)
const TARGET_PATIENTS_PER_NURSE: Record<ShiftKey, number> = {
  morning: 12,
  afternoon: 12,
  night: 10,
};

export function getShiftKeyFromArrivalMin(arrivalMin: number): ShiftKey {
  const normalized = ((arrivalMin % 1440) + 1440) % 1440;
  if (normalized < 480) return 'night'; // 00:00–07:59
  if (normalized < 960) return 'morning'; // 08:00–15:59
  return 'afternoon'; // 16:00–23:59
}

export function computeNurseShiftWorkload(
  visits: ErVisitRecord[],
  daysInMonth: number,
  selectedDay: number | null,
  rosters?: DailyDutyRoster[],
): NurseShiftWorkloadItem[] {
  const activeDayCount = selectedDay === null ? Math.max(1, daysInMonth) : 1;
  const totalVisits = visits.length;

  const counts: Record<ShiftKey, number> = {
    morning: 0,
    afternoon: 0,
    night: 0,
  };

  const triageByShift: Record<ShiftKey, Record<TriageLevel, number>> = {
    morning: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    afternoon: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    night: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };

  for (const v of visits) {
    const sk = getShiftKeyFromArrivalMin(v.arrivalMin);
    counts[sk] += 1;
    triageByShift[sk][v.triageLevel] += 1;
  }

  const relevantRosters = rosters
    ? selectedDay === null
      ? rosters
      : rosters.filter((r) => r.day === selectedDay)
    : [];

  return SHIFT_ORDER.map((shiftKey) => {
    const totalPatients = counts[shiftKey];
    const tc = triageByShift[shiftKey];
    const highAcuityCount = tc[1] + tc[2];
    const pct =
      totalVisits > 0 ? Number(((totalPatients / totalVisits) * 100).toFixed(1)) : 0;
    const highAcuityPct =
      totalPatients > 0
        ? Number(((highAcuityCount / totalPatients) * 100).toFixed(1))
        : 0;
    const avgPatientsPerDay = Number((totalPatients / activeDayCount).toFixed(1));

    let avgNursesOnDuty = DEFAULT_RN_PER_SHIFT[shiftKey];
    if (relevantRosters.length > 0) {
      const sumRns = relevantRosters.reduce(
        (sum, r) => sum + Math.max(0, r.shifts[shiftKey]?.nurses.length ?? 0),
        0,
      );
      avgNursesOnDuty = Number((sumRns / relevantRosters.length).toFixed(1));
    }

    const effectiveRns = Math.max(0.5, avgNursesOnDuty);
    const patientsPerNursePerShift = Number(
      (avgPatientsPerDay / effectiveRns).toFixed(1),
    );
    const targetMaxRatio = TARGET_PATIENTS_PER_NURSE[shiftKey];
    const recommendedNurses = Math.max(
      2,
      Math.ceil(avgPatientsPerDay / targetMaxRatio),
    );

    let staffingStatus: NurseShiftWorkloadItem['staffingStatus'] = 'เหมาะสม';
    if (
      patientsPerNursePerShift > targetMaxRatio * 1.15 ||
      (avgNursesOnDuty < recommendedNurses && highAcuityCount > 0 && patientsPerNursePerShift > targetMaxRatio)
    ) {
      staffingStatus = 'ควรเสริมกำลัง';
    } else if (patientsPerNursePerShift > targetMaxRatio * 0.9) {
      staffingStatus = 'ภาระงานสูง';
    }

    return {
      shiftKey,
      label: SHIFT_META[shiftKey].label,
      timeRange: SHIFT_META[shiftKey].timeRange,
      totalPatients,
      pct,
      triageCounts: tc,
      highAcuityCount,
      highAcuityPct,
      avgPatientsPerDay,
      avgNursesOnDuty,
      patientsPerNursePerShift,
      recommendedNurses,
      targetMaxRatio,
      staffingStatus,
    };
  });
}

export function computeIndividualNurseWorkload(
  visits: ErVisitRecord[],
  rosters: DailyDutyRoster[],
  selectedDay: number | null,
): IndividualNurseWorkloadItem[] {
  const relevantRosters =
    selectedDay === null ? rosters : rosters.filter((r) => r.day === selectedDay);

  const nurseMap = new Map<
    string,
    {
      name: string;
      position: string;
      morningShifts: number;
      afternoonShifts: number;
      nightShifts: number;
      morningPatients: number;
      afternoonPatients: number;
      nightPatients: number;
      triageCounts: Record<TriageLevel, number>;
    }
  >();

  const ensureNurse = (name: string) => {
    let entry = nurseMap.get(name);
    if (!entry) {
      const profile = ER_NURSES.find((n) => n.name === name);
      entry = {
        name,
        position: profile?.position ?? 'พยาบาลวิชาชีพ (ER)',
        morningShifts: 0,
        afternoonShifts: 0,
        nightShifts: 0,
        morningPatients: 0,
        afternoonPatients: 0,
        nightPatients: 0,
        triageCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      };
      nurseMap.set(name, entry);
    }
    return entry;
  };

  for (const profile of ER_NURSES) {
    ensureNurse(profile.name);
  }

  // Index nurses per (day, shiftKey)
  const rosterIndex = new Map<string, string[]>();
  for (const dayRow of relevantRosters) {
    for (const sk of SHIFT_ORDER) {
      const assigned = dayRow.shifts[sk]?.nurses ?? [];
      rosterIndex.set(`${dayRow.day}:${sk}`, assigned);
      for (const nName of assigned) {
        const entry = ensureNurse(nName);
        if (sk === 'morning') entry.morningShifts += 1;
        else if (sk === 'afternoon') entry.afternoonShifts += 1;
        else entry.nightShifts += 1;
      }
    }
  }

  const filteredVisits =
    selectedDay === null ? visits : visits.filter((v) => v.day === selectedDay);

  let allocatedTotal = 0;
  for (const v of filteredVisits) {
    const sk = getShiftKeyFromArrivalMin(v.arrivalMin);
    const assigned = rosterIndex.get(`${v.day}:${sk}`) ?? [];
    if (assigned.length === 0) continue;
    const share = 1 / assigned.length;
    allocatedTotal += 1;
    for (const nName of assigned) {
      const entry = ensureNurse(nName);
      if (sk === 'morning') entry.morningPatients += share;
      else if (sk === 'afternoon') entry.afternoonPatients += share;
      else entry.nightPatients += share;
      entry.triageCounts[v.triageLevel] += share;
    }
  }

  return Array.from(nurseMap.values())
    .map((entry) => {
      const shiftCount =
        entry.morningShifts + entry.afternoonShifts + entry.nightShifts;
      const rawTotal =
        entry.morningPatients + entry.afternoonPatients + entry.nightPatients;
      const estimatedPatientsTotal = Math.round(rawTotal);
      const patientSharePct =
        allocatedTotal > 0
          ? Number(((rawTotal / allocatedTotal) * 100).toFixed(1))
          : 0;
      const avgPatientsPerShift =
        shiftCount > 0 ? Number((rawTotal / shiftCount).toFixed(1)) : 0;

      return {
        name: entry.name,
        position: entry.position,
        shiftCount,
        morningShifts: entry.morningShifts,
        afternoonShifts: entry.afternoonShifts,
        nightShifts: entry.nightShifts,
        estimatedPatientsTotal,
        patientSharePct,
        morningPatients: Math.round(entry.morningPatients),
        afternoonPatients: Math.round(entry.afternoonPatients),
        nightPatients: Math.round(entry.nightPatients),
        triageCounts: {
          1: Math.round(entry.triageCounts[1]),
          2: Math.round(entry.triageCounts[2]),
          3: Math.round(entry.triageCounts[3]),
          4: Math.round(entry.triageCounts[4]),
          5: Math.round(entry.triageCounts[5]),
        },
        avgPatientsPerShift,
      };
    })
    .sort((a, b) => b.estimatedPatientsTotal - a.estimatedPatientsTotal);
}

// Clinical Acuity Weight per Triage level (estimates relative nursing minutes/effort)
const TRIAGE_WORKLOAD_WEIGHT: Record<TriageLevel, number> = {
  1: 4.0,
  2: 2.8,
  3: 1.8,
  4: 1.2,
  5: 0.9,
};

export interface HourlyShiftWorkloadPoint {
  hour: number; // 0..23
  label: string;
  shiftKey: ShiftKey;
  totalVisits: number;
  avgPatientsPerDay: number;
  highAcuityAvg: number; // T1-T2 avg per day
  weightedIndexPerDay: number; // Acuity-weighted workload units/day
  avgNursesOnDuty: number;
  patientsPerNursePerHour: number;
  weightedPerNursePerHour: number;
}

export interface ShiftWorkloadPeakSummary {
  shiftKey: ShiftKey;
  label: string;
  timeRange: string;
  totalPatients: number;
  pct: number;
  weightedScoreTotal: number;
  weightedSharePct: number;
  avgNursesOnDuty: number;
  patientsPerNursePerShift: number;
  weightedPerNursePerShift: number;
  peakHour: number;
  peakHourLabel: string;
  peakHourAvgPatients: number;
  peakHourPerNurse: number;
  peakHourWeightedPerNurse: number;
  peakWeightedHour: number;
  peakWeightedHourLabel: string;
  peakWeightedHourPerNurse: number;
  avgWeightedPerNursePerHour: number;
  avgPatientsPerNursePerHour: number;
}

export interface ShiftWorkloadDistributionResult {
  hourlyPoints: HourlyShiftWorkloadPoint[];
  shiftSummaries: ShiftWorkloadPeakSummary[];
  heaviestHour: HourlyShiftWorkloadPoint;
  heaviestWeightedHour: HourlyShiftWorkloadPoint;
  heaviestPerNurseHour: HourlyShiftWorkloadPoint;
  avgHourlyPatients: number;
  avgHourlyPerNurse: number;
  avgHourlyWeightedPerNurse: number;
}

export function computeShiftWorkloadDistribution(
  visits: ErVisitRecord[],
  daysInMonth: number,
  selectedDay: number | null,
  shiftItems: NurseShiftWorkloadItem[],
): ShiftWorkloadDistributionResult {
  const activeDayCount = selectedDay === null ? Math.max(1, daysInMonth) : 1;
  const filteredVisits =
    selectedDay === null ? visits : visits.filter((v) => v.day === selectedDay);

  const rnByShift: Record<ShiftKey, number> = {
    morning: DEFAULT_RN_PER_SHIFT.morning,
    afternoon: DEFAULT_RN_PER_SHIFT.afternoon,
    night: DEFAULT_RN_PER_SHIFT.night,
  };
  for (const s of shiftItems) {
    rnByShift[s.shiftKey] = Math.max(0.5, s.avgNursesOnDuty || DEFAULT_RN_PER_SHIFT[s.shiftKey]);
  }

  const hourlyRaw = Array.from({ length: 24 }, () => ({
    count: 0,
    highAcuity: 0,
    weighted: 0,
  }));

  const shiftWeighted: Record<ShiftKey, number> = {
    morning: 0,
    afternoon: 0,
    night: 0,
  };
  const shiftCounts: Record<ShiftKey, number> = {
    morning: 0,
    afternoon: 0,
    night: 0,
  };

  for (const v of filteredVisits) {
    const h = Math.min(23, Math.max(0, Math.floor(v.arrivalMin / 60)));
    const sk = getShiftKeyFromArrivalMin(v.arrivalMin);
    const w = TRIAGE_WORKLOAD_WEIGHT[v.triageLevel];
    hourlyRaw[h].count += 1;
    hourlyRaw[h].weighted += w;
    if (v.triageLevel <= 2) hourlyRaw[h].highAcuity += 1;
    shiftCounts[sk] += 1;
    shiftWeighted[sk] += w;
  }

  const totalVisitsAll = shiftCounts.morning + shiftCounts.afternoon + shiftCounts.night;
  const totalWeightedAll = shiftWeighted.morning + shiftWeighted.afternoon + shiftWeighted.night;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const hourlyPoints: HourlyShiftWorkloadPoint[] = hourlyRaw.map((raw, hour) => {
    const shiftKey = getShiftKeyFromArrivalMin(hour * 60);
    const avgPatientsPerDay = Number((raw.count / activeDayCount).toFixed(2));
    const highAcuityAvg = Number((raw.highAcuity / activeDayCount).toFixed(2));
    const weightedIndexPerDay = Number((raw.weighted / activeDayCount).toFixed(2));
    const avgNursesOnDuty = rnByShift[shiftKey];
    return {
      hour,
      label: `${pad2(hour)}:00`,
      shiftKey,
      totalVisits: raw.count,
      avgPatientsPerDay,
      highAcuityAvg,
      weightedIndexPerDay,
      avgNursesOnDuty,
      patientsPerNursePerHour: Number((avgPatientsPerDay / avgNursesOnDuty).toFixed(2)),
      weightedPerNursePerHour: Number((weightedIndexPerDay / avgNursesOnDuty).toFixed(2)),
    };
  });

  const shiftSummaries: ShiftWorkloadPeakSummary[] = SHIFT_ORDER.map((shiftKey) => {
    const pts = hourlyPoints.filter((p) => p.shiftKey === shiftKey);
    const peakPt = pts.reduce(
      (best, cur) => (cur.avgPatientsPerDay > best.avgPatientsPerDay ? cur : best),
      pts[0],
    );
    const peakWeightedPt = pts.reduce(
      (best, cur) =>
        cur.weightedPerNursePerHour > best.weightedPerNursePerHour ? cur : best,
      pts[0],
    );
    const avgWeightedPerNursePerHour = Number(
      (pts.reduce((s, p) => s + p.weightedPerNursePerHour, 0) / Math.max(1, pts.length)).toFixed(2),
    );
    const avgPatientsPerNursePerHour = Number(
      (pts.reduce((s, p) => s + p.patientsPerNursePerHour, 0) / Math.max(1, pts.length)).toFixed(2),
    );
    const rn = rnByShift[shiftKey];
    const totalPatients = shiftCounts[shiftKey];
    const weightedTotal = Math.round(shiftWeighted[shiftKey]);
    return {
      shiftKey,
      label: SHIFT_META[shiftKey].label,
      timeRange: SHIFT_META[shiftKey].timeRange,
      totalPatients,
      pct: totalVisitsAll > 0 ? Number(((totalPatients / totalVisitsAll) * 100).toFixed(1)) : 0,
      weightedScoreTotal: weightedTotal,
      weightedSharePct:
        totalWeightedAll > 0
          ? Number(((shiftWeighted[shiftKey] / totalWeightedAll) * 100).toFixed(1))
          : 0,
      avgNursesOnDuty: rn,
      patientsPerNursePerShift: Number(((totalPatients / activeDayCount) / rn).toFixed(1)),
      weightedPerNursePerShift: Number(((shiftWeighted[shiftKey] / activeDayCount) / rn).toFixed(1)),
      peakHour: peakPt?.hour ?? 9,
      peakHourLabel: peakPt
        ? `${pad2(peakPt.hour)}:00–${pad2((peakPt.hour + 1) % 24)}:00`
        : '-',
      peakHourAvgPatients: peakPt?.avgPatientsPerDay ?? 0,
      peakHourPerNurse: peakPt?.patientsPerNursePerHour ?? 0,
      peakHourWeightedPerNurse: peakPt?.weightedPerNursePerHour ?? 0,
      peakWeightedHour: peakWeightedPt?.hour ?? 9,
      peakWeightedHourLabel: peakWeightedPt
        ? `${pad2(peakWeightedPt.hour)}:00–${pad2((peakWeightedPt.hour + 1) % 24)}:00`
        : '-',
      peakWeightedHourPerNurse: peakWeightedPt?.weightedPerNursePerHour ?? 0,
      avgWeightedPerNursePerHour,
      avgPatientsPerNursePerHour,
    };
  });

  const heaviestHour = hourlyPoints.reduce(
    (best, cur) => (cur.avgPatientsPerDay > best.avgPatientsPerDay ? cur : best),
    hourlyPoints[0],
  );
  const heaviestWeightedHour = hourlyPoints.reduce(
    (best, cur) =>
      cur.weightedPerNursePerHour > best.weightedPerNursePerHour ? cur : best,
    hourlyPoints[0],
  );
  const heaviestPerNurseHour = hourlyPoints.reduce(
    (best, cur) =>
      cur.patientsPerNursePerHour > best.patientsPerNursePerHour ? cur : best,
    hourlyPoints[0],
  );

  const avgHourlyPatients = Number(
    (hourlyPoints.reduce((s, p) => s + p.avgPatientsPerDay, 0) / 24).toFixed(2),
  );
  const avgHourlyPerNurse = Number(
    (hourlyPoints.reduce((s, p) => s + p.patientsPerNursePerHour, 0) / 24).toFixed(2),
  );
  const avgHourlyWeightedPerNurse = Number(
    (hourlyPoints.reduce((s, p) => s + p.weightedPerNursePerHour, 0) / 24).toFixed(2),
  );

  return {
    hourlyPoints,
    shiftSummaries,
    heaviestHour,
    heaviestWeightedHour,
    heaviestPerNurseHour,
    avgHourlyPatients,
    avgHourlyPerNurse,
    avgHourlyWeightedPerNurse,
  };
}
