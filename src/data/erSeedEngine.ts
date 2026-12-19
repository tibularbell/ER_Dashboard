import {
  DispositionType,
  ErActivePatient,
  ErTargetConfig,
  ErVisitRecord,
  ErZone,
  HelmetUsageStatus,
  InsuranceRightType,
  ReferDestinationHospital,
  TrafficVehicleType,
  TriageLevel,
} from '../types/er';

export const DEFAULT_ER_TARGETS: ErTargetConfig = {
  hospitalId: 'donphut',
  hospitalName: 'โรงพยาบาลดอนพุด จ.สระบุรี',
  triage1MaxWaitMin: 0,
  triage2MaxWaitMin: 10,
  triage3MaxWaitMin: 30,
  triage4MaxWaitMin: 60,
  triage5MaxWaitMin: 120,
  losOver4hMaxPct: 15,
  losOver6hMaxPct: 3,
  underTriageMaxPct: 5,
  overTriageMaxPct: 30,
  revisit48hMaxPct: 2,
  revisit72hMaxPct: 3,
  erBedCapacity: 12,
};

export interface MonthDescriptor {
  monthKey: string;
  thaiLabel: string;
  thaiShort: string;
  daysInMonth: number;
  baseDailyVolume: number;
}

export const AVAILABLE_MONTHS: MonthDescriptor[] = [
  { monthKey: '2026-12', thaiLabel: 'ธันวาคม 2569', thaiShort: 'ธ.ค. 2569', daysInMonth: 31, baseDailyVolume: 112 },
  { monthKey: '2026-11', thaiLabel: 'พฤศจิกายน 2569', thaiShort: 'พ.ย. 2569', daysInMonth: 30, baseDailyVolume: 108 },
  { monthKey: '2026-10', thaiLabel: 'ตุลาคม 2569', thaiShort: 'ต.ค. 2569', daysInMonth: 31, baseDailyVolume: 115 },
  { monthKey: '2026-09', thaiLabel: 'กันยายน 2569', thaiShort: 'ก.ย. 2569', daysInMonth: 30, baseDailyVolume: 118 },
  { monthKey: '2026-08', thaiLabel: 'สิงหาคม 2569', thaiShort: 'ส.ค. 2569', daysInMonth: 31, baseDailyVolume: 109 },
  { monthKey: '2026-07', thaiLabel: 'กรกฎาคม 2569', thaiShort: 'ก.ค. 2569', daysInMonth: 31, baseDailyVolume: 104 },
  { monthKey: '2026-06', thaiLabel: 'มิถุนายน 2569', thaiShort: 'มิ.ย. 2569', daysInMonth: 30, baseDailyVolume: 101 },
  { monthKey: '2026-05', thaiLabel: 'พฤษภาคม 2569', thaiShort: 'พ.ค. 2569', daysInMonth: 31, baseDailyVolume: 98 },
  { monthKey: '2026-04', thaiLabel: 'เมษายน 2569', thaiShort: 'เม.ย. 2569', daysInMonth: 30, baseDailyVolume: 124 },
  { monthKey: '2026-03', thaiLabel: 'มีนาคม 2569', thaiShort: 'มี.ค. 2569', daysInMonth: 31, baseDailyVolume: 96 },
  { monthKey: '2026-02', thaiLabel: 'กุมภาพันธ์ 2569', thaiShort: 'ก.พ. 2569', daysInMonth: 28, baseDailyVolume: 94 },
  { monthKey: '2026-01', thaiLabel: 'มกราคม 2569', thaiShort: 'ม.ค. 2569', daysInMonth: 31, baseDailyVolume: 105 },
];

const CLINIC_WEIGHTS: { name: string; weight: number }[] = [
  { name: 'อายุรกรรม', weight: 52.5 },
  { name: 'ศัลยกรรม', weight: 23.0 },
  { name: 'ออร์โธปิดิกส์', weight: 11.8 },
  { name: 'กุมารเวชกรรม', weight: 4.5 },
  { name: 'สูติ-นรีเวช', weight: 2.3 },
  { name: 'จักษุ', weight: 1.7 },
  { name: 'หู คอ จมูก', weight: 1.5 },
  { name: 'จิตเวช', weight: 1.4 },
  { name: 'ไม่ระบุ', weight: 1.3 },
];

const DIAGNOSIS_WEIGHTS: { name: string; weight: number; clinic: string }[] = [
  { name: 'FEVER (R50.9)', weight: 8.2, clinic: 'อายุรกรรม' },
  { name: 'Abdominal pain (R10.4)', weight: 6.7, clinic: 'อายุรกรรม' },
  { name: 'URTI / Acute nasopharyngitis', weight: 6.5, clinic: 'อายุรกรรม' },
  { name: 'Motorcycle accident (V29)', weight: 5.9, clinic: 'ศัลยกรรม' },
  { name: 'Acute gastroenteritis (A09)', weight: 5.5, clinic: 'อายุรกรรม' },
  { name: 'Wound laceration (T14.1)', weight: 5.3, clinic: 'ศัลยกรรม' },
  { name: 'Chest pain / ACS rule out (R07.4)', weight: 4.9, clinic: 'อายุรกรรม' },
  { name: 'Head injury (S09.9)', weight: 4.2, clinic: 'ศัลยกรรม' },
  { name: 'Headache / Hypertension (R51)', weight: 4.0, clinic: 'อายุรกรรม' },
  { name: 'Sprain / Strain (T14.3)', weight: 3.9, clinic: 'ออร์โธปิดิกส์' },
  { name: 'COPD / Asthma exacerbation', weight: 3.1, clinic: 'อายุรกรรม' },
  { name: 'Dengue suspicion / Viral syndrome', weight: 2.5, clinic: 'อายุรกรรม' },
];

const HOURLY_WEIGHTS = [
  1.8, 1.3, 1.1, 1.0, 1.1, 1.5, 2.2, 3.6,
  5.1, 6.8, 6.5, 6.0, 5.8, 5.4, 5.0, 5.2,
  5.6, 5.9, 5.8, 5.4, 4.9, 4.3, 3.5, 2.7,
];

function createSeededRng(seedStr: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function next() {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T extends { weight: number }>(items: T[], rand: () => number): T {
  const total = items.reduce((s, item) => s + item.weight, 0);
  let target = rand() * total;
  for (const item of items) {
    target -= item.weight;
    if (target <= 0) return item;
  }
  return items[items.length - 1];
}

function pickHour(rand: () => number): number {
  const total = HOURLY_WEIGHTS.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let h = 0; h < 24; h++) {
    r -= HOURLY_WEIGHTS[h];
    if (r <= 0) return h;
  }
  return 10;
}

const monthCache = new Map<string, ErVisitRecord[]>();

export function getMonthVisits(monthKey: string): ErVisitRecord[] {
  const cached = monthCache.get(monthKey);
  if (cached) return cached;

  const desc =
    AVAILABLE_MONTHS.find((m) => m.monthKey === monthKey) ?? AVAILABLE_MONTHS[0];
  const rand = createSeededRng(`donphut-er-${monthKey}`);
  const [yearNum, monNum] = monthKey.split('-').map(Number);

  const records: ErVisitRecord[] = [];
  let seq = 1;

  for (let day = 1; day <= desc.daysInMonth; day++) {
    const dateObj = new Date(yearNum, monNum - 1, day);
    // JS getDay: 0=Sun..6=Sat -> convert to 0=Mon..6=Sun
    const dayOfWeek = (dateObj.getDay() + 6) % 7;
    const weekendFactor = dayOfWeek === 0 ? 1.07 : dayOfWeek >= 5 ? 1.04 : 0.98;
    const wave = Math.sin((day / desc.daysInMonth) * Math.PI * 2) * 0.08;
    const dailyTotal = Math.max(
      68,
      Math.round(desc.baseDailyVolume * weekendFactor * (1 + wave + (rand() - 0.5) * 0.22)),
    );

    for (let i = 0; i < dailyTotal; i++) {
      const hour = pickHour(rand);
      const minute = Math.floor(rand() * 60);
      const arrivalMin = hour * 60 + minute;

      // Triage distribution tailored to community ER (Don Phut)
      const tr = rand();
      let triageLevel: TriageLevel;
      if (tr < 0.018) triageLevel = 1; // ~1.8% Resuscitation
      else if (tr < 0.145) triageLevel = 2; // ~12.7% Emergency
      else if (tr < 0.51) triageLevel = 3; // ~36.5% Urgency
      else if (tr < 0.85) triageLevel = 4; // ~34.0% Semi-urgency
      else triageLevel = 5; // ~15.0% Non-urgency

      // Peak hour congestion factor (09:00-13:00 & 17:00-20:00)
      const isPeak = (hour >= 9 && hour <= 13) || (hour >= 17 && hour <= 20);
      const congestion = isPeak ? 1.32 : 0.92;

      const triageWaitMin = Math.max(1, Math.round((triageLevel === 1 ? 0.5 : 2 + rand() * 5) * (isPeak ? 1.15 : 1)));

      let doctorWaitMin = 0;
      if (triageLevel === 1) {
        doctorWaitMin = rand() < 0.92 ? 0 : Math.round(1 + rand() * 2);
      } else if (triageLevel === 2) {
        doctorWaitMin = Math.round((4 + rand() * 9.5) * congestion);
      } else if (triageLevel === 3) {
        doctorWaitMin = Math.round((10 + rand() * 24) * congestion);
      } else if (triageLevel === 4) {
        doctorWaitMin = Math.round((16 + rand() * 34) * congestion);
      } else {
        doctorWaitMin = Math.round((18 + rand() * 42) * congestion);
      }

      // LOS distribution
      let losMin = 45;
      const lr = rand();
      if (triageLevel === 1) {
        losMin = Math.round(65 + rand() * 140);
      } else if (triageLevel === 2) {
        losMin = lr < 0.25 ? Math.round(240 + rand() * 150) : Math.round(90 + rand() * 145);
      } else if (lr < 0.045) {
        losMin = Math.round(365 + rand() * 160); // > 6h
      } else if (lr < 0.19) {
        losMin = Math.round(242 + rand() * 115); // 4-6h
      } else if (lr < 0.58) {
        losMin = Math.round(122 + rand() * 115); // 2-4h
      } else if (lr < 0.85) {
        losMin = Math.round(62 + rand() * 56); // 1-2h
      } else {
        losMin = Math.round(25 + rand() * 34); // < 1h
      }

      // Reassessed triage accuracy (Under-triage ~2.8%, Over-triage ~22%)
      let reassessedTriage: TriageLevel = triageLevel;
      const acc = rand();
      if (triageLevel > 1 && acc < 0.028) {
        reassessedTriage = (triageLevel - 1) as TriageLevel; // Under-triage
      } else if (triageLevel < 5 && acc >= 0.028 && acc < 0.24) {
        reassessedTriage = (triageLevel + 1) as TriageLevel; // Over-triage
      }

      const dxPick =
        rand() < 0.72
          ? pickWeighted(DIAGNOSIS_WEIGHTS, rand)
          : {
              name: DIAGNOSIS_WEIGHTS[Math.floor(rand() * DIAGNOSIS_WEIGHTS.length)].name,
              clinic: pickWeighted(CLINIC_WEIGHTS, rand).name,
            };
      const clinic = dxPick.clinic;

      // Disposition
      let disposition: DispositionType = 'จำหน่ายกลับบ้าน';
      const dr = rand();
      if (triageLevel === 1) {
        if (dr < 0.08) disposition = 'เสียชีวิตที่ ER';
        else if (dr < 0.56) disposition = 'ส่งต่อ รพ.สระบุรี/ศูนย์';
        else disposition = 'รับไว้ในโรงพยาบาล';
      } else if (triageLevel === 2) {
        if (dr < 0.012) disposition = 'เสียชีวิตที่ ER';
        else if (dr < 0.26) disposition = 'ส่งต่อ รพ.สระบุรี/ศูนย์';
        else if (dr < 0.62) disposition = 'รับไว้ในโรงพยาบาล';
        else disposition = 'จำหน่ายกลับบ้าน';
      } else if (triageLevel === 3) {
        if (dr < 0.22) disposition = 'รับไว้ในโรงพยาบาล';
        else if (dr < 0.27) disposition = 'ส่งต่อ รพ.สระบุรี/ศูนย์';
        else if (dr < 0.295) disposition = 'ปฏิเสธการรักษา/หนีกลับ';
        else disposition = 'จำหน่ายกลับบ้าน';
      } else {
        if (dr < 0.03) disposition = 'รับไว้ในโรงพยาบาล';
        else if (dr < 0.05) disposition = 'ปฏิเสธการรักษา/หนีกลับ';
        else disposition = 'จำหน่ายกลับบ้าน';
      }

      const revisit48h = disposition === 'จำหน่ายกลับบ้าน' && rand() < 0.017;
      const revisit72h = revisit48h || (disposition === 'จำหน่ายกลับบ้าน' && rand() < 0.008);

      let zone: ErZone = 'Waiting';
      if (triageLevel === 1) zone = 'Resuscitation';
      else if (triageLevel === 2) zone = 'Acute Care';
      else if (triageLevel === 3) zone = losMin > 180 ? 'Observation' : 'Acute Care';
      else if (triageLevel >= 4) zone = rand() < 0.68 ? 'Fast Track' : 'Waiting';

      const ageR = rand();
      const ageGroup =
        ageR < 0.14
          ? 'เด็ก (0-14)'
          : ageR < 0.66
            ? 'วัยทำงาน (15-59)'
            : 'ผู้สูงอายุ (60+)';

      // Realistic Thai healthcare coverage distribution for Don Phut community hospital
      const isTrafficInjury =
        dxPick.name.includes('Motorcycle accident') || dxPick.name.includes('Head injury');
      const ir = rand();
      let insuranceRight: InsuranceRightType = 'สิทธิบัตรทอง (UC)';
      if (isTrafficInjury && ir < 0.34) {
        insuranceRight = 'พรบ. / กองทุนทดแทน';
      } else if (ageGroup === 'วัยทำงาน (15-59)') {
        if (ir < 0.56) insuranceRight = 'สิทธิบัตรทอง (UC)';
        else if (ir < 0.78) insuranceRight = 'ประกันสังคม (SSS)';
        else if (ir < 0.89) insuranceRight = 'ข้าราชการ / อปท.';
        else if (ir < 0.94) insuranceRight = 'พรบ. / กองทุนทดแทน';
        else insuranceRight = 'ชำระเงินเอง / อื่นๆ';
      } else if (ageGroup === 'ผู้สูงอายุ (60+)') {
        if (ir < 0.78) insuranceRight = 'สิทธิบัตรทอง (UC)';
        else if (ir < 0.95) insuranceRight = 'ข้าราชการ / อปท.';
        else if (ir < 0.98) insuranceRight = 'พรบ. / กองทุนทดแทน';
        else insuranceRight = 'ชำระเงินเอง / อื่นๆ';
      } else {
        // เด็ก (0-14)
        if (ir < 0.84) insuranceRight = 'สิทธิบัตรทอง (UC)';
        else if (ir < 0.94) insuranceRight = 'ข้าราชการ / อปท.';
        else insuranceRight = 'ชำระเงินเอง / อื่นๆ';
      }

      // Realistic ER cost estimate (THB) scaled by triage, LOS, and disposition
      const baseCostByTriage: Record<TriageLevel, number> = {
        1: 3650,
        2: 1850,
        3: 940,
        4: 480,
        5: 320,
      };
      const dispMultiplier =
        disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์'
          ? 1.48
          : disposition === 'รับไว้ในโรงพยาบาล'
            ? 1.24
            : 1.0;
      const losSurcharge = losMin > 240 ? 320 : losMin > 120 ? 140 : 0;
      const estimatedCostThb = Math.round(
        (baseCostByTriage[triageLevel] * (0.82 + rand() * 0.42) + losSurcharge) *
          dispMultiplier,
      );

      let referDestination: ReferDestinationHospital | undefined;
      if (disposition === 'ส่งต่อ รพ.สระบุรี/ศูนย์') {
        const rr = rand();
        const isCriticalCardiacOrNeuro =
          dxPick.name.includes('Chest pain') || dxPick.name.includes('Head injury');
        const isOrthoOrTrauma =
          dxPick.clinic === 'ออร์โธปิดิกส์' || dxPick.name.includes('Motorcycle accident');

        if (isCriticalCardiacOrNeuro && triageLevel === 1) {
          if (rr < 0.62) referDestination = 'รพ.สระบุรี';
          else if (rr < 0.84) referDestination = 'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง';
          else if (rr < 0.94) referDestination = 'รพ.พระพุทธบาท';
          else referDestination = 'รพ.พระนครศรีอยุธยา';
        } else if (isOrthoOrTrauma) {
          if (rr < 0.45) referDestination = 'รพ.สระบุรี';
          else if (rr < 0.68) referDestination = 'รพ.พระพุทธบาท';
          else if (rr < 0.85) referDestination = 'รพ.พระนารายณ์มหาราช';
          else if (rr < 0.93) referDestination = 'รพ.พระนครศรีอยุธยา';
          else if (rr < 0.97) referDestination = 'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง';
          else referDestination = 'รพ.เอกชน / ขอกลับภูมิลำเนา';
        } else {
          if (rr < 0.50) referDestination = 'รพ.สระบุรี';
          else if (rr < 0.70) referDestination = 'รพ.พระพุทธบาท';
          else if (rr < 0.81) referDestination = 'รพ.พระนารายณ์มหาราช';
          else if (rr < 0.89) referDestination = 'รพ.พระนครศรีอยุธยา';
          else if (rr < 0.96) referDestination = 'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง';
          else referDestination = 'รพ.เอกชน / ขอกลับภูมิลำเนา';
        }
      }

      // Road Accident & Helmet Surveillance (tailored for Don Phut community ER)
      const isHolidayPeakMonth = monNum === 4 || monNum === 12; // Songkran & New Year
      const isEveningOrNight = hour >= 16 || hour <= 4;
      const isExplicitTraffic = dxPick.name.includes('Motorcycle accident');
      const isPossibleTrafficDx =
        dxPick.name.includes('Head injury') ||
        dxPick.name.includes('Wound laceration') ||
        dxPick.name.includes('Sprain / Strain');
      const trafficProb = isHolidayPeakMonth ? 0.34 : 0.24;
      const isRoadAccident =
        isExplicitTraffic ||
        (isPossibleTrafficDx && rand() < trafficProb * (isEveningOrNight ? 1.25 : 0.85));

      let vehicleType: TrafficVehicleType | undefined;
      let helmetStatus: HelmetUsageStatus | undefined;
      let alcoholRelated: boolean | undefined;

      if (isRoadAccident) {
        if (isExplicitTraffic) {
          vehicleType = 'จักรยานยนต์';
        } else {
          const vr = rand();
          if (vr < 0.56) vehicleType = 'จักรยานยนต์';
          else if (vr < 0.72) vehicleType = 'รถยนต์ส่วนบุคคล';
          else if (vr < 0.85) vehicleType = 'รถกระบะ/บรรทุก';
          else if (vr < 0.92) vehicleType = 'จักรยาน';
          else if (vr < 0.97) vehicleType = 'คนเดินเท้า';
          else vehicleType = 'รถโดยสาร/อื่นๆ';
        }

        const isWeekendNight = dayOfWeek >= 4 && (hour >= 18 || hour <= 3);
        const alcoholBase = isWeekendNight ? 0.34 : isEveningOrNight ? 0.21 : 0.05;
        alcoholRelated =
          ageGroup === 'เด็ก (0-14)'
            ? false
            : rand() < alcoholBase * (isHolidayPeakMonth ? 1.28 : 1.0);

        if (vehicleType === 'จักรยานยนต์') {
          const hr = rand();
          // Non-helmet cases correlate realistically with night, alcohol, and severe head injuries
          const severeNonHelmetBias =
            triageLevel <= 2 || dxPick.name.includes('Head injury') || alcoholRelated;
          const wornChance = severeNonHelmetBias ? 0.34 : isEveningOrNight ? 0.48 : 0.62;
          if (hr < wornChance) helmetStatus = 'สวมหมวกกันน็อก';
          else if (hr < 0.92) helmetStatus = 'ไม่สวมหมวกกันน็อก';
          else helmetStatus = 'ไม่ระบุ';
        }
      }

      records.push({
        id: `${monthKey}-${day}-${seq++}`,
        monthKey,
        day,
        dayOfWeek,
        arrivalMin,
        triageWaitMin,
        doctorWaitMin,
        losMin,
        triageLevel,
        reassessedTriage,
        clinic,
        diagnosis: dxPick.name,
        disposition,
        revisit48h,
        revisit72h,
        zone,
        ageGroup,
        insuranceRight,
        estimatedCostThb,
        referDestination,
        isRoadAccident,
        vehicleType,
        helmetStatus,
        alcoholRelated,
      });
    }
  }

  monthCache.set(monthKey, records);
  return records;
}

export function createInitialActivePatients(now = new Date()): ErActivePatient[] {
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

  return [
    {
      id: 'active_dp_01',
      hospitalId: 'donphut',
      queueCode: 'ER-6901',
      maskedLabel: 'คุณ ส.ว.',
      age: 68,
      sex: 'ชาย',
      triageLevel: 1,
      zone: 'Resuscitation',
      bedLabel: 'RESUS-1',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'แน่นหน้าอก เหงื่อแตก หอบเหนื่อยเฉียบพลัน',
      stage: 'กำลังตรวจรักษา',
      arrivalIso: minsAgo(22),
      doctorSeenIso: minsAgo(22),
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['HT', 'DM', 'CVD'],
    },
    {
      id: 'active_dp_02',
      hospitalId: 'donphut',
      queueCode: 'ER-6902',
      maskedLabel: 'คุณ พ.ช.',
      age: 54,
      sex: 'หญิง',
      triageLevel: 2,
      zone: 'Acute Care',
      bedLabel: 'AC-02',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'ใจสั่น ความดันโลหิตสูง 198/110 mmHg',
      stage: 'รอพบแพทย์',
      arrivalIso: minsAgo(14),
      doctorSeenIso: '',
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['HT'],
    },
    {
      id: 'active_dp_03',
      hospitalId: 'donphut',
      queueCode: 'ER-6903',
      maskedLabel: 'คุณ ธ.น.',
      age: 31,
      sex: 'ชาย',
      triageLevel: 2,
      zone: 'Acute Care',
      bedLabel: 'AC-03',
      clinic: 'ศัลยกรรม',
      chiefComplaint: 'อุบัติเหตุรถจักรยานยนต์ ปวดศีรษะ มีแผลฉีกขาด',
      stage: 'รอผลแล็บ/เอกซเรย์',
      arrivalIso: minsAgo(148),
      doctorSeenIso: minsAgo(141),
      source: 'hosxp',
      isArchived: false,
    },
    {
      id: 'active_dp_04',
      hospitalId: 'donphut',
      queueCode: 'ER-6904',
      maskedLabel: 'คุณ อ.ก.',
      age: 74,
      sex: 'หญิง',
      triageLevel: 3,
      zone: 'Observation',
      bedLabel: 'OBS-01',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'ไข้สูง หนาวสั่น สงสัยติดเชื้อทางเดินปัสสาวะ',
      stage: 'รอรับไว้/ส่งต่อ',
      arrivalIso: minsAgo(375),
      doctorSeenIso: minsAgo(352),
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['DM', 'CKD'],
    },
    {
      id: 'active_dp_05',
      hospitalId: 'donphut',
      queueCode: 'ER-6905',
      maskedLabel: 'คุณ น.ม.',
      age: 42,
      sex: 'หญิง',
      triageLevel: 3,
      zone: 'Observation',
      bedLabel: 'OBS-02',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'ปวดท้องด้านขวาบน คลื่นไส้อาเจียน',
      stage: 'รอผลแล็บ/เอกซเรย์',
      arrivalIso: minsAgo(255),
      doctorSeenIso: minsAgo(228),
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['HT'],
    },
    {
      id: 'active_dp_06',
      hospitalId: 'donphut',
      queueCode: 'ER-6906',
      maskedLabel: 'คุณ จ.ร.',
      age: 26,
      sex: 'ชาย',
      triageLevel: 3,
      zone: 'Acute Care',
      bedLabel: 'AC-04',
      clinic: 'ออร์โธปิดิกส์',
      chiefComplaint: 'ข้อเท้าซ้ายบวมผิดรูปหลังหกล้ม',
      stage: 'รอพบแพทย์',
      arrivalIso: minsAgo(36),
      doctorSeenIso: '',
      source: 'hosxp',
      isArchived: false,
    },
    {
      id: 'active_dp_07',
      hospitalId: 'donphut',
      queueCode: 'ER-6907',
      maskedLabel: 'ด.ช. ค.ป.',
      age: 7,
      sex: 'ชาย',
      triageLevel: 3,
      zone: 'Acute Care',
      bedLabel: 'AC-05',
      clinic: 'กุมารเวชกรรม',
      chiefComplaint: 'ไข้สูง 39.2 °C ไอหอบ มีเสียงหวีด',
      stage: 'กำลังตรวจรักษา',
      arrivalIso: minsAgo(48),
      doctorSeenIso: minsAgo(31),
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['COPD_Asthma'],
    },
    {
      id: 'active_dp_08',
      hospitalId: 'donphut',
      queueCode: 'ER-6908',
      maskedLabel: 'คุณ ว.ส.',
      age: 35,
      sex: 'หญิง',
      triageLevel: 4,
      zone: 'Fast Track',
      bedLabel: 'FT-01',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'ท้องเสียถ่ายเหลว 5 ครั้ง อ่อนเพลีย',
      stage: 'รอพบแพทย์',
      arrivalIso: minsAgo(42),
      doctorSeenIso: '',
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['DM'],
    },
    {
      id: 'active_dp_09',
      hospitalId: 'donphut',
      queueCode: 'ER-6909',
      maskedLabel: 'คุณ บ.ท.',
      age: 49,
      sex: 'ชาย',
      triageLevel: 4,
      zone: 'Fast Track',
      bedLabel: 'FT-02',
      clinic: 'ศัลยกรรม',
      chiefComplaint: 'แผลมีดบาดนิ้วชี้ขวา ห้ามเลือดเบื้องต้นแล้ว',
      stage: 'กำลังตรวจรักษา',
      arrivalIso: minsAgo(55),
      doctorSeenIso: minsAgo(24),
      source: 'hosxp',
      isArchived: false,
      chronicConditions: ['HT'],
    },
    {
      id: 'active_dp_10',
      hospitalId: 'donphut',
      queueCode: 'ER-6910',
      maskedLabel: 'คุณ ร.อ.',
      age: 29,
      sex: 'หญิง',
      triageLevel: 5,
      zone: 'Waiting',
      bedLabel: 'WAIT-03',
      clinic: 'อายุรกรรม',
      chiefComplaint: 'เจ็บคอ ไอแห้ง 2 วัน ไม่มีไข้',
      stage: 'รอคัดกรอง',
      arrivalIso: minsAgo(18),
      doctorSeenIso: '',
      source: 'hosxp',
      isArchived: false,
    },
  ];
}
