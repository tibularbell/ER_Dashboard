export type TriageLevel = 1 | 2 | 3 | 4 | 5;

export type ErZone =
  | 'Triage'
  | 'Resuscitation'
  | 'Acute Care'
  | 'Observation'
  | 'Fast Track'
  | 'Waiting';

export type PatientStage =
  | 'รอคัดกรอง'
  | 'รอพบแพทย์'
  | 'กำลังตรวจรักษา'
  | 'รอผลแล็บ/เอกซเรย์'
  | 'รอรับไว้/ส่งต่อ'
  | 'จำหน่ายแล้ว';

export type DispositionType =
  | 'จำหน่ายกลับบ้าน'
  | 'รับไว้ในโรงพยาบาล'
  | 'ส่งต่อ รพ.สระบุรี/ศูนย์'
  | 'ปฏิเสธการรักษา/หนีกลับ'
  | 'เสียชีวิตที่ ER';

export type InsuranceRightType =
  | 'สิทธิบัตรทอง (UC)'
  | 'ประกันสังคม (SSS)'
  | 'ข้าราชการ / อปท.'
  | 'พรบ. / กองทุนทดแทน'
  | 'ชำระเงินเอง / อื่นๆ';

export interface InsuranceBreakdownItem {
  name: InsuranceRightType;
  shortLabel: string;
  count: number;
  pct: number;
  totalCostThb: number;
  avgCostThb: number;
  costPct: number;
}

export type UserRole = 'admin' | 'staff' | 'viewer';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
}

export interface ErTargetConfig {
  hospitalId: string;
  hospitalName: string;
  triage1MaxWaitMin: number;
  triage2MaxWaitMin: number;
  triage3MaxWaitMin: number;
  triage4MaxWaitMin: number;
  triage5MaxWaitMin: number;
  losOver4hMaxPct: number;
  losOver6hMaxPct: number;
  underTriageMaxPct: number;
  overTriageMaxPct: number;
  revisit48hMaxPct: number;
  revisit72hMaxPct: number;
  erBedCapacity: number;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ErActivePatient {
  id: string;
  hospitalId: string;
  queueCode: string;
  maskedLabel: string;
  age: number;
  sex: 'ชาย' | 'หญิง';
  triageLevel: TriageLevel;
  zone: ErZone;
  bedLabel: string;
  clinic: string;
  chiefComplaint: string;
  stage: PatientStage;
  arrivalIso: string;
  doctorSeenIso: string;
  source: 'seed' | 'csv' | 'hosxp';
  isArchived: boolean;
}

export interface ErVisitRecord {
  id: string;
  monthKey: string; // YYYY-MM
  day: number; // 1..31
  dayOfWeek: number; // 0=Mon..6=Sun
  arrivalMin: number; // 0..1439
  triageWaitMin: number;
  doctorWaitMin: number;
  losMin: number;
  triageLevel: TriageLevel;
  reassessedTriage: TriageLevel; // for under/over-triage accuracy
  clinic: string;
  diagnosis: string;
  disposition: DispositionType;
  revisit48h: boolean;
  revisit72h: boolean;
  zone: ErZone;
  ageGroup: 'เด็ก (0-14)' | 'วัยทำงาน (15-59)' | 'ผู้สูงอายุ (60+)';
  insuranceRight?: InsuranceRightType;
  estimatedCostThb?: number;
}

export interface AlertActionItem {
  id: string;
  severity: 'critical' | 'warning' | 'nominal';
  title: string;
  detail: string;
  statusLabel: 'เร่งดำเนินการ' | 'ติดตาม' | 'อยู่ในเกณฑ์';
  targetSectionId?: string;
}

export interface DailyStatPoint {
  day: number;
  label: string;
  count: number;
  triage1And2: number;
  over4h: number;
}

export interface MonthlySummaryMetrics {
  monthKey: string;
  thaiMonthLabel: string;
  thaiMonthShort: string;
  daysInMonth: number;
  totalVisits: number;
  avgPerDay: number;
  maxDay: { day: number; count: number };
  minDay: { day: number; count: number };
  triageCounts: Record<TriageLevel, number>;
  avgWaitByTriage: Record<TriageLevel, number>;
  triage1ImmediateCount: number;
  triage1DelayedCount: number;
  triage2OverTargetCount: number;
  medianLosMin: number;
  avgLosMin: number;
  losBuckets: {
    under1h: number;
    h1to2: number;
    h2to4: number;
    h4to6: number;
    over6h: number;
  };
  losOver4hCount: number;
  losOver4hPct: number;
  losOver6hCount: number;
  losOver6hPct: number;
  dispositions: Record<DispositionType, number>;
  admitRatePct: number;
  referRatePct: number;
  amaOrAbscondCount: number;
  deathCount: number;
  clinics: { name: string; count: number; pct: number }[];
  topDiagnoses: { name: string; count: number; pct: number }[];
  hourlyCounts: number[]; // 24 hours
  dailyPoints: DailyStatPoint[];
  heatmapMatrix: number[][]; // [7 days Mon..Sun][24 hours] avg patients
  underTriageCount: number;
  underTriagePct: number;
  overTriageCount: number;
  overTriagePct: number;
  exactTriagePct: number;
  revisit48hCount: number;
  revisit48hPct: number;
  revisit48hAdmittedCount: number;
  revisit72hCount: number;
  revisit72hPct: number;
  peakConcurrentPatients: number;
  avgOccupancyPct: number;
  overcrowdingStatus: 'ปกติ (Level 1-2)' | 'หนาแน่นปานกลาง (Level 3)' | 'แออัดสูง (Level 4-5)';
  peakWindowLabel: string;
  peakWindowPct: number;
  insuranceBreakdown: InsuranceBreakdownItem[];
  totalEstimatedCostThb: number;
  avgCostPerVisitThb: number;
  alerts: AlertActionItem[];
}

export interface ReplayPatientSnapshot {
  id: string;
  triageLevel: TriageLevel;
  zone: ErZone;
  clinic: string;
  diagnosis: string;
  elapsedMin: number;
  waitingDoctor: boolean;
  progressPct: number;
}

export type ShiftKey = 'morning' | 'afternoon' | 'night';

export interface StaffMemberProfile {
  id: string;
  name: string;
  role: 'doctor' | 'nurse';
  position: string;
  ext: string;
}

export interface ShiftAssignment {
  doctorName: string;
  backupDoctorName: string;
  nurses: string[];
  emtCount: number;
  note?: string;
}

export interface DailyDutyRoster {
  day: number;
  dayOfWeekLabel: string;
  isWeekend: boolean;
  shifts: Record<ShiftKey, ShiftAssignment>;
}

export interface DoctorAlertEvent {
  id: string;
  timestampIso: string;
  shiftLabel: string;
  doctorName: string;
  reason: string;
  severity: 'urgent' | 'backup';
  acknowledged: boolean;
}

