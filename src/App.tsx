import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  LogIn,
  LogOut,
  PlayCircle,
  Printer,
  Settings2,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import {
  Section11Alerts,
  Section12Heatmap,
  Section13To15QualityGrid,
  Section1KpiSummary,
  Section2MonthlyTrend,
  Section3HourlyChart,
  Section4TriageBreakdown,
  Section5DoctorWait,
  Section6Dispositions,
  Section7DailyChart,
  Section8TimeInEr,
  Section9And10RankedBars,
  SectionCard,
  SectionInsuranceRights,
  SectionNurseShiftWorkload,
  SectionReferDestinations,
} from './components/ErCharts';
import { ErDutyRoster } from './components/ErDutyRoster';
import { ErFloorReplay } from './components/ErFloorReplay';
import { LivePatientMonitor } from './components/LivePatientMonitor';
import { MonthlyMeetingReport } from './components/MonthlyMeetingReport';
import { MultiMonthOverview } from './components/MultiMonthOverview';
import { SettingsAndDataHub } from './components/SettingsAndDataModal';
import { HospitalAdoptionGuide } from './components/HospitalAdoptionGuide';
import { SectionTraumaRoadAccident } from './components/TraumaRoadAnalytics';
import {
  AVAILABLE_MONTHS,
  createInitialActivePatients,
  DEFAULT_ER_TARGETS,
  getMonthVisits,
} from './data/erSeedEngine';
import {
  DONPHUT_ER_STAFF,
  generateBalancedMonthlyRoster,
  getCurrentShiftKey,
  SHIFT_META,
} from './data/rosterGenerator';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase';
import {
  DailyDutyRoster,
  DailyReferLogEntry,
  DoctorAlertEvent,
  ErActivePatient,
  ErTargetConfig,
  ErVisitRecord,
  HandoverCategory,
  HandoverPriority,
  PatientFlagEntry,
  PatientNeuroAssessment,
  PatientSpecialStatusTag,
  ReferLogStatus,
  ShiftHandoverNote,
  ShiftKey,
  UserRole,
} from './types/er';
import type { SaveReferLogInput } from './components/DailyReferLogModal';
import type { SaveNeuroAssessmentInput } from './components/QuickNeuroModal';
import { playErAlertTone } from './utils/audioAlert';
import {
  computeSummaryMetrics,
  evaluateActivePatientStatus,
} from './utils/erAnalytics';
import { exportSsjExcelWorkbook } from './utils/excelExport';

type MainView =
  | 'live'
  | 'analytics'
  | 'replay'
  | 'roster'
  | 'multimonth'
  | 'report'
  | 'settings'
  | 'guide';

const NAV_SECTIONS: { num: number | string; id: string; label: string }[] = [
  { num: 1, id: 'sec-1', label: 'KPI Summary' },
  { num: 2, id: 'sec-2', label: 'แนวโน้มรายเดือน' },
  { num: 3, id: 'sec-3', label: 'ผู้ป่วยตามช่วงเวลา' },
  { num: 4, id: 'sec-4', label: 'ระดับ Triage' },
  { num: 5, id: 'sec-5', label: 'เวลารอพบแพทย์' },
  { num: 6, id: 'sec-6', label: 'รับไว้ / จำหน่าย / ส่งต่อ' },
  { num: '6ข', id: 'sec-insurance', label: 'สิทธิ์การรักษา & ค่าใช้จ่าย' },
  { num: '6ค', id: 'sec-refer', label: 'ปลายทางส่งต่อ (Refer Out)' },
  { num: 7, id: 'sec-7', label: 'ผู้ป่วยรายวัน' },
  { num: 8, id: 'sec-8', label: 'ระยะเวลาใน ER' },
  { num: 9, id: 'sec-9', label: 'ประเภทคลินิก' },
  { num: 10, id: 'sec-10', label: 'Top 10 DX' },
  { num: '10ข', id: 'sec-trauma', label: 'อุบัติเหตุจราจร & หมวกกันน็อก' },
  { num: 11, id: 'sec-11', label: 'Alert & Action' },
  { num: 12, id: 'sec-12', label: 'ความหนาแน่น ER' },
  { num: '12ข', id: 'sec-nurse-workload', label: 'ภาระงานพยาบาลต่อเวร' },
  { num: 13, id: 'sec-13', label: 'ความแม่นยำการคัดกรอง' },
  { num: 14, id: 'sec-14', label: 'กลับมาซ้ำ 48/72 ชม.' },
  { num: 15, id: 'sec-15', label: 'เทียบ ER Overcrowding' },
  { num: 16, id: 'sec-16', label: 'ภาพจำลองผู้ป่วยใน ER' },
];

export default function App() {
  const [view, setView] = useState<MainView>('analytics');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeNavSec, setActiveNavSec] = useState<number | string>(11);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    AVAILABLE_MONTHS[0].monthKey,
  );
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const [targets, setTargets] = useState<ErTargetConfig>(DEFAULT_ER_TARGETS);
  const [importedByMonth, setImportedByMonth] = useState<
    Record<string, ErVisitRecord[]>
  >({});
  const [rostersByMonth, setRostersByMonth] = useState<
    Record<string, DailyDutyRoster[]>
  >({});
  const [doctorAlerts, setDoctorAlerts] = useState<DoctorAlertEvent[]>([]);
  const [cloudHandoverNotes, setCloudHandoverNotes] = useState<ShiftHandoverNote[]>([]);
  const [localHandoverNotes, setLocalHandoverNotes] = useState<ShiftHandoverNote[]>(() => {
    try {
      const raw = localStorage.getItem('donphut_er_handover_notes');
      if (raw) {
        const parsed = JSON.parse(raw) as ShiftHandoverNote[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_handover_notes', JSON.stringify(localHandoverNotes));
    } catch {
      // Ignore storage quota issues
    }
  }, [localHandoverNotes]);

  const [cloudReferLogs, setCloudReferLogs] = useState<DailyReferLogEntry[]>([]);
  const [localReferLogs, setLocalReferLogs] = useState<DailyReferLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('donphut_er_refer_logs');
      if (raw) {
        const parsed = JSON.parse(raw) as DailyReferLogEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_refer_logs', JSON.stringify(localReferLogs));
    } catch {
      // Ignore storage quota issues
    }
  }, [localReferLogs]);

  const [cloudPatientFlags, setCloudPatientFlags] = useState<Record<string, PatientFlagEntry>>({});
  const [localPatientFlags, setLocalPatientFlags] = useState<Record<string, PatientFlagEntry>>(() => {
    try {
      const raw = localStorage.getItem('donphut_er_patient_flags');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PatientFlagEntry>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_patient_flags', JSON.stringify(localPatientFlags));
    } catch {
      // Ignore storage quota issues
    }
  }, [localPatientFlags]);

  const [cloudNeuroMap, setCloudNeuroMap] = useState<Record<string, PatientNeuroAssessment>>({});
  const [localNeuroMap, setLocalNeuroMap] = useState<Record<string, PatientNeuroAssessment>>(() => {
    try {
      const raw = localStorage.getItem('donphut_er_neuro_assessments');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PatientNeuroAssessment>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_neuro_assessments', JSON.stringify(localNeuroMap));
    } catch {
      // Ignore storage quota issues
    }
  }, [localNeuroMap]);

  const [seedActivePatients] = useState<ErActivePatient[]>(() =>
    createInitialActivePatients(),
  );
  const [firestoreActivePatients, setFirestoreActivePatients] = useState<
    ErActivePatient[]
  >([]);
  const [hosxpPatients, setHosxpPatients] = useState<ErActivePatient[]>([]);
  const [hosxpStatus, setHosxpStatus] = useState({
    lastSyncIso: null as string | null,
    keyConfigured: false,
    activeBufferedCount: 0,
    totalIngested: 0,
    streamConnected: false,
  });
  const [isPushingHosxp, setIsPushingHosxp] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('viewer');
  const [authLoading, setAuthLoading] = useState(true);
  const [nowClock, setNowClock] = useState(() => new Date());
  const [officialPrintNonce, setOfficialPrintNonce] = useState(0);

  // Clock tick every 30s for header & auto-alert badge
  useEffect(() => {
    const t = setInterval(() => setNowClock(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Boot Firestore connection check & auth subscription
  useEffect(() => {
    testConnection();

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setUserRole('viewer');
        setAuthLoading(false);
        return;
      }

      const isBootstrap =
        currentUser.emailVerified &&
        currentUser.email === 'tibularbell@gmail.com';
      const userRef = doc(db, 'users', currentUser.uid);

      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as { role?: UserRole };
          setUserRole(isBootstrap ? 'admin' : data.role || 'viewer');
        } else if (currentUser.emailVerified && currentUser.email) {
          const initialRole: UserRole = isBootstrap ? 'admin' : 'viewer';
          await setDoc(userRef, {
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || currentUser.email.split('@')[0],
            role: initialRole,
            department: 'ห้องอุบัติเหตุและฉุกเฉิน ร.พ.ดอนพุด',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserRole(initialRole);
        }
      } catch {
        setUserRole(isBootstrap ? 'admin' : 'viewer');
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubAuth();
  }, []);

  // Load persisted hospital targets & CSV batches from Firestore
  useEffect(() => {
    (async () => {
      try {
        const targetSnap = await getDoc(doc(db, 'er_targets', 'donphut'));
        if (targetSnap.exists()) {
          const data = targetSnap.data() as ErTargetConfig;
          setTargets((prev) => ({ ...prev, ...data }));
        }
      } catch {
        // Fallback to default MOPH targets cleanly
      }

      try {
        const batchQ = query(
          collection(db, 'er_imported_batches'),
          where('hospitalId', '==', 'donphut'),
          limit(12),
        );
        const batchSnaps = await getDocs(batchQ);
        const restored: Record<string, ErVisitRecord[]> = {};
        batchSnaps.forEach((docSnap) => {
          const d = docSnap.data() as { monthKey?: string; summaryJson?: string };
          if (d.monthKey && d.summaryJson) {
            try {
              const parsed = JSON.parse(d.summaryJson) as ErVisitRecord[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                restored[d.monthKey] = parsed;
              }
            } catch {
              // Ignore malformed batch
            }
          }
        });
        if (Object.keys(restored).length > 0) {
          setImportedByMonth((prev) => ({ ...prev, ...restored }));
        }
      } catch {
        // Seed dataset remains ready
      }

      try {
        const rosterQ = query(
          collection(db, 'er_rosters'),
          where('hospitalId', '==', 'donphut'),
          limit(12),
        );
        const rosterSnaps = await getDocs(rosterQ);
        const restoredRosters: Record<string, DailyDutyRoster[]> = {};
        rosterSnaps.forEach((docSnap) => {
          const d = docSnap.data() as { monthKey?: string; scheduleJson?: string };
          if (d.monthKey && d.scheduleJson) {
            try {
              const parsed = JSON.parse(d.scheduleJson) as DailyDutyRoster[];
              if (Array.isArray(parsed) && parsed.length > 0) {
                restoredRosters[d.monthKey] = parsed;
              }
            } catch {
              // Ignore malformed roster document
            }
          }
        });
        if (Object.keys(restoredRosters).length > 0) {
          setRostersByMonth((prev) => ({ ...prev, ...restoredRosters }));
        }
      } catch {
        // Generated monthly duty roster remains active
      }
    })();
  }, []);

  // Subscribe to Firestore real-time active patients
  useEffect(() => {
    const q = query(
      collection(db, 'er_active_patients'),
      where('hospitalId', '==', 'donphut'),
      where('isArchived', '==', false),
      limit(80),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ErActivePatient[] = [];
        snap.forEach((d) => {
          rows.push({ ...(d.data() as Omit<ErActivePatient, 'id'>), id: d.id });
        });
        setFirestoreActivePatients(rows);
      },
      () => {
        // Keep local/HOSxP live feed running even if listener restricted
      },
    );
    return () => unsub();
  }, []);

  // Subscribe to Firestore real-time shift handover notes
  useEffect(() => {
    const q = query(
      collection(db, 'er_handover_notes'),
      where('hospitalId', '==', 'donphut'),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ShiftHandoverNote[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<ShiftHandoverNote, 'id' | 'syncedToCloud'>;
          rows.push({
            ...data,
            id: d.id,
            syncedToCloud: true,
          });
        });
        setCloudHandoverNotes(rows);
      },
      () => {
        // Keep local handover notes operational if listener restricted
      },
    );
    return () => unsub();
  }, []);

  // Subscribe to Firestore real-time daily refer logs
  useEffect(() => {
    const q = query(
      collection(db, 'er_refer_logs'),
      where('hospitalId', '==', 'donphut'),
      limit(120),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: DailyReferLogEntry[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<DailyReferLogEntry, 'id' | 'syncedToCloud'>;
          rows.push({
            ...data,
            id: d.id,
            syncedToCloud: true,
          });
        });
        setCloudReferLogs(rows);
      },
      () => {
        // Keep local refer logs operational if listener restricted
      },
    );
    return () => unsub();
  }, []);

  // Subscribe to Firestore real-time patient pins & special status tags
  useEffect(() => {
    const q = query(
      collection(db, 'er_patient_flags'),
      where('hospitalId', '==', 'donphut'),
      limit(150),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, PatientFlagEntry> = {};
        snap.forEach((d) => {
          const data = d.data() as Omit<PatientFlagEntry, 'syncedToCloud'>;
          next[d.id] = {
            ...data,
            patientId: d.id,
            statusTags: Array.isArray(data.statusTags) ? data.statusTags : [],
            syncedToCloud: true,
          };
        });
        setCloudPatientFlags(next);
      },
      () => {
        // Keep local patient flags working if listener restricted
      },
    );
    return () => unsub();
  }, []);

  // Subscribe to Firestore real-time rapid GCS & Pupil Size neuro assessments
  useEffect(() => {
    const q = query(
      collection(db, 'er_neuro_assessments'),
      where('hospitalId', '==', 'donphut'),
      limit(150),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, PatientNeuroAssessment> = {};
        snap.forEach((d) => {
          const data = d.data() as Omit<PatientNeuroAssessment, 'syncedToCloud'>;
          next[d.id] = {
            ...data,
            patientId: d.id,
            syncedToCloud: true,
          };
        });
        setCloudNeuroMap(next);
      },
      () => {
        // Keep local neuro assessments working if listener restricted
      },
    );
    return () => unsub();
  }, []);

  // Subscribe to Express HOSxP SSE live stream + fetch initial status
  useEffect(() => {
    fetch('/api/hosxp/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setHosxpStatus((prev) => ({
            ...prev,
            lastSyncIso: data.lastSyncIso ?? null,
            keyConfigured: Boolean(data.keyConfigured),
            activeBufferedCount: Number(data.activeBufferedCount) || 0,
            totalIngested: Number(data.totalIngested) || 0,
          }));
        }
      })
      .catch(() => {});

    const es = new EventSource('/api/hosxp/stream');
    es.onopen = () => {
      setHosxpStatus((prev) => ({ ...prev, streamConnected: true }));
    };
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as {
          lastSyncIso?: string | null;
          totalIngested?: number;
          patients?: ErActivePatient[];
        };
        if (Array.isArray(msg.patients)) {
          setHosxpPatients(msg.patients);
        }
        setHosxpStatus((prev) => ({
          ...prev,
          streamConnected: true,
          lastSyncIso: msg.lastSyncIso ?? prev.lastSyncIso,
          totalIngested:
            typeof msg.totalIngested === 'number'
              ? msg.totalIngested
              : prev.totalIngested,
          activeBufferedCount: Array.isArray(msg.patients)
            ? msg.patients.filter((p) => !p.isArchived).length
            : prev.activeBufferedCount,
        }));
      } catch {
        // Ignore ping/malformed frames
      }
    };
    es.onerror = () => {
      setHosxpStatus((prev) => ({ ...prev, streamConnected: false }));
    };

    return () => es.close();
  }, []);

  // Merge active patients: Firestore + HOSxP stream + initial realistic queue
  const mergedActivePatients = useMemo(() => {
    const byCode = new Map<string, ErActivePatient>();
    for (const p of seedActivePatients) byCode.set(p.queueCode, p);
    for (const p of firestoreActivePatients) byCode.set(p.queueCode, p);
    for (const p of hosxpPatients) {
      if (p.isArchived) byCode.delete(p.queueCode);
      else byCode.set(p.queueCode, p);
    }
    return Array.from(byCode.values());
  }, [seedActivePatients, firestoreActivePatients, hosxpPatients]);

  const activeAlertCount = useMemo(() => {
    const nowMs = nowClock.getTime();
    return mergedActivePatients.filter(
      (p) => evaluateActivePatientStatus(p, nowMs, targets).alertLevel !== 'nominal',
    ).length;
  }, [mergedActivePatients, nowClock, targets]);

  const getVisitsForMonth = (mKey: string): ErVisitRecord[] =>
    importedByMonth[mKey] ?? getMonthVisits(mKey);

  const selectedMonthVisits = useMemo(
    () => getVisitsForMonth(selectedMonth),
    [selectedMonth, importedByMonth],
  );

  const currentSummary = useMemo(
    () => computeSummaryMetrics(selectedMonth, selectedMonthVisits, targets, selectedDay),
    [selectedMonth, selectedMonthVisits, targets, selectedDay],
  );

  const allMonthlySummaries = useMemo(
    () =>
      AVAILABLE_MONTHS.map((m) =>
        computeSummaryMetrics(m.monthKey, getVisitsForMonth(m.monthKey), targets, null),
      ),
    [targets, importedByMonth],
  );

  const activeMonthRoster = useMemo(
    () => rostersByMonth[selectedMonth] ?? generateBalancedMonthlyRoster(selectedMonth),
    [rostersByMonth, selectedMonth],
  );

  const currentShiftDoctor = useMemo(() => {
    const shiftKey = getCurrentShiftKey(nowClock);
    const dayNum = Math.min(activeMonthRoster.length, Math.max(1, nowClock.getDate()));
    const dayRoster = activeMonthRoster.find((r) => r.day === dayNum) ?? activeMonthRoster[0];
    const shift = dayRoster?.shifts[shiftKey];
    const doctorName = shift?.doctorName ?? DONPHUT_ER_STAFF[0].name;
    const backupDoctorName = shift?.backupDoctorName ?? DONPHUT_ER_STAFF[1].name;
    const docProfile = DONPHUT_ER_STAFF.find((s) => s.name === doctorName);
    return {
      doctorName,
      backupDoctorName,
      shiftLabel: SHIFT_META[shiftKey].label,
      timeRange: SHIFT_META[shiftKey].timeRange,
      ext: docProfile?.ext ?? '1101',
    };
  }, [activeMonthRoster, nowClock]);

  const unackDoctorAlertCount = useMemo(
    () => doctorAlerts.filter((a) => !a.acknowledged).length,
    [doctorAlerts],
  );

  const isAdmin = userRole === 'admin';
  const isStaff = userRole === 'admin' || userRole === 'staff';

  const handleSimulateHosxpPush = async () => {
    setIsPushingHosxp(true);
    try {
      await fetch('/api/hosxp/simulate-push', { method: 'POST' });
    } finally {
      setIsPushingHosxp(false);
    }
  };

  const handleSyncSeedToFirestore = async () => {
    if (!isStaff) return;
    const batch = writeBatch(db);
    for (const p of seedActivePatients.slice(0, 10)) {
      const ref = doc(db, 'er_active_patients', p.id);
      batch.set(ref, {
        hospitalId: p.hospitalId,
        queueCode: p.queueCode,
        maskedLabel: p.maskedLabel,
        age: p.age,
        sex: p.sex,
        triageLevel: p.triageLevel,
        zone: p.zone,
        bedLabel: p.bedLabel,
        clinic: p.clinic,
        chiefComplaint: p.chiefComplaint,
        stage: p.stage,
        arrivalIso: p.arrivalIso,
        doctorSeenIso: p.doctorSeenIso,
        source: p.source,
        isArchived: p.isArchived,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'er_active_patients');
    }
  };

  const handleSaveTargets = async (next: ErTargetConfig) => {
    setTargets(next);
    if (isAdmin && user) {
      const path = 'er_targets/donphut';
      try {
        await setDoc(doc(db, 'er_targets', 'donphut'), {
          hospitalId: 'donphut',
          hospitalName: next.hospitalName,
          triage1MaxWaitMin: next.triage1MaxWaitMin,
          triage2MaxWaitMin: next.triage2MaxWaitMin,
          triage3MaxWaitMin: next.triage3MaxWaitMin,
          triage4MaxWaitMin: next.triage4MaxWaitMin,
          triage5MaxWaitMin: next.triage5MaxWaitMin,
          losOver4hMaxPct: next.losOver4hMaxPct,
          losOver6hMaxPct: next.losOver6hMaxPct,
          underTriageMaxPct: next.underTriageMaxPct,
          overTriageMaxPct: next.overTriageMaxPct,
          revisit48hMaxPct: next.revisit48hMaxPct,
          revisit72hMaxPct: next.revisit72hMaxPct,
          erBedCapacity: next.erBedCapacity,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  };

  const handleImportMonthVisits = async (monthKey: string, visits: ErVisitRecord[]) => {
    setImportedByMonth((prev) => ({ ...prev, [monthKey]: visits }));
    setSelectedMonth(monthKey);
    setSelectedDay(null);

    if (isStaff && user) {
      const compact = JSON.stringify(visits.slice(0, 750));
      if (compact.length <= 118000) {
        const batchId = `csv_${monthKey}`;
        try {
          await setDoc(doc(db, 'er_imported_batches', batchId), {
            hospitalId: 'donphut',
            monthKey,
            source: 'csv',
            totalVisits: visits.length,
            summaryJson: compact,
            importedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.WRITE,
            `er_imported_batches/${batchId}`,
          );
        }
      }
    }
  };

  const handleChangeMonthRoster = (nextRoster: DailyDutyRoster[]) => {
    setRostersByMonth((prev) => ({ ...prev, [selectedMonth]: nextRoster }));
  };

  const handleSaveRosterToCloud = async (nextRoster: DailyDutyRoster[]) => {
    setRostersByMonth((prev) => ({ ...prev, [selectedMonth]: nextRoster }));
    if (isStaff && user) {
      const docId = `donphut_${selectedMonth}`;
      try {
        await setDoc(doc(db, 'er_rosters', docId), {
          hospitalId: 'donphut',
          monthKey: selectedMonth,
          scheduleJson: JSON.stringify(nextRoster),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `er_rosters/${docId}`);
      }
    }
  };

  const mergedHandoverNotes = useMemo(() => {
    const byId = new Map<string, ShiftHandoverNote>();
    for (const n of localHandoverNotes) byId.set(n.id, n);
    for (const n of cloudHandoverNotes) byId.set(n.id, n);
    return Array.from(byId.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso),
    );
  }, [localHandoverNotes, cloudHandoverNotes]);

  const handleSaveHandoverNote = async (params: {
    shiftKey: ShiftKey;
    priority: HandoverPriority;
    category: HandoverCategory;
    patientQueueCode: string;
    message: string;
    authorName: string;
    authorRole: 'แพทย์' | 'พยาบาล' | 'จนท.ER';
  }) => {
    const now = new Date();
    const noteId = `ho_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const shiftDate = now.toISOString().slice(0, 10);
    const createdAtIso = now.toISOString();

    const noteObj: ShiftHandoverNote = {
      id: noteId,
      hospitalId: 'donphut',
      shiftKey: params.shiftKey,
      shiftDate,
      priority: params.priority,
      category: params.category,
      patientQueueCode: params.patientQueueCode.trim().slice(0, 32),
      message: params.message.trim().slice(0, 500),
      authorName: params.authorName.trim().slice(0, 100),
      authorRole: params.authorRole,
      acknowledged: false,
      acknowledgedBy: '',
      createdAtIso,
      syncedToCloud: false,
    };

    if (isStaff && user) {
      try {
        await setDoc(doc(db, 'er_handover_notes', noteId), {
          hospitalId: noteObj.hospitalId,
          shiftKey: noteObj.shiftKey,
          shiftDate: noteObj.shiftDate,
          priority: noteObj.priority,
          category: noteObj.category,
          patientQueueCode: noteObj.patientQueueCode,
          message: noteObj.message,
          authorName: noteObj.authorName,
          authorRole: noteObj.authorRole,
          acknowledged: false,
          acknowledgedBy: '',
          createdAtIso: noteObj.createdAtIso,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        // Save locally below if cloud write fails (e.g., rules not yet deployed)
      }
    }

    setLocalHandoverNotes((prev) => [noteObj, ...prev].slice(0, 60));
  };

  const handleAcknowledgeHandoverNote = (noteId: string) => {
    const ackBy = (user?.displayName || user?.email || 'ทีมรับเวร ER').slice(0, 100);
    const isCloud = cloudHandoverNotes.some((n) => n.id === noteId);
    if (isCloud && isStaff && user) {
      void updateDoc(doc(db, 'er_handover_notes', noteId), {
        acknowledged: true,
        acknowledgedBy: ackBy,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient write errors
      });
      return;
    }
    setLocalHandoverNotes((prev) =>
      prev.map((n) =>
        n.id === noteId ? { ...n, acknowledged: true, acknowledgedBy: ackBy } : n,
      ),
    );
  };

  const handleDeleteHandoverNote = (noteId: string) => {
    const isCloud = cloudHandoverNotes.some((n) => n.id === noteId);
    if (isCloud && isAdmin) {
      void deleteDoc(doc(db, 'er_handover_notes', noteId)).catch(() => {
        // Ignore transient delete errors
      });
    }
    setLocalHandoverNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const mergedReferLogs = useMemo(() => {
    const map = new Map<string, DailyReferLogEntry>();
    for (const log of localReferLogs) {
      map.set(log.id, log);
    }
    for (const log of cloudReferLogs) {
      map.set(log.id, log);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.referDate !== b.referDate) return b.referDate.localeCompare(a.referDate);
      if (a.referTime !== b.referTime) return b.referTime.localeCompare(a.referTime);
      return b.createdAtIso.localeCompare(a.createdAtIso);
    });
  }, [localReferLogs, cloudReferLogs]);

  const handleSaveReferLog = async (params: SaveReferLogInput) => {
    const now = new Date();
    const logId = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const createdAtIso = now.toISOString();

    const logObj: DailyReferLogEntry = {
      id: logId,
      hospitalId: 'donphut',
      referDate: params.referDate,
      referTime: params.referTime,
      patientQueueCode: params.patientQueueCode,
      patientLabel: params.patientLabel,
      triageLevel: params.triageLevel,
      destinationHospital: params.destinationHospital,
      diagnosisOrReason: params.diagnosisOrReason,
      transportType: params.transportType,
      status: params.status,
      authorName: params.authorName,
      notes: params.notes,
      createdAtIso,
      syncedToCloud: false,
    };

    if (isStaff && user) {
      try {
        await setDoc(doc(db, 'er_refer_logs', logId), {
          hospitalId: logObj.hospitalId,
          referDate: logObj.referDate,
          referTime: logObj.referTime,
          patientQueueCode: logObj.patientQueueCode,
          patientLabel: logObj.patientLabel,
          triageLevel: logObj.triageLevel,
          destinationHospital: logObj.destinationHospital,
          diagnosisOrReason: logObj.diagnosisOrReason,
          transportType: logObj.transportType,
          status: logObj.status,
          authorName: logObj.authorName,
          notes: logObj.notes,
          createdAtIso: logObj.createdAtIso,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        // Fall back to local storage if cloud write fails
      }
    }

    setLocalReferLogs((prev) => [logObj, ...prev].slice(0, 120));
  };

  const handleUpdateReferLogStatus = (logId: string, status: ReferLogStatus) => {
    const isCloud = cloudReferLogs.some((l) => l.id === logId);
    if (isCloud && isStaff && user) {
      void updateDoc(doc(db, 'er_refer_logs', logId), {
        status,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient write errors
      });
      return;
    }
    setLocalReferLogs((prev) =>
      prev.map((l) => (l.id === logId ? { ...l, status } : l)),
    );
  };

  const handleUpdateReferLogNotes = (logId: string, notes: string) => {
    const cleanNotes = notes.trim().slice(0, 400);
    const isCloud = cloudReferLogs.some((l) => l.id === logId);
    if (isCloud && isStaff && user) {
      void updateDoc(doc(db, 'er_refer_logs', logId), {
        notes: cleanNotes,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient write errors
      });
      return;
    }
    setLocalReferLogs((prev) =>
      prev.map((l) => (l.id === logId ? { ...l, notes: cleanNotes } : l)),
    );
  };

  const handleDeleteReferLog = (logId: string) => {
    const isCloud = cloudReferLogs.some((l) => l.id === logId);
    if (isCloud && isAdmin) {
      void deleteDoc(doc(db, 'er_refer_logs', logId)).catch(() => {
        // Ignore transient delete errors
      });
    }
    setLocalReferLogs((prev) => prev.filter((l) => l.id !== logId));
  };

  const mergedPatientFlags = useMemo(() => {
    return {
      ...localPatientFlags,
      ...cloudPatientFlags,
    };
  }, [localPatientFlags, cloudPatientFlags]);

  const persistPatientFlag = (patientId: string, nextPinned: boolean, nextTags: PatientSpecialStatusTag[]) => {
    const nowIso = new Date().toISOString();
    const updatedBy = (user?.displayName || user?.email || 'ทีมพยาบาล ER').slice(0, 100);
    const safeTags = Array.from(new Set(nextTags)).slice(0, 6);
    const entry: PatientFlagEntry = {
      patientId,
      hospitalId: 'donphut',
      pinned: nextPinned,
      statusTags: safeTags,
      updatedBy,
      updatedAtIso: nowIso,
      syncedToCloud: false,
    };

    if (isStaff && user && /^[a-zA-Z0-9_-]{1,128}$/.test(patientId)) {
      void setDoc(doc(db, 'er_patient_flags', patientId), {
        patientId: entry.patientId,
        hospitalId: entry.hospitalId,
        pinned: entry.pinned,
        statusTags: entry.statusTags,
        updatedBy: entry.updatedBy,
        updatedAtIso: entry.updatedAtIso,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        setLocalPatientFlags((prev) => ({ ...prev, [patientId]: entry }));
      });
      return;
    }

    setLocalPatientFlags((prev) => ({ ...prev, [patientId]: entry }));
  };

  const handleTogglePatientPin = (patientId: string) => {
    const existing = mergedPatientFlags[patientId];
    persistPatientFlag(patientId, !(existing?.pinned ?? false), existing?.statusTags ?? []);
  };

  const handleTogglePatientStatusTag = (patientId: string, tag: PatientSpecialStatusTag) => {
    const existing = mergedPatientFlags[patientId];
    const currentTags = existing?.statusTags ?? [];
    const nextTags = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    persistPatientFlag(patientId, existing?.pinned ?? false, nextTags);
  };

  const mergedNeuroMap = useMemo(() => {
    return {
      ...localNeuroMap,
      ...cloudNeuroMap,
    };
  }, [localNeuroMap, cloudNeuroMap]);

  const handleSaveNeuroAssessment = (input: SaveNeuroAssessmentInput) => {
    const nowIso = new Date().toISOString();
    const entry: PatientNeuroAssessment = {
      patientId: input.patientId,
      hospitalId: 'donphut',
      eye: input.eye,
      verbal: input.verbal,
      verbalIntubated: input.verbalIntubated,
      motor: input.motor,
      totalScore: input.totalScore,
      pupilRightMm: input.pupilRightMm,
      pupilRightReact: input.pupilRightReact,
      pupilLeftMm: input.pupilLeftMm,
      pupilLeftReact: input.pupilLeftReact,
      note: input.note,
      assessedBy: input.assessedBy || user?.displayName || 'ทีม ER ร.พ.ดอนพุด',
      assessedAtIso: nowIso,
      syncedToCloud: false,
    };

    if (isStaff && user && /^[a-zA-Z0-9_-]{1,128}$/.test(input.patientId)) {
      void setDoc(doc(db, 'er_neuro_assessments', input.patientId), {
        patientId: entry.patientId,
        hospitalId: entry.hospitalId,
        eye: entry.eye,
        verbal: entry.verbal,
        verbalIntubated: entry.verbalIntubated,
        motor: entry.motor,
        totalScore: entry.totalScore,
        pupilRightMm: entry.pupilRightMm,
        pupilRightReact: entry.pupilRightReact,
        pupilLeftMm: entry.pupilLeftMm,
        pupilLeftReact: entry.pupilLeftReact,
        note: entry.note,
        assessedBy: entry.assessedBy,
        assessedAtIso: entry.assessedAtIso,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        setLocalNeuroMap((prev) => ({ ...prev, [input.patientId]: entry }));
      });
      return;
    }

    setLocalNeuroMap((prev) => ({ ...prev, [input.patientId]: entry }));
  };

  const handleSendDoctorAlert = (params: {
    doctorName: string;
    shiftLabel: string;
    reason: string;
    severity: 'urgent' | 'backup';
  }) => {
    const newEvt: DoctorAlertEvent = {
      id: `doc_alert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestampIso: new Date().toISOString(),
      shiftLabel: params.shiftLabel,
      doctorName: params.doctorName,
      reason: params.reason,
      severity: params.severity,
      acknowledged: false,
    };
    setDoctorAlerts((prev) => [newEvt, ...prev].slice(0, 50));
  };

  const handleAcknowledgeDoctorAlert = (alertId: string) => {
    setDoctorAlerts((prev) =>
      prev.map((item) =>
        item.id === alertId ? { ...item, acknowledged: true } : item,
      ),
    );
  };

  const handleQuickAlertOnCallDoctor = () => {
    void playErAlertTone('triage1');
    const urgentCount = mergedActivePatients.filter(
      (p) =>
        !p.isArchived &&
        evaluateActivePatientStatus(p, nowClock.getTime(), targets).alertLevel !== 'nominal',
    ).length;
    handleSendDoctorAlert({
      doctorName: currentShiftDoctor.doctorName,
      shiftLabel: `${currentShiftDoctor.shiftLabel} (${currentShiftDoctor.timeRange})`,
      reason:
        urgentCount > 0
          ? `เรียกแพทย์เวร ER ด่วนจากกระดานเรียลไทม์ (พบเคสวิกฤต/รอเกินเกณฑ์ ${urgentCount} ราย)`
          : 'เรียกแพทย์เวร ER ประเมินผู้ป่วยเร่งด่วนที่ห้องฉุกเฉิน',
      severity: 'urgent',
    });
  };

  const jumpToSection = (sectionId: string, num?: number | string) => {
    if (num !== undefined) setActiveNavSec(num);
    if (view !== 'analytics') {
      setView('analytics');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectMonth = (mKey: string) => {
    setSelectedMonth(mKey);
    setSelectedDay(null);
  };

  const handleQuickPrintOfficialReport = () => {
    setView('report');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setOfficialPrintNonce((n) => n + 1);
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex">
      {/* Desktop / Tablet Landscape Left Sidebar (Matching Screenshot Navy Design) */}
      <aside
        className={`no-print hidden lg:flex flex-col bg-[#132238] text-slate-100 shrink-0 sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              ER
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">ER Dashboard</div>
                <div className="text-[11px] text-slate-300 truncate">
                  ห้องฉุกเฉิน ร.พ.ดอนพุด
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
            className="w-7 h-7 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Month & Day Filters */}
        {!sidebarCollapsed && (
          <div className="p-3 border-b border-white/10 space-y-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1" htmlFor="sidebar-month">
                เดือน
              </label>
              <select
                id="sidebar-month"
                value={selectedMonth}
                onChange={(e) => handleSelectMonth(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#0B1728] border border-white/15 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {allMonthlySummaries.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.thaiMonthShort} ({m.totalVisits.toLocaleString()} ราย)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1" htmlFor="sidebar-day">
                วัน
              </label>
              <select
                id="sidebar-day"
                value={selectedDay ?? 'all'}
                onChange={(e) =>
                  setSelectedDay(e.target.value === 'all' ? null : Number(e.target.value))
                }
                className="w-full px-2.5 py-2 rounded-lg bg-[#0B1728] border border-white/15 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="all">ทั้งเดือน</option>
                {Array.from({ length: currentSummary.daysInMonth }, (_, i) => i + 1).map(
                  (d) => (
                    <option key={d} value={d}>
                      วันที่ {d}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>
        )}

        {/* Live Tracking Primary Switch */}
        <div className="p-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => setView('live')}
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              view === 'live'
                ? 'bg-blue-600 text-white'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">ติดตามผู้ป่วยเรียลไทม์</span>}
            </span>
            {!sidebarCollapsed && activeAlertCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono-tabular font-bold">
                {activeAlertCount}
              </span>
            )}
          </button>
        </div>

        {/* 1..16 Numbered Sections */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {NAV_SECTIONS.map((sec) => {
            const isActive = view === 'analytics' && activeNavSec === sec.num;
            const isAlertSec = sec.num === 11;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSection(sec.id, sec.num)}
                title={`${sec.num}. ${sec.label}`}
                className={`w-full px-2 py-1.5 rounded-md text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                  isActive
                    ? isAlertSec
                      ? 'bg-[#B91C1C] text-white font-semibold'
                      : 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded text-[10px] font-mono-tabular font-bold flex items-center justify-center shrink-0 ${
                    isAlertSec ? 'bg-red-600 text-white' : 'bg-blue-700/80 text-white'
                  }`}
                >
                  {sec.num}
                </span>
                {!sidebarCollapsed && <span className="truncate">{sec.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Views */}
        <div className="p-2 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={() => setView('roster')}
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              view === 'roster'
                ? 'bg-blue-600 text-white'
                : 'bg-white/10 text-slate-100 hover:bg-white/15'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Stethoscope className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">ตารางเวรแพทย์/พยาบาล</span>}
            </span>
            {!sidebarCollapsed && unackDoctorAlertCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono-tabular font-bold">
                {unackDoctorAlertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setView('multimonth')}
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              view === 'multimonth'
                ? 'bg-blue-600 text-white'
                : 'bg-white/10 text-slate-100 hover:bg-white/15'
            }`}
          >
            <CalendarRange className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">ภาพรวมช่วงเวลา (12 เดือน)</span>}
          </button>

          <button
            type="button"
            onClick={() => setView('report')}
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              view === 'report'
                ? 'bg-blue-600 text-white'
                : 'bg-white/10 text-slate-100 hover:bg-white/15'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">รายงานประชุมรายเดือน</span>}
          </button>

          <button
            type="button"
            onClick={handleQuickPrintOfficialReport}
            title="พิมพ์รายงานราชการ 16 หมวด PDF เสนอ สสจ. และประชุมประจำเดือน รพ.ดอนพุด"
            className="w-full px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer bg-blue-700/90 hover:bg-blue-600 text-white"
          >
            <Printer className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && (
              <span className="truncate">พิมพ์ PDF ราชการ (16 หมวด)</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setView('settings')}
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              view === 'settings'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Settings2 className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">CSV / HOSxP / เป้าหมาย</span>}
          </button>

          <button
            type="button"
            onClick={() => setView('guide')}
            title="คู่มือแนะนำและนำไปปรับใช้สำหรับโรงพยาบาลอื่น"
            className={`w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
              view === 'guide'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">คู่มือสำหรับ รพ.อื่น</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar (Desktop full / Mobile compact <= 54px) */}
        <header className="no-print sticky top-0 z-30 bg-[#0F294A] text-white border-b border-white/10 px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              ER
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                ER Dashboard · {targets.hospitalName}
              </div>
              <div className="hidden sm:block text-[11px] text-slate-300 truncate">
                ระบบบริหารจัดการห้องฉุกเฉิน ติดตามสถานะอัตโนมัติ · ข้อมูล {currentSummary.thaiMonthShort}
                {selectedDay ? ` วันที่ ${selectedDay}` : ` (${currentSummary.daysInMonth} วัน)`} ·{' '}
                {currentSummary.totalVisits.toLocaleString()} ราย
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleQuickPrintOfficialReport}
              title="พิมพ์รายงานราชการ 16 หมวด PDF เสนอ สสจ. / ประชุมประจำเดือน"
              className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงานราชการ PDF</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-200 font-mono-tabular">
              <Clock className="w-3.5 h-3.5 text-slate-300" />
              <span>{nowClock.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>

            {!authLoading &&
              (user ? (
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-xs text-slate-200 truncate max-w-[140px]">
                    {user.displayName || user.email} ({userRole})
                  </span>
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ออกจากระบบ</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>เข้าสู่ระบบเจ้าหน้าที่</span>
                </button>
              ))}
          </div>
        </header>

        {/* Mobile / Tablet Quick Month-Day Bar */}
        <div className="no-print lg:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2 overflow-x-auto">
          <select
            value={selectedMonth}
            onChange={(e) => handleSelectMonth(e.target.value)}
            aria-label="เลือกเดือน"
            className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 shrink-0"
          >
            {allMonthlySummaries.map((m) => (
              <option key={m.monthKey} value={m.monthKey}>
                {m.thaiMonthShort} ({m.totalVisits.toLocaleString()})
              </option>
            ))}
          </select>

          <select
            value={selectedDay ?? 'all'}
            onChange={(e) =>
              setSelectedDay(e.target.value === 'all' ? null : Number(e.target.value))
            }
            aria-label="เลือกวัน"
            className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 shrink-0"
          >
            <option value="all">ทั้งเดือน</option>
            {Array.from({ length: currentSummary.daysInMonth }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                วันที่ {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              exportSsjExcelWorkbook({
                summary: currentSummary,
                monthVisits: selectedMonthVisits,
                targets,
                selectedDay,
              })
            }
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel สสจ.
          </button>

          <button
            type="button"
            onClick={handleQuickPrintOfficialReport}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงานราชการ PDF
          </button>

          <button
            type="button"
            onClick={() => setView('roster')}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'roster'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 border border-slate-300 text-slate-800'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            ตารางเวรแพทย์/พยาบาล
            {unackDoctorAlertCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono-tabular font-bold">
                {unackDoctorAlertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setView('settings')}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            CSV / HOSxP / เป้าหมาย
          </button>

          <button
            type="button"
            onClick={() => setView('guide')}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-[#0F294A] whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5" />
            คู่มือ รพ.อื่น
          </button>
        </div>

        {/* Viewport Content */}
        <main className="flex-1 p-3 sm:p-4 lg:p-5 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto space-y-4">
          {/* Quick View Mode Strip on Desktop/Tablet for Instant Switching */}
          <div className="no-print hidden sm:flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setView('live')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'live'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                กระดานเรียลไทม์ ({mergedActivePatients.length})
              </button>
              <button
                type="button"
                onClick={() => setView('analytics')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'analytics'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                ตัวชี้วัด ER 16 หมวด
              </button>
              <button
                type="button"
                onClick={() => setView('replay')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'replay'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                ภาพจำลอง ER รายนาที
              </button>
              <button
                type="button"
                onClick={() => setView('roster')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'roster'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                ตารางเวรแพทย์/พยาบาล
                {unackDoctorAlertCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono-tabular font-bold">
                    {unackDoctorAlertCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setView('multimonth')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'multimonth'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                ภาพรวม 12 เดือน
              </button>
              <button
                type="button"
                onClick={() => setView('report')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  view === 'report'
                    ? 'bg-[#0F294A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                รายงานประชุม PDF
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleQuickPrintOfficialReport}
                className="min-h-[38px] px-3 py-1 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์รายงาน PDF (16 หมวด)
              </button>

              <button
                type="button"
                onClick={() =>
                  exportSsjExcelWorkbook({
                    summary: currentSummary,
                    monthVisits: selectedMonthVisits,
                    targets,
                    selectedDay,
                  })
                }
                className="min-h-[38px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                ส่งออก Excel สสจ.
              </button>

              {activeAlertCount > 0 && (
                <button
                  type="button"
                  onClick={() => setView('live')}
                  className="min-h-[38px] px-3 py-1 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-red-100 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                  แจ้งเตือนค้าง/รอเกินเกณฑ์ {activeAlertCount} ราย
                </button>
              )}
            </div>
          </div>

          {view === 'live' && (
            <LivePatientMonitor
              patients={mergedActivePatients}
              targets={targets}
              hosxpStatus={hosxpStatus}
              onSimulateHosxpPush={handleSimulateHosxpPush}
              isPushingHosxp={isPushingHosxp}
              canSyncFirestore={isStaff}
              onSyncSeedToFirestore={handleSyncSeedToFirestore}
              currentShiftDoctor={currentShiftDoctor}
              unackDoctorAlertCount={unackDoctorAlertCount}
              onAlertOnCallDoctor={handleQuickAlertOnCallDoctor}
              onOpenRoster={() => setView('roster')}
              handoverNotes={mergedHandoverNotes}
              canAcknowledgeHandover={isStaff}
              canDeleteHandover={isAdmin}
              defaultHandoverAuthor={user?.displayName || currentShiftDoctor.doctorName}
              onSaveHandoverNote={handleSaveHandoverNote}
              onAcknowledgeHandoverNote={handleAcknowledgeHandoverNote}
              onDeleteHandoverNote={handleDeleteHandoverNote}
              referLogs={mergedReferLogs}
              canUpdateReferLog={isStaff}
              canDeleteReferLog={isAdmin}
              onSaveReferLog={handleSaveReferLog}
              onUpdateReferLogStatus={handleUpdateReferLogStatus}
              onUpdateReferLogNotes={handleUpdateReferLogNotes}
              onDeleteReferLog={handleDeleteReferLog}
              patientFlags={mergedPatientFlags}
              onTogglePatientPin={handleTogglePatientPin}
              onTogglePatientStatusTag={handleTogglePatientStatusTag}
              neuroAssessments={mergedNeuroMap}
              onSaveNeuroAssessment={handleSaveNeuroAssessment}
            />
          )}

          {view === 'analytics' && (
            <div className="space-y-4">
              {/* Row 1: Sec 1 + Sec 2 */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-7">
                  <SectionCard
                    id="sec-1"
                    number={1}
                    title="KPI Summary เทียบเป้าหมาย สธ."
                    subtitle={`${currentSummary.thaiMonthLabel}${selectedDay ? ` · วันที่ ${selectedDay}` : ''}`}
                  >
                    <Section1KpiSummary summary={currentSummary} targets={targets} />
                  </SectionCard>
                </div>
                <div className="xl:col-span-5">
                  <SectionCard
                    id="sec-2"
                    number={2}
                    title="แนวโน้มผู้ป่วยรายเดือน (12 เดือน)"
                  >
                    <Section2MonthlyTrend
                      summaries={allMonthlySummaries}
                      activeMonthKey={selectedMonth}
                      onSelectMonth={handleSelectMonth}
                    />
                  </SectionCard>
                </div>
              </div>

              {/* Row 2: Sec 3 + Sec 4 + Sec 5 + Sec 6 */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-4">
                  <SectionCard
                    id="sec-3"
                    number={3}
                    title="ผู้ป่วยตามช่วงเวลา (24 ชั่วโมง)"
                  >
                    <Section3HourlyChart summary={currentSummary} />
                  </SectionCard>
                </div>
                <div className="xl:col-span-3">
                  <SectionCard id="sec-4" number={4} title="ระดับความเร่งด่วน (Triage)">
                    <Section4TriageBreakdown summary={currentSummary} />
                  </SectionCard>
                </div>
                <div className="xl:col-span-3">
                  <SectionCard id="sec-5" number={5} title="เวลารอพบแพทย์เฉลี่ย (นาที)">
                    <Section5DoctorWait summary={currentSummary} targets={targets} />
                  </SectionCard>
                </div>
                <div className="xl:col-span-2">
                  <SectionCard id="sec-6" number={6} title="รับไว้ / จำหน่าย / ส่งต่อ">
                    <Section6Dispositions
                      summary={currentSummary}
                      onJumpRefer={() => jumpToSection('sec-refer', '6ค')}
                    />
                  </SectionCard>
                </div>
              </div>

              {/* Row 3: Sec 7 Daily + Sec 8 Time in ER */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-8">
                  <SectionCard
                    id="sec-7"
                    number={7}
                    title={`ผู้ป่วยรายวัน · ${currentSummary.thaiMonthShort}`}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() =>
                          exportSsjExcelWorkbook({
                            summary: currentSummary,
                            monthVisits: selectedMonthVisits,
                            targets,
                            selectedDay,
                          })
                        }
                        className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Excel รายวัน สสจ.
                      </button>
                    }
                  >
                    <Section7DailyChart
                      summary={currentSummary}
                      selectedDay={selectedDay}
                      onSelectDay={setSelectedDay}
                    />
                  </SectionCard>
                </div>
                <div className="xl:col-span-4">
                  <SectionCard id="sec-8" number={8} title="ระยะเวลาใน ER (LOS)">
                    <Section8TimeInEr summary={currentSummary} />
                  </SectionCard>
                </div>
              </div>

              {/* Row 3.5: Insurance Rights & Cost Burden Analysis */}
              <SectionCard
                id="sec-insurance"
                number="6ข"
                title="สัดส่วนประเภทสิทธิ์การรักษาและภาระค่าใช้จ่ายผู้ป่วย ER"
                subtitle={`${currentSummary.thaiMonthShort}${selectedDay ? ` · วันที่ ${selectedDay}` : ''} · ประมาณการค่าใช้จ่ายรวม ${currentSummary.totalEstimatedCostThb.toLocaleString()} บาท`}
              >
                <SectionInsuranceRights summary={currentSummary} />
              </SectionCard>

              {/* Row 3.6: Refer Out Destination Hospitals Pie Chart */}
              <SectionCard
                id="sec-refer"
                number="6ค"
                title="สัดส่วนโรงพยาบาลปลายทางที่มีการส่งต่อ (Refer Out)"
                subtitle={`${currentSummary.thaiMonthShort}${selectedDay ? ` · วันที่ ${selectedDay}` : ''} · ส่งต่อรวม ${currentSummary.totalReferOutCount.toLocaleString()} ราย (${currentSummary.referRatePct}% ของผู้ป่วย ER)`}
              >
                <SectionReferDestinations summary={currentSummary} />
              </SectionCard>

              {/* Row 4 (Reference Screenshot Signature 3-Column Row): Sec 9 + Sec 10 + Sec 11 */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <SectionCard id="sec-9" number={9} title="ผู้ป่วยตามประเภทคลินิก">
                  <Section9And10RankedBars
                    items={currentSummary.clinics}
                    barColor="bg-blue-600"
                  />
                </SectionCard>

                <SectionCard id="sec-10" number={10} title="Top 10 การวินิจฉัย (Dx)">
                  <Section9And10RankedBars
                    items={currentSummary.topDiagnoses}
                    barColor="bg-[#0F3D8A]"
                  />
                </SectionCard>

                <SectionCard
                  id="sec-11"
                  number={11}
                  title="Alert & Action ประเด็นที่ต้องติดตาม"
                  variant="red"
                >
                  <Section11Alerts
                    summary={currentSummary}
                    onJumpSection={(id) => jumpToSection(id)}
                  />
                </SectionCard>
              </div>

              {/* Row 4.5: Sec 10ข Trauma & Road Accident Analytics */}
              <SectionCard
                id="sec-trauma"
                number="10ข"
                title="วิเคราะห์อุบัติเหตุจราจร ยานพาหนะ และหมวกกันน็อก (Trauma & Road Accident Analytics)"
                subtitle={`${currentSummary.thaiMonthShort}${selectedDay ? ` · วันที่ ${selectedDay}` : ''} · อุบัติเหตุจราจร ${currentSummary.traumaAnalytics.totalTrafficCases.toLocaleString()} ราย (${currentSummary.traumaAnalytics.pctOfAllVisits}% ของผู้ป่วย ER)`}
              >
                <SectionTraumaRoadAccident
                  summary={currentSummary}
                  dayFilter={selectedDay}
                />
              </SectionCard>

              {/* Row 5: Sec 12 Heatmap */}
              <SectionCard
                id="sec-12"
                number={12}
                title="ความหนาแน่นของ ER"
                subtitle="เฉลี่ยผู้ป่วยต่อชั่วโมง แยกวันในสัปดาห์ ทั้งเดือน (ใช้วางแผนอัตรากำลัง)"
              >
                <Section12Heatmap summary={currentSummary} />
              </SectionCard>

              {/* Row 5.5: Sec 12ข Nurse Triage & Shift Workload Bar Chart */}
              <SectionCard
                id="sec-nurse-workload"
                number="12ข"
                title="ภาระงานพยาบาลและเปรียบเทียบเวรเช้า · บ่าย · ดึก (Workload Distribution)"
                subtitle={`${currentSummary.thaiMonthShort}${selectedDay ? ` · วันที่ ${selectedDay}` : ''} · วิเคราะห์ชั่วโมงเร่งด่วนและวางแผนอัตรากำลังพยาบาล ER`}
              >
                <SectionNurseShiftWorkload
                  summary={currentSummary}
                  monthVisits={selectedMonthVisits}
                  rosters={activeMonthRoster}
                  selectedDay={selectedDay}
                  onOpenRoster={() => setView('roster')}
                />
              </SectionCard>

              {/* Row 6: Sec 13, 14, 15 */}
              <Section13To15QualityGrid summary={currentSummary} targets={targets} />

              {/* Row 7: Sec 16 Interactive Replay */}
              <SectionCard
                id="sec-16"
                number={16}
                title="ภาพจำลองผู้ป่วยใน ER (ตามเวลาจริงและเล่นย้อนหลังทีละนาที)"
              >
                <ErFloorReplay
                  monthVisits={selectedMonthVisits}
                  activePatients={mergedActivePatients}
                  daysInMonth={currentSummary.daysInMonth}
                  selectedDay={selectedDay}
                  thaiMonthShort={currentSummary.thaiMonthShort}
                  targets={targets}
                />
              </SectionCard>
            </div>
          )}

          {view === 'replay' && (
            <SectionCard
              id="sec-16-full"
              number={16}
              title="ภาพจำลองผู้ป่วยในห้องฉุกเฉินตามเวลาจริง และเล่นย้อนหลังทีละนาที"
            >
              <ErFloorReplay
                monthVisits={selectedMonthVisits}
                activePatients={mergedActivePatients}
                daysInMonth={currentSummary.daysInMonth}
                selectedDay={selectedDay}
                thaiMonthShort={currentSummary.thaiMonthShort}
                targets={targets}
              />
            </SectionCard>
          )}

          {view === 'roster' && (
            <ErDutyRoster
              monthKey={selectedMonth}
              summary={currentSummary}
              rosters={activeMonthRoster}
              monthVisits={selectedMonthVisits}
              selectedDay={selectedDay}
              onChangeRosters={handleChangeMonthRoster}
              onSaveRosterToCloud={handleSaveRosterToCloud}
              canPersistCloud={isStaff}
              activePatients={mergedActivePatients}
              targets={targets}
              doctorAlerts={doctorAlerts}
              onSendDoctorAlert={handleSendDoctorAlert}
              onAcknowledgeDoctorAlert={handleAcknowledgeDoctorAlert}
            />
          )}

          {view === 'multimonth' && (
            <MultiMonthOverview
              summaries={allMonthlySummaries}
              targets={targets}
              activeMonthKey={selectedMonth}
              onSelectMonth={(mKey) => {
                handleSelectMonth(mKey);
                setView('analytics');
              }}
            />
          )}

          {view === 'report' && (
            <MonthlyMeetingReport
              summary={currentSummary}
              monthVisits={selectedMonthVisits}
              targets={targets}
              selectedDay={selectedDay}
              activePatientsCount={mergedActivePatients.length}
              autoPrintNonce={officialPrintNonce}
              onConsumeAutoPrint={() => setOfficialPrintNonce(0)}
            />
          )}

          {view === 'settings' && (
            <SettingsAndDataHub
              targets={targets}
              isAdmin={isAdmin}
              isStaff={isStaff}
              onSaveTargets={handleSaveTargets}
              onImportMonthVisits={handleImportMonthVisits}
              hosxpStatus={hosxpStatus}
              onSimulateHosxpPush={handleSimulateHosxpPush}
              isPushingHosxp={isPushingHosxp}
            />
          )}

          {view === 'guide' && (
            <HospitalAdoptionGuide
              targets={targets}
              onOpenSettings={() => setView('settings')}
            />
          )}
        </main>
      </div>

      {/* Mobile & Portrait Tablet Thumb-Zone Fixed Bottom Navigation (<= 15% sticky height cap) */}
      <nav
        aria-label="เมนูหลักมือถือ"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16 pb-safe"
      >
        <button
          type="button"
          onClick={() => setView('live')}
          className={`flex flex-col items-center justify-center min-h-[44px] relative cursor-pointer ${
            view === 'live' ? 'text-[#0F294A] font-bold' : 'text-slate-500'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 whitespace-nowrap">เรียลไทม์</span>
          {activeAlertCount > 0 && (
            <span className="absolute top-1.5 right-3 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono-tabular font-bold leading-tight">
              {activeAlertCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setView('analytics')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
            view === 'analytics' ? 'text-[#0F294A] font-bold' : 'text-slate-500'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 whitespace-nowrap">16 ตัวชี้วัด</span>
        </button>

        <button
          type="button"
          onClick={() => setView('replay')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
            view === 'replay' ? 'text-[#0F294A] font-bold' : 'text-slate-500'
          }`}
        >
          <PlayCircle className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 whitespace-nowrap">ภาพจำลอง</span>
        </button>

        <button
          type="button"
          onClick={() => setView('multimonth')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
            view === 'multimonth' ? 'text-[#0F294A] font-bold' : 'text-slate-500'
          }`}
        >
          <CalendarRange className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 whitespace-nowrap">12 เดือน</span>
        </button>

        <button
          type="button"
          onClick={() => setView('report')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer ${
            view === 'report' ? 'text-[#0F294A] font-bold' : 'text-slate-500'
          }`}
        >
          <FileText className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 whitespace-nowrap">รายงาน PDF</span>
        </button>
      </nav>
    </div>
  );
}
