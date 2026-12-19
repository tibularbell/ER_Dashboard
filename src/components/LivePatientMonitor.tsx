import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ambulance,
  Barcode,
  BedDouble,
  BellRing,
  Brain,
  Check,
  CheckCircle2,
  ClipboardPen,
  Clock,
  Copy,
  Download,
  Eye,
  HeartPulse,
  MapPin,
  Moon,
  Pin,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Siren,
  Stethoscope,
  Sun,
  Tag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ChronicDiseaseTag,
  DailyReferLogEntry,
  ErActivePatient,
  ErTargetConfig,
  HandoverCategory,
  HandoverPriority,
  PatientFlagEntry,
  PatientNeuroAssessment,
  PatientSpecialStatusTag,
  ReferLogStatus,
  ShiftHandoverNote,
  ShiftKey,
} from '../types/er';
import {
  PATIENT_SPECIAL_STATUS_META,
  PATIENT_SPECIAL_STATUS_ORDER,
} from '../utils/patientFlags';
import {
  classifyGcsSeverity,
  evaluatePupilAlert,
  formatGcsBreakdown,
  formatGcsTotalText,
  formatPupilShort,
} from '../utils/gcsNeuro';
import { DailyReferLogModal, SaveReferLogInput } from './DailyReferLogModal';
import { DailyReferLogPanel } from './DailyReferLogPanel';
import { PatientWristbandModal } from './PatientWristbandModal';
import { QuickNeuroModal, SaveNeuroAssessmentInput } from './QuickNeuroModal';
import { ReferSummaryModal } from './ReferSummaryModal';
import { ShiftHandoverModal } from './ShiftHandoverModal';
import { ShiftHandoverPanel } from './ShiftHandoverPanel';
import { TriageBadge, TriageLegendBar } from './TriageBadge';
import {
  getAudioContextState,
  playErAlertTone,
  triggerEmergencyVibration,
  unlockAudioContext,
} from '../utils/audioAlert';
import { exportActiveQueueCsv } from '../utils/csvHelper';
import {
  ActivePatientAlertEvaluation,
  evaluateActivePatientStatus,
} from '../utils/erAnalytics';
import {
  buildReferSummaryText,
  copyTextToClipboard,
} from '../utils/referSummary';
import {
  CHRONIC_DISEASE_META,
  CHRONIC_DISEASE_ORDER,
  formatChronicTagsThai,
  getPatientChronicTags,
} from '../utils/chronicDisease';
import {
  ER_WORK_ZONE_META,
  ER_WORK_ZONE_ORDER,
  ErWorkZoneFilterKey,
  getPrimaryClinicalZoneKey,
  isPediatricPatient,
  matchesWorkZoneFilter,
  matchesZoneSearchQuery,
} from '../utils/erZones';

interface LivePatientMonitorProps {
  patients: ErActivePatient[];
  targets: ErTargetConfig;
  hosxpStatus: {
    lastSyncIso: string | null;
    keyConfigured: boolean;
    streamConnected: boolean;
  };
  onSimulateHosxpPush: () => Promise<void>;
  isPushingHosxp: boolean;
  canSyncFirestore: boolean;
  onSyncSeedToFirestore: () => Promise<void>;
  currentShiftDoctor?: {
    doctorName: string;
    backupDoctorName: string;
    shiftLabel: string;
    timeRange: string;
    ext: string;
  };
  unackDoctorAlertCount?: number;
  onAlertOnCallDoctor?: () => void;
  onOpenRoster?: () => void;
  handoverNotes?: ShiftHandoverNote[];
  canAcknowledgeHandover?: boolean;
  canDeleteHandover?: boolean;
  defaultHandoverAuthor?: string;
  onSaveHandoverNote?: (params: {
    shiftKey: ShiftKey;
    priority: HandoverPriority;
    category: HandoverCategory;
    patientQueueCode: string;
    message: string;
    authorName: string;
    authorRole: 'แพทย์' | 'พยาบาล' | 'จนท.ER';
  }) => Promise<void>;
  onAcknowledgeHandoverNote?: (noteId: string) => void;
  onDeleteHandoverNote?: (noteId: string) => void;
  referLogs?: DailyReferLogEntry[];
  canUpdateReferLog?: boolean;
  canDeleteReferLog?: boolean;
  onSaveReferLog?: (params: SaveReferLogInput) => Promise<void>;
  onUpdateReferLogStatus?: (logId: string, status: ReferLogStatus) => void;
  onUpdateReferLogNotes?: (logId: string, notes: string) => void;
  onDeleteReferLog?: (logId: string) => void;
  patientFlags?: Record<string, PatientFlagEntry>;
  onTogglePatientPin?: (patientId: string) => void;
  onTogglePatientStatusTag?: (patientId: string, tag: PatientSpecialStatusTag) => void;
  neuroAssessments?: Record<string, PatientNeuroAssessment>;
  onSaveNeuroAssessment?: (input: SaveNeuroAssessmentInput) => void;
}

function formatDurationThai(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} น.`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h} ชม. ${m} น.`;
}

function GlowingT1PulseIcon({
  size = 'md',
  calm = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  calm?: boolean;
}) {
  const wrapClass =
    size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : size === 'sm'
        ? 'w-7 h-7 rounded-lg'
        : 'w-9 h-9 rounded-lg';
  const iconClass =
    size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${wrapClass} ${
        calm
          ? 'bg-red-800/90 border border-red-400/70'
          : 'bg-red-700 border border-red-200/80 shadow-[0_0_14px_rgba(239,68,68,0.85)]'
      }`}
      aria-hidden="true"
    >
      {!calm && (
        <>
          <span className="t1-pulse-ring absolute inset-0 rounded-[inherit] border-2 border-red-400/90 pointer-events-none" />
          <span className="t1-pulse-ring-delayed absolute inset-0 rounded-[inherit] border-2 border-amber-300/75 pointer-events-none" />
        </>
      )}
      <HeartPulse
        className={`relative z-10 text-white ${iconClass} ${calm ? 'opacity-90' : 't1-heart-glow'}`}
        strokeWidth={2.6}
      />
    </span>
  );
}

function T1EcgWaveform({
  calm = false,
  className = '',
  strokeColor = '#FCA5A5',
}: {
  calm?: boolean;
  className?: string;
  strokeColor?: string;
}) {
  return (
    <svg
      viewBox="0 0 220 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    >
      <path
        d="M0 13 H220"
        stroke={strokeColor}
        strokeOpacity="0.22"
        strokeWidth="1"
        fill="none"
      />
      <path
        d="M0 13 H34 L42 10 L48 13 H60 L66 17 L73 3 L81 21 L88 13 H104 L112 9 L120 13 H152 L160 10 L166 13 H178 L184 17 L191 4 L199 20 L206 13 H220"
        fill="none"
        stroke={strokeColor}
        strokeWidth={calm ? 1.8 : 2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={calm ? 't1-ecg-line t1-ecg-line-calm' : 't1-ecg-line'}
      />
    </svg>
  );
}

export function LivePatientMonitor({
  patients,
  targets,
  hosxpStatus,
  onSimulateHosxpPush,
  isPushingHosxp,
  canSyncFirestore,
  onSyncSeedToFirestore,
  currentShiftDoctor,
  unackDoctorAlertCount = 0,
  onAlertOnCallDoctor,
  onOpenRoster,
  handoverNotes = [],
  canAcknowledgeHandover = false,
  canDeleteHandover = false,
  defaultHandoverAuthor = '',
  onSaveHandoverNote,
  onAcknowledgeHandoverNote,
  onDeleteHandoverNote,
  referLogs = [],
  canUpdateReferLog = false,
  canDeleteReferLog = false,
  onSaveReferLog,
  onUpdateReferLogStatus,
  onUpdateReferLogNotes,
  onDeleteReferLog,
  patientFlags = {},
  onTogglePatientPin,
  onTogglePatientStatusTag,
  neuroAssessments = {},
  onSaveNeuroAssessment,
}: LivePatientMonitorProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filterMode, setFilterMode] = useState<'all' | 't1' | 'alerts' | 'waiting' | 't12'>('all');
  const [zoneFilter, setZoneFilter] = useState<ErWorkZoneFilterKey>('all');
  const [chronicFilter, setChronicFilter] = useState<'all' | 'ncds' | ChronicDiseaseTag>('all');
  const [flagFilter, setFlagFilter] = useState<'all' | 'pinned' | PatientSpecialStatusTag>('all');
  const [editingTagsPatientId, setEditingTagsPatientId] = useState<string | null>(null);
  const [neuroModalPatient, setNeuroModalPatient] = useState<ErActivePatient | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEval, setSelectedEval] = useState<ActivePatientAlertEvaluation | null>(null);
  const [wristbandOpen, setWristbandOpen] = useState(false);
  const [wristbandPatient, setWristbandPatient] = useState<ErActivePatient | null>(null);
  const [referModalEval, setReferModalEval] = useState<ActivePatientAlertEvaluation | null>(null);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [handoverPatientCode, setHandoverPatientCode] = useState('');
  const [referLogModalOpen, setReferLogModalOpen] = useState(false);
  const [referLogPatient, setReferLogPatient] = useState<ErActivePatient | null>(null);
  const [copiedPatientId, setCopiedPatientId] = useState<string | null>(null);
  const [lowLightMode, setLowLightMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('donphut_er_lowlight_board') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_lowlight_board', String(lowLightMode));
    } catch {
      // Ignore storage quota issues
    }
  }, [lowLightMode]);

  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('donphut_er_audio_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(
    () => getAudioContextState() === 'running',
  );
  const [acknowledgedKeys, setAcknowledgedKeys] = useState<Set<string>>(() => new Set());
  const [t1CountdownSec, setT1CountdownSec] = useState<number>(15);
  const [newT1ArrivalIds, setNewT1ArrivalIds] = useState<Set<string>>(() => new Set());
  const seenT1IdsRef = useRef<Set<string>>(new Set());
  const t1InitializedRef = useRef(false);
  const lastAlertedRef = useRef<Map<string, number>>(new Map());
  const baseTitleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!copiedPatientId) return;
    const t = setTimeout(() => setCopiedPatientId(null), 2200);
    return () => clearTimeout(t);
  }, [copiedPatientId]);

  const handleQuickCopyRefer = async (evalItem: ActivePatientAlertEvaluation) => {
    const text = buildReferSummaryText({
      evalItem,
      targets,
      doctorName: currentShiftDoctor?.doctorName ?? '',
      doctorExt: currentShiftDoctor?.ext ?? '',
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedPatientId(evalItem.patient.id);
    } else {
      // Fallback: open modal so user can select & copy manually
      setReferModalEval(evalItem);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('donphut_er_audio_enabled', String(audioEnabled));
    } catch {
      // Ignore storage quota issues
    }
  }, [audioEnabled]);

  useEffect(() => {
    if (!audioEnabled || audioUnlocked) return;
    const handleUnlock = async () => {
      const ok = await unlockAudioContext();
      if (ok) {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [audioEnabled, audioUnlocked]);

  const evaluated = useMemo(() => {
    return patients
      .filter((p) => !p.isArchived)
      .map((p) => evaluateActivePatientStatus(p, nowMs, targets))
      .sort((a, b) => {
        const rank = { critical: 0, warning: 1, nominal: 2 };
        if (rank[a.alertLevel] !== rank[b.alertLevel]) {
          return rank[a.alertLevel] - rank[b.alertLevel];
        }
        if (a.patient.triageLevel !== b.patient.triageLevel) {
          return a.patient.triageLevel - b.patient.triageLevel;
        }
        return b.losMin - a.losMin;
      });
  }, [patients, nowMs, targets]);

  const counts = useMemo(() => {
    const critical = evaluated.filter((e) => e.alertLevel === 'critical').length;
    const warning = evaluated.filter((e) => e.alertLevel === 'warning').length;
    const waiting = evaluated.filter(
      (e) => e.patient.stage === 'รอคัดกรอง' || e.patient.stage === 'รอพบแพทย์',
    ).length;
    const t1 = evaluated.filter((e) => e.patient.triageLevel === 1).length;
    const t12 = evaluated.filter((e) => e.patient.triageLevel <= 2).length;
    return { total: evaluated.length, critical, warning, waiting, t1, t12 };
  }, [evaluated]);

  const chronicTagsMap = useMemo(() => {
    const map = new Map<string, ChronicDiseaseTag[]>();
    for (const item of evaluated) {
      map.set(item.patient.id, getPatientChronicTags(item.patient));
    }
    return map;
  }, [evaluated]);

  const chronicCounts = useMemo(() => {
    const byTag: Record<ChronicDiseaseTag, number> = {
      DM: 0,
      HT: 0,
      CVD: 0,
      CKD: 0,
      COPD_Asthma: 0,
      Stroke: 0,
    };
    let ncds = 0;
    for (const item of evaluated) {
      const tags = chronicTagsMap.get(item.patient.id) ?? [];
      if (tags.length > 0) ncds += 1;
      for (const t of tags) {
        byTag[t] += 1;
      }
    }
    return { ncds, byTag };
  }, [evaluated, chronicTagsMap]);

  const zoneCounts = useMemo(() => {
    const countsByZone: Record<Exclude<ErWorkZoneFilterKey, 'all'>, number> = {
      trauma_ry: 0,
      red_resus: 0,
      yellow_acute: 0,
      observation: 0,
      green_general: 0,
      pediatric: 0,
      triage: 0,
    };
    for (const item of evaluated) {
      for (const zk of ER_WORK_ZONE_ORDER) {
        if (matchesWorkZoneFilter(item.patient, zk)) {
          countsByZone[zk] += 1;
        }
      }
    }
    return countsByZone;
  }, [evaluated]);

  const flagCounts = useMemo(() => {
    let pinned = 0;
    const byTag: Record<PatientSpecialStatusTag, number> = {
      รอผลแล็บ: 0,
      รอเอ็กซเรย์: 0,
      'เตรียม admit': 0,
      'รอประสาน Refer': 0,
      สังเกตอาการใกล้ชิด: 0,
      รอปรึกษาแพทย์เฉพาะทาง: 0,
    };
    for (const item of evaluated) {
      const f = patientFlags[item.patient.id];
      if (!f) continue;
      if (f.pinned) pinned += 1;
      for (const t of f.statusTags) {
        if (t in byTag) byTag[t] += 1;
      }
    }
    return { pinned, byTag };
  }, [evaluated, patientFlags]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluated
      .filter((item) => {
        if (filterMode === 't1' && item.patient.triageLevel !== 1) return false;
        if (filterMode === 'alerts' && item.alertLevel === 'nominal') return false;
        if (
          filterMode === 'waiting' &&
          item.patient.stage !== 'รอคัดกรอง' &&
          item.patient.stage !== 'รอพบแพทย์'
        ) {
          return false;
        }
        if (filterMode === 't12' && item.patient.triageLevel > 2) return false;
        if (!matchesWorkZoneFilter(item.patient, zoneFilter)) return false;

        const flag = patientFlags[item.patient.id];
        const statusTags = flag?.statusTags ?? [];
        if (flagFilter === 'pinned' && !flag?.pinned) return false;
        if (
          flagFilter !== 'all' &&
          flagFilter !== 'pinned' &&
          !statusTags.includes(flagFilter)
        ) {
          return false;
        }

        const tags = chronicTagsMap.get(item.patient.id) ?? [];
        if (chronicFilter === 'ncds' && tags.length === 0) return false;
        if (
          chronicFilter !== 'all' &&
          chronicFilter !== 'ncds' &&
          !tags.includes(chronicFilter)
        ) {
          return false;
        }

        if (!q) return true;
        const matchesChronic =
          (tags.length > 0 && (q.includes('ncd') || q.includes('โรคเรื้อรัง'))) ||
          tags.some((t) => {
            const meta = CHRONIC_DISEASE_META[t];
            return (
              meta.shortLabel.toLowerCase().includes(q) ||
              meta.fullLabel.toLowerCase().includes(q) ||
              meta.filterLabel.toLowerCase().includes(q)
            );
          });
        const matchesSpecialStatus =
          (flag?.pinned && q.includes('ปักหมุด')) ||
          statusTags.some((st) => st.toLowerCase().includes(q));

        return (
          item.patient.queueCode.toLowerCase().includes(q) ||
          item.patient.maskedLabel.toLowerCase().includes(q) ||
          item.patient.bedLabel.toLowerCase().includes(q) ||
          item.patient.chiefComplaint.toLowerCase().includes(q) ||
          item.patient.clinic.toLowerCase().includes(q) ||
          matchesZoneSearchQuery(item.patient, q) ||
          matchesChronic ||
          matchesSpecialStatus
        );
      })
      .sort((a, b) => {
        const aPinned = patientFlags[a.patient.id]?.pinned ? 1 : 0;
        const bPinned = patientFlags[b.patient.id]?.pinned ? 1 : 0;
        return bPinned - aPinned;
      });
  }, [evaluated, filterMode, zoneFilter, flagFilter, chronicFilter, searchQuery, chronicTagsMap, patientFlags]);

  const occupancyPct = Math.round(
    (counts.total / Math.max(1, targets.erBedCapacity)) * 100,
  );

  // Separate Triage 1 (Resuscitation / Code Red) from Wait-Exceeded alerts
  const triage1Cases = useMemo(() => {
    return evaluated
      .filter((item) => item.patient.triageLevel === 1)
      .map((item) => ({
        evalItem: item,
        alertKey: `${item.patient.id}:T1`,
      }));
  }, [evaluated]);

  const unackTriage1Cases = useMemo(
    () => triage1Cases.filter((u) => !acknowledgedKeys.has(u.alertKey)),
    [triage1Cases, acknowledgedKeys],
  );

  const waitOnlyCases = useMemo(() => {
    return evaluated
      .filter((item) => item.patient.triageLevel !== 1 && item.waitExceeded)
      .map((item) => ({
        evalItem: item,
        alertKey: `${item.patient.id}:WAIT`,
      }));
  }, [evaluated]);

  const unackWaitCases = useMemo(
    () => waitOnlyCases.filter((u) => !acknowledgedKeys.has(u.alertKey)),
    [waitOnlyCases, acknowledgedKeys],
  );

  const T1_REPEAT_INTERVAL_MS = 15_000;
  const WAIT_REMINDER_INTERVAL_MS = 180_000;

  // Immediate trigger when a new unacknowledged T1 or wait-exceeded case appears
  useEffect(() => {
    if (!audioEnabled || !audioUnlocked) return;
    if (unackTriage1Cases.length === 0 && unackWaitCases.length === 0) return;

    const now = Date.now();
    let shouldTriggerT1 = false;
    let shouldTriggerWait = false;

    for (const u of unackTriage1Cases) {
      const lastTs = lastAlertedRef.current.get(u.alertKey) ?? 0;
      if (now - lastTs >= T1_REPEAT_INTERVAL_MS) {
        shouldTriggerT1 = true;
        lastAlertedRef.current.set(u.alertKey, now);
      }
    }

    for (const u of unackWaitCases) {
      const lastTs = lastAlertedRef.current.get(u.alertKey) ?? 0;
      if (now - lastTs >= WAIT_REMINDER_INTERVAL_MS) {
        shouldTriggerWait = true;
        lastAlertedRef.current.set(u.alertKey, now);
      }
    }

    if (shouldTriggerT1) {
      void playErAlertTone('triage1');
      triggerEmergencyVibration();
      setT1CountdownSec(T1_REPEAT_INTERVAL_MS / 1000);
    } else if (shouldTriggerWait) {
      void playErAlertTone('wait_exceeded');
    }
  }, [audioEnabled, audioUnlocked, unackTriage1Cases, unackWaitCases]);

  // Detect brand-new incoming Triage 1 cases and spotlight them with a 15s burst animation
  useEffect(() => {
    const currentIds = new Set(triage1Cases.map((u) => u.evalItem.patient.id));

    if (!t1InitializedRef.current) {
      seenT1IdsRef.current = currentIds;
      t1InitializedRef.current = true;
      return;
    }

    const arrived: string[] = [];
    for (const id of currentIds) {
      if (!seenT1IdsRef.current.has(id)) {
        arrived.push(id);
        seenT1IdsRef.current.add(id);
      }
    }

    // Prune discharged/resolved T1 IDs so re-admissions can trigger again
    for (const prevId of Array.from(seenT1IdsRef.current)) {
      if (!currentIds.has(prevId)) {
        seenT1IdsRef.current.delete(prevId);
      }
    }

    if (arrived.length === 0) return;

    setNewT1ArrivalIds((prev) => {
      const next = new Set(prev);
      for (const id of arrived) next.add(id);
      return next;
    });

    const timer = setTimeout(() => {
      setNewT1ArrivalIds((prev) => {
        const next = new Set(prev);
        for (const id of arrived) next.delete(id);
        return next;
      });
    }, 15_000);

    return () => clearTimeout(timer);
  }, [triage1Cases]);

  // Continuous 1-second tick for repeating Triage 1 alarm countdown while unacknowledged
  useEffect(() => {
    if (!audioEnabled || !audioUnlocked || unackTriage1Cases.length === 0) {
      setT1CountdownSec(T1_REPEAT_INTERVAL_MS / 1000);
      return;
    }

    const tick = setInterval(() => {
      setT1CountdownSec((prev) => {
        if (prev <= 1) {
          const now = Date.now();
          for (const u of unackTriage1Cases) {
            lastAlertedRef.current.set(u.alertKey, now);
          }
          void playErAlertTone('triage1');
          triggerEmergencyVibration();
          return T1_REPEAT_INTERVAL_MS / 1000;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(tick);
  }, [audioEnabled, audioUnlocked, unackTriage1Cases]);

  // Flash browser tab title whenever unacknowledged Triage 1 cases exist
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title;
    }

    if (unackTriage1Cases.length === 0) {
      document.title = baseTitleRef.current;
      return;
    }

    let toggle = false;
    const base = baseTitleRef.current;
    const count = unackTriage1Cases.length;
    const timer = setInterval(() => {
      toggle = !toggle;
      document.title = toggle
        ? `🚨 T1 วิกฤต (${count} ราย)! — ห้องฉุกเฉิน`
        : `⚠️ ต้องดูแลทันที (${count}) · ${base}`;
    }, 900);

    return () => {
      clearInterval(timer);
      if (baseTitleRef.current !== null) {
        document.title = baseTitleRef.current;
      }
    };
  }, [unackTriage1Cases.length]);

  const handleToggleAudio = async () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    if (next) {
      const ok = await unlockAudioContext();
      setAudioUnlocked(ok);
      if (ok) {
        await playErAlertTone(unackTriage1Cases.length > 0 ? 'triage1' : 'wait_exceeded');
        if (unackTriage1Cases.length > 0) {
          triggerEmergencyVibration();
          setT1CountdownSec(T1_REPEAT_INTERVAL_MS / 1000);
        }
      }
    }
  };

  const handleUnlockAudioNow = async () => {
    setAudioEnabled(true);
    const ok = await unlockAudioContext();
    setAudioUnlocked(ok);
    if (ok && unackTriage1Cases.length > 0) {
      await playErAlertTone('triage1');
      triggerEmergencyVibration();
      setT1CountdownSec(T1_REPEAT_INTERVAL_MS / 1000);
    }
  };

  const handleTestAudio = async () => {
    const ok = await playErAlertTone('triage1');
    setAudioUnlocked(ok);
    triggerEmergencyVibration();
  };

  const handleAcknowledgeTriage1 = (patientId: string) => {
    const key = `${patientId}:T1`;
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const handleAcknowledgeAllTriage1 = () => {
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev);
      for (const u of triage1Cases) {
        next.add(u.alertKey);
      }
      return next;
    });
  };

  const handleRearmTriage1Alerts = () => {
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev);
      for (const u of triage1Cases) {
        next.delete(u.alertKey);
        lastAlertedRef.current.delete(u.alertKey);
      }
      return next;
    });
    setT1CountdownSec(T1_REPEAT_INTERVAL_MS / 1000);
  };

  const handleAcknowledgeAllWait = () => {
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev);
      for (const u of waitOnlyCases) {
        next.add(u.alertKey);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Emergency Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                ติดตามสถานะผู้ป่วย ER อัตโนมัติแบบเรียลไทม์
              </h2>
              {hosxpStatus.streamConnected && (
                <span
                  className="inline-block w-2 h-2 rounded-full bg-emerald-500"
                  title="เชื่อมต่อสตรีมข้อมูลสด"
                />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โหมดเฝ้าระวังอัตโนมัติ (ดูข้อมูลอย่างเดียว) · อัปเดตเวลารอและแจ้งเตือนเกินเกณฑ์ สธ. ทุก 15 วินาที
              {hosxpStatus.lastSyncIso
                ? ` · ซิงค์ HOSxP ล่าสุด ${new Date(hosxpStatus.lastSyncIso).toLocaleTimeString('th-TH')}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAudio}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                audioEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
              <span>เสียงเตือน: {audioEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>
            <button
              type="button"
              onClick={handleTestAudio}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-900 text-xs font-semibold hover:bg-red-100 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Siren className="w-3.5 h-3.5 text-red-700" />
              ทดสอบเสียง T1
            </button>
            <button
              type="button"
              onClick={onSimulateHosxpPush}
              disabled={isPushingHosxp}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPushingHosxp ? 'animate-spin' : ''}`} />
              จำลองรับข้อมูล HOSxP
            </button>
            {canSyncFirestore && (
              <button
                type="button"
                onClick={onSyncSeedToFirestore}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ซิงค์คิวขึ้นฐานข้อมูลกลาง
              </button>
            )}
            {onSaveHandoverNote && (
              <button
                type="button"
                onClick={() => {
                  setHandoverPatientCode('');
                  setHandoverModalOpen(true);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-amber-500 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardPen className="w-4 h-4" />
                <span>บันทึกส่งเวร (Handover)</span>
                {handoverNotes.filter((n) => !n.acknowledged).length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-700 text-white text-[10px] font-mono-tabular font-bold">
                    {handoverNotes.filter((n) => !n.acknowledged).length}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWristbandPatient(filtered[0]?.patient ?? patients[0] ?? null);
                setWristbandOpen(true);
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-blue-700 bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Barcode className="w-4 h-4" />
              พิมพ์สติ๊กเกอร์สายรัดข้อมือ
            </button>
            <button
              type="button"
              onClick={() => exportActiveQueueCsv(filtered)}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>
          </div>
        </div>

        {/* Dedicated High-Visibility Flashing Emergency Banner for Triage 1 */}
        {triage1Cases.length > 0 && unackTriage1Cases.length > 0 && (
          <div
            role="alert"
            aria-live="assertive"
            className="relative overflow-hidden mt-3 p-4 rounded-xl border-2 text-white t1-banner-flash flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            {/* Telemetry Light-Sweep Sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent t1-shimmer-sweep"
            />

            <div className="relative z-10 flex items-start gap-3 min-w-0">
              <GlowingT1PulseIcon size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-base font-black tracking-tight">
                    แจ้งเตือนวิกฤตฉุกเฉินขั้นสูงสุด · Triage 1 ({unackTriage1Cases.length} ราย)
                  </span>
                  {unackTriage1Cases.some((u) =>
                    newT1ArrivalIds.has(u.evalItem.patient.id),
                  ) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-300 text-slate-950 text-[11px] font-black whitespace-nowrap shadow-xs">
                      เคสใหม่เข้ามา!
                    </span>
                  )}
                  <T1EcgWaveform
                    strokeColor="#FEF08A"
                    className="hidden sm:block w-24 h-5 shrink-0"
                  />
                  {audioEnabled && audioUnlocked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/30 text-amber-200 text-[11px] font-bold font-mono-tabular whitespace-nowrap">
                      <Volume2 className="w-3 h-3" />
                      เตือนซ้ำใน {t1CountdownSec} วิ
                    </span>
                  )}
                  {!audioEnabled && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/35 text-red-100 text-[11px] font-bold whitespace-nowrap">
                      <VolumeX className="w-3 h-3" />
                      เสียงถูกปิดอยู่
                    </span>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-red-50 font-medium mt-1">
                  {unackTriage1Cases
                    .slice(0, 3)
                    .map(
                      (u) =>
                        `${u.evalItem.patient.queueCode} · ${u.evalItem.patient.bedLabel} (${u.evalItem.patient.chiefComplaint})`,
                    )
                    .join('  |  ')}
                  {unackTriage1Cases.length > 3 &&
                    `  และอีก ${unackTriage1Cases.length - 3} ราย`}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
              {(!audioEnabled || !audioUnlocked) && (
                <button
                  type="button"
                  onClick={handleUnlockAudioNow}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-300 hover:bg-amber-200 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
                >
                  <Volume2 className="w-4 h-4" />
                  เปิดเสียงเตือน T1 ทันที
                </button>
              )}
              <button
                type="button"
                onClick={() => setFilterMode(filterMode === 't1' ? 'all' : 't1')}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/50 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Siren className="w-4 h-4" />
                {filterMode === 't1' ? 'แสดงทุกเคส' : `ดูเฉพาะ T1 (${triage1Cases.length})`}
              </button>
              <button
                type="button"
                onClick={handleAcknowledgeAllTriage1}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-white hover:bg-red-50 text-red-900 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-md"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                รับทราบ T1 ทั้งหมด (หยุดเสียง)
              </button>
            </div>
          </div>
        )}

        {/* Persistent Calm Strip when Triage 1 cases remain active after acknowledgement */}
        {triage1Cases.length > 0 && unackTriage1Cases.length === 0 && (
          <div className="mt-3 p-3 rounded-lg bg-red-950 text-white border border-red-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-red-400 shrink-0 mt-1 sm:mt-0 animate-pulse" />
              <div>
                <span className="font-bold">
                  เฝ้าระวังเคสวิกฤต Triage 1 ต่อเนื่อง ({triage1Cases.length} ราย · รับทราบครบแล้ว):
                </span>{' '}
                <span className="text-red-100">
                  {triage1Cases
                    .slice(0, 3)
                    .map((u) => `${u.evalItem.patient.queueCode} (${u.evalItem.patient.bedLabel})`)
                    .join(' · ')}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setFilterMode(filterMode === 't1' ? 'all' : 't1')}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                {filterMode === 't1' ? 'แสดงทุกเคส' : `ดูเฉพาะ T1 (${triage1Cases.length})`}
              </button>
              <button
                type="button"
                onClick={handleRearmTriage1Alerts}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-red-700 hover:bg-red-600 border border-red-400 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                เปิดแจ้งเตือนซ้ำ
              </button>
            </div>
          </div>
        )}

        {/* Active Audio Alert Banner for Wait-Exceeded (Non-T1) */}
        {waitOnlyCases.length > 0 && (
          <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-950">
              <BellRing className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-bold">
                  แจ้งเตือนรอพบแพทย์เกินเกณฑ์ ({waitOnlyCases.length} ราย):
                </span>{' '}
                {waitOnlyCases
                  .slice(0, 3)
                  .map(
                    (u) =>
                      `${u.evalItem.patient.queueCode} (T${u.evalItem.patient.triageLevel} · ${u.evalItem.patient.bedLabel})`,
                  )
                  .join(' · ')}
                {waitOnlyCases.length > 3 && ` และอีก ${waitOnlyCases.length - 3} ราย`}
                {audioEnabled && !audioUnlocked && unackTriage1Cases.length === 0 && (
                  <span className="block sm:inline sm:ml-2 text-amber-800 font-medium">
                    · แตะหน้าจอหรือกด &ldquo;ทดสอบเสียง T1&rdquo; เพื่อปลดล็อกเสียงเตือนบนเบราว์เซอร์
                  </span>
                )}
              </div>
            </div>

            {unackWaitCases.length > 0 && (
              <button
                type="button"
                onClick={handleAcknowledgeAllWait}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                รับทราบ ({unackWaitCases.length})
              </button>
            )}
          </div>
        )}

        {/* Current On-Duty ER Doctor Bar & Instant Doctor Page */}
        {currentShiftDoctor && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-700">
              <Stethoscope className="w-4 h-4 text-[#0F294A] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-bold text-slate-900">
                  แพทย์เวร ER ขณะนี้ ({currentShiftDoctor.shiftLabel} {currentShiftDoctor.timeRange}):
                </span>{' '}
                <span className="font-semibold text-[#0F294A]">
                  {currentShiftDoctor.doctorName}
                </span>{' '}
                <span className="font-mono-tabular text-slate-500">
                  · ต่อ {currentShiftDoctor.ext}
                </span>{' '}
                <span className="text-slate-500">
                  · เวรเสริม On-Call: {currentShiftDoctor.backupDoctorName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAlertOnCallDoctor && (
                <button
                  type="button"
                  onClick={onAlertOnCallDoctor}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  แจ้งเตือนแพทย์เวรทันที
                  {unackDoctorAlertCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white text-red-700 text-[10px] font-mono-tabular font-bold">
                      {unackDoctorAlertCount}
                    </span>
                  )}
                </button>
              )}
              {onOpenRoster && (
                <button
                  type="button"
                  onClick={onOpenRoster}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  ตารางเวร ER ประจำเดือน
                </button>
              )}
            </div>
          </div>
        )}

        {/* 4 Key KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">ผู้ป่วยคงค้างใน ER</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
                {counts.total}
              </span>
              <span className="text-xs font-medium text-slate-600 font-mono-tabular">
                {occupancyPct}% ของ {targets.erBedCapacity} เตียง
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-red-50/70 border border-red-200">
            <div className="text-xs text-red-700 font-medium">แจ้งเตือนเร่งด่วน (เกินเกณฑ์)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-red-700 font-mono-tabular">
                {counts.critical}
              </span>
              <span className="text-xs text-red-700">
                {counts.critical > 0 ? 'ต้องดูแลทันที' : 'ปกติ'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
            <div className="text-xs text-amber-800 font-medium">เฝ้าระวัง / รอพบแพทย์</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-amber-800 font-mono-tabular">
                {counts.warning}
              </span>
              <span className="text-xs text-amber-800 font-mono-tabular">
                รอแพทย์ {counts.waiting} ราย
              </span>
            </div>
          </div>

          <div
            className={`relative overflow-hidden p-3 rounded-lg border transition-colors ${
              unackTriage1Cases.length > 0
                ? 't1-kpi-flash border-2 shadow-[0_0_20px_rgba(220,38,38,0.35)]'
                : counts.t1 > 0
                  ? 'bg-red-50/90 border-red-400'
                  : 'bg-slate-50 border-slate-200/80'
            } ${
              unackTriage1Cases.some((u) =>
                newT1ArrivalIds.has(u.evalItem.patient.id),
              )
                ? 't1-new-arrival-card'
                : ''
            }`}
          >
            {unackTriage1Cases.length > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-red-300/35 to-transparent t1-shimmer-sweep"
              />
            )}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div
                  className={`text-xs font-medium flex items-center gap-1.5 ${
                    counts.t1 > 0 ? 'text-red-900 font-bold' : 'text-slate-500'
                  }`}
                >
                  <span className="truncate">เคสวิกฤตและฉุกเฉิน (T1–T2)</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-bold font-mono-tabular ${
                      counts.t1 > 0 ? 'text-red-900' : 'text-slate-900'
                    }`}
                  >
                    {counts.t12}
                  </span>
                  {counts.t1 > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-red-700 font-mono-tabular whitespace-nowrap">
                      T1: {counts.t1}
                    </span>
                  )}
                </div>
              </div>

              {counts.t1 > 0 && (
                <GlowingT1PulseIcon
                  size="md"
                  calm={unackTriage1Cases.length === 0}
                />
              )}
            </div>

            <div className="relative z-10 mt-1 flex items-center justify-between gap-2">
              <span
                className={`text-xs font-semibold truncate ${
                  unackTriage1Cases.length > 0
                    ? 'text-red-800 font-extrabold'
                    : counts.t1 > 0
                      ? 'text-red-700'
                      : 'text-slate-600'
                }`}
              >
                {unackTriage1Cases.length > 0
                  ? 'T1 ต้องดูแลทันที!'
                  : counts.t1 > 0
                    ? 'เฝ้าระวัง T1 ต่อเนื่อง'
                    : 'ติดตามใกล้ชิด'}
              </span>
              {counts.t1 > 0 && (
                <T1EcgWaveform
                  calm={unackTriage1Cases.length === 0}
                  strokeColor={unackTriage1Cases.length > 0 ? '#DC2626' : '#B91C1C'}
                  className="w-20 h-4 shrink-0"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar (Touch Friendly >= 44px) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('t1')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 't1'
                  ? 'bg-red-700 text-white shadow-sm'
                  : unackTriage1Cases.length > 0
                    ? 'bg-red-100 text-red-900 border border-red-400 hover:bg-red-200'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {unackTriage1Cases.length > 0 && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-85" />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      filterMode === 't1' ? 'bg-white' : 'bg-red-700'
                    }`}
                  />
                </span>
              )}
              <span>Triage 1 ({counts.t1})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('alerts')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'alerts'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              เกินเกณฑ์ ({counts.critical + counts.warning})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('waiting')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'waiting'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รอพบแพทย์ ({counts.waiting})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('t12')}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 't12'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Triage 1–2 ({counts.t12})
            </button>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาคิว, เตียง, โซน, อาการ, คลินิก, โรคประจำตัว..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* ER Clinical Work Zone Filter Bar */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#0F294A]" />
            <span>โซนห้องฉุกเฉิน:</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
            <button
              type="button"
              onClick={() => setZoneFilter('all')}
              className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                zoneFilter === 'all'
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              ทุกโซน <span className="font-mono-tabular">({counts.total})</span>
            </button>

            {ER_WORK_ZONE_ORDER.map((zk) => {
              const meta = ER_WORK_ZONE_META[zk];
              const count = zoneCounts[zk];
              const isActive = zoneFilter === zk;
              return (
                <button
                  key={zk}
                  type="button"
                  onClick={() => setZoneFilter(isActive ? 'all' : zk)}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? meta.activeBtn
                      : count > 0
                        ? `${meta.badgeLight} hover:brightness-95`
                        : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50 hover:text-slate-600'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isActive ? 'bg-current opacity-85' : meta.dotColor
                    }`}
                  />
                  <span>{meta.label}</span>
                  <span className="font-mono-tabular">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chronic Disease / NCDs Quick Screening Filter Bar */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
            <Stethoscope className="w-3.5 h-3.5 text-[#0F294A]" />
            <span>คัดกรองกลุ่มโรคเรื้อรัง (NCDs):</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
            <button
              type="button"
              onClick={() => setChronicFilter('all')}
              className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chronicFilter === 'all'
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              ทุกกลุ่ม
            </button>
            <button
              type="button"
              onClick={() => setChronicFilter('ncds')}
              className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chronicFilter === 'ncds'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
              }`}
            >
              NCDs ทั้งหมด <span className="font-mono-tabular">({chronicCounts.ncds})</span>
            </button>

            {CHRONIC_DISEASE_ORDER.map((tag) => {
              const meta = CHRONIC_DISEASE_META[tag];
              const count = chronicCounts.byTag[tag];
              const isActive = chronicFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setChronicFilter(isActive ? 'all' : tag)}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? meta.activeBtn
                      : count > 0
                        ? `${meta.badgeLight} hover:brightness-95`
                        : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50 hover:text-slate-600'
                  }`}
                >
                  {meta.filterLabel}{' '}
                  <span className="font-mono-tabular">({count})</span>
                </button>
              );
            })}

            {(zoneFilter !== 'all' ||
              flagFilter !== 'all' ||
              chronicFilter !== 'all' ||
              filterMode !== 'all' ||
              searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setZoneFilter('all');
                  setFlagFilter('all');
                  setChronicFilter('all');
                  setFilterMode('all');
                  setSearchQuery('');
                }}
                className="min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ml-auto"
              >
                <X className="w-3.5 h-3.5" />
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>

        {/* Pinned & Special Status Tag Filter Bar */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
            <Pin className="w-3.5 h-3.5 text-amber-600" />
            <span>ปักหมุด & สถานะพิเศษ:</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
            <button
              type="button"
              onClick={() => setFlagFilter(flagFilter === 'pinned' ? 'all' : 'pinned')}
              className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                flagFilter === 'pinned'
                  ? 'bg-amber-500 text-slate-950 border-amber-600'
                  : flagCounts.pinned > 0
                    ? 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Pin className="w-3 h-3" />
              <span>ปักหมุด</span>
              <span className="font-mono-tabular">({flagCounts.pinned})</span>
            </button>

            {PATIENT_SPECIAL_STATUS_ORDER.map((st) => {
              const meta = PATIENT_SPECIAL_STATUS_META[st];
              const count = flagCounts.byTag[st];
              const isActive = flagFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFlagFilter(isActive ? 'all' : st)}
                  className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? meta.activeBtn
                      : count > 0
                        ? `${meta.badgeLight} hover:brightness-95`
                        : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50 hover:text-slate-600'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isActive ? 'bg-current opacity-85' : meta.dotClass
                    }`}
                  />
                  <span>{meta.shortLabel}</span>
                  <span className="font-mono-tabular">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Shift Handover Notes Panel */}
      {onSaveHandoverNote && onAcknowledgeHandoverNote && onDeleteHandoverNote && (
        <ShiftHandoverPanel
          notes={handoverNotes}
          canAcknowledge={canAcknowledgeHandover}
          canDelete={canDeleteHandover}
          hospitalName={targets.hospitalName}
          currentShiftDoctor={currentShiftDoctor}
          onOpenAddModal={(queueCode = '') => {
            setHandoverPatientCode(queueCode);
            setHandoverModalOpen(true);
          }}
          onAcknowledgeNote={onAcknowledgeHandoverNote}
          onDeleteNote={onDeleteHandoverNote}
        />
      )}

      {/* Daily Refer Out Log Panel */}
      {onSaveReferLog && onUpdateReferLogStatus && onDeleteReferLog && (
        <DailyReferLogPanel
          logs={referLogs}
          hospitalName={targets.hospitalName}
          lowLightMode={lowLightMode}
          canUpdateStatus={canUpdateReferLog}
          canDelete={canDeleteReferLog}
          onOpenAddModal={() => {
            setReferLogPatient(null);
            setReferLogModalOpen(true);
          }}
          onUpdateStatus={onUpdateReferLogStatus}
          onUpdateNotes={onUpdateReferLogNotes}
          onDeleteLog={onDeleteReferLog}
        />
      )}

      {/* Patient Status List (Mobile Card Rows + Tablet/Desktop Scannable Grid) */}
      <div
        className={`rounded-xl overflow-hidden transition-colors ${
          unackTriage1Cases.length > 0
            ? 'border-2 t1-board-frame-flash'
            : lowLightMode
              ? 'border bg-slate-950 border-slate-700'
              : 'border bg-white border-slate-200'
        } ${lowLightMode ? 'bg-slate-950' : 'bg-white'}`}
      >
        <div
          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
            lowLightMode
              ? 'bg-slate-900 text-white border-b border-slate-700'
              : 'bg-[#0F294A] text-white'
          }`}
        >
          <div className="text-sm font-semibold">
            กระดานติดตามผู้ป่วยอัตโนมัติ (เรียงตามความเร่งด่วน)
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLowLightMode((prev) => !prev)}
              aria-pressed={lowLightMode}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                lowLightMode
                  ? 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-300'
                  : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
              }`}
            >
              {lowLightMode ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span>{lowLightMode ? 'โหมดแสงปกติ' : 'โหมดแสงน้อย ER'}</span>
            </button>
            <div className="text-xs text-slate-200 font-mono-tabular whitespace-nowrap">
              แสดง {filtered.length} ราย
            </div>
          </div>
        </div>

        {/* High-Contrast Triage Legend Strip */}
        <div
          className={`px-4 py-2 border-b ${
            lowLightMode
              ? 'bg-slate-900/90 border-slate-800'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <TriageLegendBar inverted={lowLightMode} />
        </div>

        {filtered.length === 0 ? (
          <div
            className={`p-8 text-center text-sm ${
              lowLightMode ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            ไม่พบรายการผู้ป่วยตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div
            className={`divide-y ${
              lowLightMode ? 'divide-slate-800' : 'divide-slate-100'
            }`}
          >
            {filtered.map((item) => {
              const p = item.patient;
              const isT1 = p.triageLevel === 1;
              const isT1Unack = isT1 && !acknowledgedKeys.has(`${p.id}:T1`);
              const isT1NewArrival = isT1 && newT1ArrivalIds.has(p.id);
              const isCrit = item.alertLevel === 'critical';
              const isWarn = item.alertLevel === 'warning';

              const rowBg = isT1Unack
                ? lowLightMode
                  ? 't1-row-flash-dark'
                  : 't1-row-flash-light'
                : isT1
                  ? lowLightMode
                    ? 'bg-red-950/75 hover:bg-red-950/90 ring-2 ring-inset ring-red-400/80'
                    : 'bg-red-50/90 hover:bg-red-100/80 ring-2 ring-inset ring-red-600/75'
                  : lowLightMode
                    ? isCrit
                      ? 'bg-red-950/60 hover:bg-red-950/80'
                      : isWarn
                        ? 'bg-amber-950/40 hover:bg-amber-950/60'
                        : 'bg-slate-950 hover:bg-slate-900'
                    : isCrit
                      ? 'bg-red-50/50 hover:bg-red-50/80 active:bg-red-100/70'
                      : isWarn
                        ? 'bg-amber-50/40 hover:bg-amber-50/70 active:bg-amber-100/60'
                        : 'hover:bg-slate-50 active:bg-slate-100';

              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedEval(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedEval(item);
                    }
                  }}
                  className={`relative overflow-hidden w-full text-left px-4 py-3.5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer ${rowBg} ${
                    isT1NewArrival ? 't1-new-arrival-card' : ''
                  }`}
                >
                  {isT1Unack && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent ${
                        lowLightMode ? 'via-red-300/20' : 'via-white/45'
                      } to-transparent t1-shimmer-sweep`}
                    />
                  )}
                  <div className="relative z-10 flex items-start sm:items-center gap-3.5 min-w-0">
                    <TriageBadge
                      level={p.triageLevel}
                      variant="stack"
                      flash={isT1Unack ? 'urgent' : isT1 ? 'calm' : 'none'}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {isT1Unack && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-700 text-white text-[11px] font-black whitespace-nowrap shadow-[0_0_12px_rgba(220,38,38,0.65)]">
                            <HeartPulse className="w-3.5 h-3.5 text-amber-200 t1-heart-glow" strokeWidth={2.7} />
                            <span>{isT1NewArrival ? 'เคส T1 เข้าใหม่!' : 'วิกฤต T1 · ต้องดูแลทันที'}</span>
                          </span>
                        )}
                        {isT1Unack && (
                          <T1EcgWaveform
                            strokeColor={lowLightMode ? '#FCA5A5' : '#DC2626'}
                            className="w-16 h-4 shrink-0 hidden sm:block"
                          />
                        )}
                        {isT1 && !isT1Unack && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${
                              lowLightMode
                                ? 'bg-red-800/90 text-red-100 border border-red-400/70'
                                : 'bg-red-100 text-red-900 border border-red-400'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            รับทราบ T1 แล้ว
                          </span>
                        )}
                        {patientFlags[p.id]?.pinned && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap">
                            <Pin className="w-2.5 h-2.5" />
                            ปักหมุด
                          </span>
                        )}
                        <span
                          className={`font-bold text-sm font-mono-tabular ${
                            lowLightMode ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {p.queueCode}
                        </span>
                        <span
                          className={`text-sm font-semibold ${
                            lowLightMode ? 'text-slate-100' : 'text-slate-800'
                          }`}
                        >
                          {p.maskedLabel}
                        </span>
                        <span
                          className={`text-xs ${
                            lowLightMode ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {p.sex} · {p.age} ปี · {p.bedLabel} ({p.zone})
                        </span>
                      </div>

                      <p
                        className={`text-sm mt-1 line-clamp-1 ${
                          lowLightMode ? 'text-slate-200' : 'text-slate-700'
                        }`}
                      >
                        {p.chiefComplaint}
                      </p>

                      <div
                        className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mt-1 ${
                          lowLightMode ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        <span>{p.clinic}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${
                            lowLightMode ? 'text-slate-200' : 'text-slate-700'
                          }`}
                        >
                          {p.stage}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>ที่มา: {p.source === 'hosxp' ? 'HOSxP' : p.source.toUpperCase()}</span>
                      </div>

                      {(() => {
                        const primaryZoneKey = getPrimaryClinicalZoneKey(p);
                        const primaryZoneMeta = ER_WORK_ZONE_META[primaryZoneKey];
                        const isPeds = isPediatricPatient(p);
                        const tags = chronicTagsMap.get(p.id) ?? [];
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold leading-tight whitespace-nowrap ${
                                lowLightMode
                                  ? primaryZoneMeta.badgeDark
                                  : primaryZoneMeta.badgeLight
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${primaryZoneMeta.dotColor}`}
                              />
                              {primaryZoneMeta.shortLabel}
                            </span>
                            {isPeds && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold leading-tight whitespace-nowrap ${
                                  lowLightMode
                                    ? ER_WORK_ZONE_META.pediatric.badgeDark
                                    : ER_WORK_ZONE_META.pediatric.badgeLight
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${ER_WORK_ZONE_META.pediatric.dotColor}`}
                                />
                                ผู้ป่วยเด็ก
                              </span>
                            )}
                            {tags.map((tag) => {
                              const meta = CHRONIC_DISEASE_META[tag];
                              return (
                                <span
                                  key={tag}
                                  title={meta.fullLabel}
                                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold leading-tight whitespace-nowrap ${
                                    lowLightMode ? meta.badgeDark : meta.badgeLight
                                  }`}
                                >
                                  {meta.shortLabel}
                                </span>
                              );
                            })}
                            {(patientFlags[p.id]?.statusTags ?? []).map((st) => {
                              const meta = PATIENT_SPECIAL_STATUS_META[st];
                              if (!meta) return null;
                              return (
                                <span
                                  key={st}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold leading-tight whitespace-nowrap ${
                                    lowLightMode ? meta.badgeDark : meta.badgeLight
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                                  {meta.shortLabel}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Rapid GCS & Pupil Size Strip for Critical (T1-T2) or Assessed Patients */}
                      {(() => {
                        const neuro = neuroAssessments[p.id];
                        const isCriticalTier = p.triageLevel <= 2;
                        if (!neuro && !isCriticalTier) return null;

                        if (!neuro && onSaveNeuroAssessment) {
                          return (
                            <div className="mt-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setNeuroModalPatient(p);
                                }}
                                className={`min-h-[30px] px-2.5 py-1 rounded-md border border-dashed text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                  lowLightMode
                                    ? 'border-amber-400/80 bg-slate-900/90 text-amber-200 hover:bg-slate-800'
                                    : 'border-red-500/80 bg-white/90 text-red-900 hover:bg-red-50'
                                }`}
                              >
                                <Brain className="w-3.5 h-3.5 shrink-0" />
                                <span>+ ประเมิน GCS &amp; Pupil (ด่วน)</span>
                              </button>
                            </div>
                          );
                        }

                        if (!neuro) return null;
                        const sev = classifyGcsSeverity(neuro.totalScore, neuro.verbalIntubated);
                        const pAlert = evaluatePupilAlert(neuro);
                        const assessedTime = new Date(neuro.assessedAtIso).toLocaleTimeString(
                          'th-TH',
                          { hour: '2-digit', minute: '2-digit' },
                        );

                        return (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onSaveNeuroAssessment) setNeuroModalPatient(p);
                              }}
                              title={
                                onSaveNeuroAssessment
                                  ? `แตะเพื่ออัปเดตคะแนน GCS & Pupil (ประเมินล่าสุด ${assessedTime} น. โดย ${neuro.assessedBy})`
                                  : `ประเมินล่าสุด ${assessedTime} น.`
                              }
                              className={`min-h-[28px] px-2 py-0.5 rounded border text-[11px] font-bold inline-flex items-center gap-1 font-mono-tabular whitespace-nowrap cursor-pointer ${
                                lowLightMode ? sev.chipDark : sev.chipLight
                              }`}
                            >
                              <Brain className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                GCS {formatGcsTotalText(neuro)} ({formatGcsBreakdown(neuro)})
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onSaveNeuroAssessment) setNeuroModalPatient(p);
                              }}
                              className={`min-h-[28px] px-2 py-0.5 rounded border text-[11px] font-bold inline-flex items-center gap-1 font-mono-tabular whitespace-nowrap cursor-pointer ${
                                pAlert.isAlert
                                  ? 'bg-red-700 text-white border-red-900'
                                  : pAlert.hasSluggish
                                    ? lowLightMode
                                      ? 'bg-amber-900/75 text-amber-100 border-amber-400'
                                      : 'bg-amber-50 text-amber-950 border-amber-300'
                                    : lowLightMode
                                      ? 'bg-slate-800 text-slate-100 border-slate-600'
                                      : 'bg-white text-slate-800 border-slate-300'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>{formatPupilShort(neuro)}</span>
                            </button>

                            <span
                              className={`text-[10px] font-mono-tabular ${
                                lowLightMode ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {assessedTime} น.
                              {neuro.note ? ` · ${neuro.note}` : ''}
                            </span>
                          </div>
                        );
                      })()}

                      {/* Active Refer Out Log Indicator on Patient Card */}
                      {(() => {
                        const matchedRefer = referLogs.find(
                          (l) =>
                            l.patientQueueCode &&
                            l.patientQueueCode.trim().toLowerCase() ===
                              p.queueCode.trim().toLowerCase(),
                        );
                        if (!matchedRefer) return null;
                        const statusColor =
                          matchedRefer.status === 'ปลายทางรับผู้ป่วยแล้ว'
                            ? lowLightMode
                              ? 'bg-emerald-950/80 text-emerald-200 border-emerald-500/70'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                            : matchedRefer.status === 'ส่งตัวออกเดินทางแล้ว'
                              ? lowLightMode
                                ? 'bg-blue-950/80 text-blue-200 border-blue-500/70'
                                : 'bg-blue-50 text-blue-900 border-blue-300'
                              : matchedRefer.status === 'ยกเลิก/รักษาต่อที่ ER'
                                ? lowLightMode
                                  ? 'bg-slate-800 text-slate-300 border-slate-600'
                                  : 'bg-slate-100 text-slate-700 border-slate-300'
                                : lowLightMode
                                  ? 'bg-amber-950/80 text-amber-200 border-amber-500/80'
                                  : 'bg-amber-50 text-amber-950 border-amber-300';
                        return (
                          <div className="mt-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                document
                                  .getElementById('daily-refer-log-panel')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              title="แตะเพื่อดูและอัปเดตสถานะในประวัติส่งต่อรายวัน"
                              className={`min-h-[26px] px-2 py-0.5 rounded border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 ${statusColor}`}
                            >
                              <Ambulance className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                ส่งต่อ: {matchedRefer.destinationHospital} · {matchedRefer.status}
                              </span>
                            </button>
                          </div>
                        );
                      })()}

                      {editingTagsPatientId === p.id && onTogglePatientStatusTag && (
                        <div
                          className={`mt-2 p-2 rounded-lg border flex flex-wrap items-center gap-1.5 ${
                            lowLightMode
                              ? 'bg-slate-900 border-slate-700'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span
                            className={`text-[11px] font-semibold mr-1 ${
                              lowLightMode ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            แตะเพื่อระบุสถานะ:
                          </span>
                          {PATIENT_SPECIAL_STATUS_ORDER.map((st) => {
                            const meta = PATIENT_SPECIAL_STATUS_META[st];
                            const selected = (patientFlags[p.id]?.statusTags ?? []).includes(st);
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => onTogglePatientStatusTag(p.id, st)}
                                className={`min-h-[30px] px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                  selected
                                    ? meta.activeBtn
                                    : lowLightMode
                                      ? 'bg-slate-800 text-slate-200 border-slate-600 hover:bg-slate-700'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                {selected ? '✓ ' : '+ '}
                                {st}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => setEditingTagsPatientId(null)}
                            className="min-h-[30px] px-2 py-0.5 rounded text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer ml-auto"
                          >
                            ปิด
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Automatic Timers & Alert Evaluation */}
                  <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 shrink-0 pt-1 lg:pt-0">
                    <div className="flex items-center gap-4 text-xs">
                      <div>
                        <div className={lowLightMode ? 'text-slate-400' : 'text-slate-400'}>
                          รอแพทย์
                        </div>
                        <div
                          className={`font-bold font-mono-tabular ${
                            item.waitExceeded
                              ? lowLightMode
                                ? 'text-red-300'
                                : 'text-red-700'
                              : lowLightMode
                                ? 'text-slate-100'
                                : 'text-slate-800'
                          }`}
                        >
                          {formatDurationThai(item.waitDoctorMin)}
                        </div>
                      </div>
                      <div>
                        <div className={lowLightMode ? 'text-slate-400' : 'text-slate-400'}>
                          อยู่ใน ER
                        </div>
                        <div
                          className={`font-bold font-mono-tabular ${
                            item.losCritical6h
                              ? lowLightMode
                                ? 'text-red-300'
                                : 'text-red-700'
                              : item.losWarning4h
                                ? lowLightMode
                                  ? 'text-amber-300'
                                  : 'text-amber-700'
                                : lowLightMode
                                  ? 'text-white'
                                  : 'text-slate-900'
                          }`}
                        >
                          {formatDurationThai(item.losMin)}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border ${
                        isCrit
                          ? lowLightMode
                            ? 'bg-red-700 text-white border-red-400'
                            : 'bg-red-100 text-red-900 border-red-300'
                          : isWarn
                            ? lowLightMode
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'bg-amber-100 text-amber-950 border-amber-300'
                            : lowLightMode
                              ? 'bg-emerald-900/80 text-emerald-200 border-emerald-700'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      }`}
                    >
                      {isCrit ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : isWarn ? (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{item.alertReason}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isT1Unack && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcknowledgeTriage1(p.id);
                          }}
                          className="min-h-[38px] px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 border-2 border-white text-white text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-md"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          รับทราบ T1
                        </button>
                      )}
                      {onTogglePatientPin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePatientPin(p.id);
                          }}
                          title={
                            patientFlags[p.id]?.pinned
                              ? `ยกเลิกปักหมุด ${p.queueCode}`
                              : `ปักหมุดเคสสำคัญ ${p.queueCode}`
                          }
                          aria-pressed={Boolean(patientFlags[p.id]?.pinned)}
                          className={`min-h-[38px] min-w-[38px] px-2 py-1 rounded-lg border text-xs font-medium inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            patientFlags[p.id]?.pinned
                              ? 'border-amber-500 bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : lowLightMode
                                ? 'border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200'
                                : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {onSaveNeuroAssessment && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNeuroModalPatient(p);
                          }}
                          title={`บันทึก/ประเมิน GCS & Pupil Size (${p.queueCode})`}
                          className={`min-h-[38px] px-2 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            neuroAssessments[p.id]
                              ? lowLightMode
                                ? 'border-purple-400 bg-purple-900/70 text-purple-100'
                                : 'border-indigo-700/60 bg-indigo-50 text-indigo-950'
                              : p.triageLevel <= 2
                                ? lowLightMode
                                  ? 'border-red-400 bg-red-900/70 text-white'
                                  : 'border-red-600/70 bg-red-50 text-red-900'
                                : lowLightMode
                                  ? 'border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200'
                                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Brain className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden xl:inline">GCS</span>
                        </button>
                      )}

                      {onTogglePatientStatusTag && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTagsPatientId((prev) => (prev === p.id ? null : p.id));
                          }}
                          title={`ระบุสถานะพิเศษ เช่น รอผลแล็บ / รอเอ็กซเรย์ / เตรียม admit`}
                          className={`min-h-[38px] px-2 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            editingTagsPatientId === p.id || (patientFlags[p.id]?.statusTags.length ?? 0) > 0
                              ? lowLightMode
                                ? 'border-cyan-500 bg-cyan-900/70 text-cyan-100'
                                : 'border-cyan-600/60 bg-cyan-50 text-cyan-950'
                              : lowLightMode
                                ? 'border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200'
                                : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Tag className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden xl:inline">สถานะพิเศษ</span>
                        </button>
                      )}

                      {onSaveReferLog && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReferLogPatient(p);
                            setReferLogModalOpen(true);
                          }}
                          title={`บันทึกส่งต่อ ${p.queueCode} ไปยังโรงพยาบาลแม่ข่าย`}
                          className={`min-h-[38px] px-2 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            lowLightMode
                              ? 'border-amber-500/80 bg-amber-950/70 hover:bg-amber-900 text-amber-200'
                              : 'border-amber-500/70 bg-amber-50 hover:bg-amber-100 text-amber-950'
                          }`}
                        >
                          <Ambulance className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden xl:inline">ส่งต่อ</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleQuickCopyRefer(item);
                        }}
                        title={`คัดลอกสรุปส่งต่อ (Refer) ${p.queueCode} สำหรับ LINE`}
                        className={`min-h-[38px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          copiedPatientId === p.id
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : lowLightMode
                              ? 'border-emerald-600/80 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200'
                              : 'border-emerald-600/60 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {copiedPatientId === p.id ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="hidden sm:inline">
                          {copiedPatientId === p.id ? 'คัดลอกแล้ว' : 'คัดลอก Refer'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setWristbandPatient(p);
                          setWristbandOpen(true);
                        }}
                        title={`พิมพ์สติ๊กเกอร์สายรัดข้อมือ ${p.queueCode}`}
                        className={`min-h-[38px] px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                          lowLightMode
                            ? 'border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-100'
                            : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Barcode
                          className={`w-3.5 h-3.5 ${
                            lowLightMode ? 'text-blue-300' : 'text-[#0F294A]'
                          }`}
                        />
                        <span className="hidden sm:inline">สายรัดข้อมือ</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Read-Only Patient Detail Bottom Sheet / Modal */}
      {selectedEval && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedEval(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2.5 sm:hidden" />
            <div
              className={`text-white px-5 py-4 flex items-center justify-between ${
                selectedEval.patient.triageLevel === 1 &&
                !acknowledgedKeys.has(`${selectedEval.patient.id}:T1`)
                  ? 't1-banner-flash'
                  : selectedEval.patient.triageLevel === 1
                    ? 'bg-red-900'
                    : 'bg-[#0F294A]'
              }`}
            >
              <div>
                <div className="text-xs text-white/85 font-mono-tabular flex items-center gap-1.5">
                  {selectedEval.patient.triageLevel === 1 && (
                    <Siren className="w-3.5 h-3.5 t1-siren-icon" />
                  )}
                  <span>
                    {selectedEval.patient.queueCode} · {selectedEval.patient.bedLabel}
                  </span>
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {selectedEval.patient.maskedLabel} ({selectedEval.patient.sex} {selectedEval.patient.age} ปี)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEval(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {selectedEval.patient.triageLevel === 1 &&
                !acknowledgedKeys.has(`${selectedEval.patient.id}:T1`) && (
                  <div className="p-3 rounded-lg bg-red-50 border-2 border-red-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-red-900">
                      <Siren className="w-4 h-4 text-red-700 shrink-0 t1-siren-icon" />
                      <span>เคสวิกฤต Triage 1 — เสียงแจ้งเตือนกำลังทำงานอัตโนมัติ</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAcknowledgeTriage1(selectedEval.patient.id)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      รับทราบเคสนี้ (หยุดเสียง)
                    </button>
                  </div>
                )}

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> เวลารอพบแพทย์
                  </div>
                  <div className="text-lg font-bold text-slate-900 font-mono-tabular mt-1">
                    {formatDurationThai(selectedEval.waitDoctorMin)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5" /> ระยะเวลาใน ER
                  </div>
                  <div className="text-lg font-bold text-slate-900 font-mono-tabular mt-1">
                    {formatDurationThai(selectedEval.losMin)}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ระดับความเร่งด่วน</span>
                  <TriageBadge
                    level={selectedEval.patient.triageLevel}
                    variant="inline"
                    flash={
                      selectedEval.patient.triageLevel === 1
                        ? acknowledgedKeys.has(`${selectedEval.patient.id}:T1`)
                          ? 'calm'
                          : 'urgent'
                        : 'none'
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">โซน / สถานะปัจจุบัน</span>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {(() => {
                      const zKey = getPrimaryClinicalZoneKey(selectedEval.patient);
                      const zMeta = ER_WORK_ZONE_META[zKey];
                      return (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${zMeta.badgeLight}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${zMeta.dotColor}`} />
                          {zMeta.shortLabel}
                        </span>
                      );
                    })()}
                    {isPediatricPatient(selectedEval.patient) && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${ER_WORK_ZONE_META.pediatric.badgeLight}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${ER_WORK_ZONE_META.pediatric.dotColor}`}
                        />
                        ผู้ป่วยเด็ก
                      </span>
                    )}
                    <span className="font-semibold text-slate-900">
                      {selectedEval.patient.zone} · {selectedEval.patient.stage}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">แผนกคลินิก</span>
                  <span className="font-medium text-slate-900">{selectedEval.patient.clinic}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เวลาลงทะเบียน ER</span>
                  <span className="font-mono-tabular text-slate-900">
                    {new Date(selectedEval.patient.arrivalIso).toLocaleTimeString('th-TH')}
                  </span>
                </div>
                <div className="pt-1">
                  <div className="text-slate-500 text-xs mb-1">อาการสำคัญ</div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800">
                    {selectedEval.patient.chiefComplaint}
                  </div>
                </div>
                {(() => {
                  const tags = getPatientChronicTags(selectedEval.patient);
                  return (
                    <div className="pt-1">
                      <div className="text-slate-500 text-xs mb-1">
                        กลุ่มโรคเรื้อรัง / NCDs
                      </div>
                      {tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {tags.map((tag) => {
                            const meta = CHRONIC_DISEASE_META[tag];
                            return (
                              <span
                                key={tag}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${meta.badgeLight}`}
                              >
                                {meta.fullLabel}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          {formatChronicTagsThai(tags)}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* GCS & Pupil Neuro Assessment Summary in Detail Modal */}
                {(() => {
                  const neuro = neuroAssessments[selectedEval.patient.id];
                  const sev = neuro
                    ? classifyGcsSeverity(neuro.totalScore, neuro.verbalIntubated)
                    : null;
                  const pAlert = neuro ? evaluatePupilAlert(neuro) : null;
                  return (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 text-xs font-medium flex items-center gap-1">
                          <Brain className="w-3.5 h-3.5 text-[#0F294A]" />
                          การประเมินทางระบบประสาท (GCS &amp; Pupil Size)
                        </span>
                        {onSaveNeuroAssessment && (
                          <button
                            type="button"
                            onClick={() => setNeuroModalPatient(selectedEval.patient)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Brain className="w-3.5 h-3.5" />
                            {neuro ? 'อัปเดต GCS / Pupil' : 'ประเมิน GCS / Pupil'}
                          </button>
                        )}
                      </div>

                      {neuro && sev && pAlert ? (
                        <div className={`p-3 rounded-lg border text-xs space-y-1.5 ${sev.panelLight}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-black font-mono-tabular text-sm">
                              GCS {formatGcsTotalText(neuro)} ({formatGcsBreakdown(neuro)}) · {sev.label}
                            </span>
                            <span className="font-mono-tabular font-bold">
                              {formatPupilShort(neuro)}
                            </span>
                          </div>
                          <div className="text-[11px]">{pAlert.message}</div>
                          {neuro.note && (
                            <div className="text-[11px] font-medium">หมายเหตุ: {neuro.note}</div>
                          )}
                          <div className="text-[10px] opacity-75 font-mono-tabular">
                            ประเมินล่าสุด{' '}
                            {new Date(neuro.assessedAtIso).toLocaleTimeString('th-TH', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            น. โดย {neuro.assessedBy}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          ยังไม่มีบันทึกผลประเมิน GCS และขนาดรูม่านตา
                        </div>
                      )}
                    </div>
                  );
                })()}

                {(onTogglePatientPin || onTogglePatientStatusTag) && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 text-xs font-medium">
                        ปักหมุด & สถานะพิเศษติดตามการรักษา
                      </span>
                      {onTogglePatientPin && (
                        <button
                          type="button"
                          onClick={() => onTogglePatientPin(selectedEval.patient.id)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            patientFlags[selectedEval.patient.id]?.pinned
                              ? 'bg-amber-400 border-amber-500 text-slate-950'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          {patientFlags[selectedEval.patient.id]?.pinned
                            ? 'ปักหมุดอยู่ (กดยกเลิก)'
                            : 'ปักหมุดเคสนี้'}
                        </button>
                      )}
                    </div>

                    {onTogglePatientStatusTag && (
                      <div className="flex flex-wrap gap-1.5">
                        {PATIENT_SPECIAL_STATUS_ORDER.map((st) => {
                          const meta = PATIENT_SPECIAL_STATUS_META[st];
                          const active = (
                            patientFlags[selectedEval.patient.id]?.statusTags ?? []
                          ).includes(st);
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                onTogglePatientStatusTag(selectedEval.patient.id, st)
                              }
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                active
                                  ? meta.activeBtn
                                  : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                className={`p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
                  selectedEval.alertLevel === 'critical'
                    ? 'bg-red-50 text-red-800 border border-red-200'
                    : selectedEval.alertLevel === 'warning'
                      ? 'bg-amber-50 text-amber-900 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>ระบบติดตามอัตโนมัติ: {selectedEval.alertReason}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleQuickCopyRefer(selectedEval)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded-lg text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    copiedPatientId === selectedEval.patient.id
                      ? 'bg-emerald-900'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {copiedPatientId === selectedEval.patient.id ? (
                    <>
                      <Check className="w-4 h-4" />
                      คัดลอกสรุปแล้ว!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      คัดลอกสรุปส่งต่อ (LINE)
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEval;
                    setSelectedEval(null);
                    setReferModalEval(target);
                  }}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  เติมข้อมูลก่อนส่งต่อ Refer
                </button>
              </div>

              {onSaveReferLog && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEval.patient;
                    setSelectedEval(null);
                    setReferLogPatient(target);
                    setReferLogModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-emerald-700 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Ambulance className="w-4 h-4 text-emerald-700" />
                  บันทึกประวัติส่งต่อโรงพยาบาลแม่ข่ายเคสนี้
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onSaveHandoverNote && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = selectedEval.patient.queueCode;
                      setSelectedEval(null);
                      setHandoverPatientCode(code);
                      setHandoverModalOpen(true);
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-lg border border-amber-500 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ClipboardPen className="w-4 h-4" />
                    จดโน้ตส่งเวรเคสนี้
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEval.patient;
                    setSelectedEval(null);
                    setWristbandPatient(target);
                    setWristbandOpen(true);
                  }}
                  className={`${onSaveHandoverNote ? '' : 'sm:col-span-2'} min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer`}
                >
                  <Printer className="w-4 h-4" />
                  พิมพ์สายรัดข้อมือ ({selectedEval.patient.queueCode})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {handoverModalOpen && onSaveHandoverNote && (
        <ShiftHandoverModal
          patients={patients}
          initialQueueCode={handoverPatientCode}
          defaultAuthorName={defaultHandoverAuthor}
          canPersistCloud={canSyncFirestore}
          onSaveNote={onSaveHandoverNote}
          onClose={() => setHandoverModalOpen(false)}
        />
      )}

      {referLogModalOpen && onSaveReferLog && (
        <DailyReferLogModal
          patients={patients}
          initialPatient={referLogPatient}
          defaultAuthorName={defaultHandoverAuthor}
          canPersistCloud={canSyncFirestore}
          onSaveLog={onSaveReferLog}
          onClose={() => setReferLogModalOpen(false)}
        />
      )}

      {referModalEval && (
        <ReferSummaryModal
          evalItem={referModalEval}
          targets={targets}
          currentShiftDoctor={currentShiftDoctor}
          onClose={() => setReferModalEval(null)}
        />
      )}

      {neuroModalPatient && onSaveNeuroAssessment && (
        <QuickNeuroModal
          patient={neuroModalPatient}
          initial={neuroAssessments[neuroModalPatient.id] ?? null}
          defaultAuthorName={defaultHandoverAuthor}
          canPersistCloud={canSyncFirestore}
          onSave={onSaveNeuroAssessment}
          onClose={() => setNeuroModalPatient(null)}
        />
      )}

      {wristbandOpen && (
        <PatientWristbandModal
          initialPatient={wristbandPatient}
          allPatients={patients}
          targets={targets}
          onClose={() => setWristbandOpen(false)}
        />
      )}
    </div>
  );
}
