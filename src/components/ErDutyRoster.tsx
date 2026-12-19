import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  Edit3,
  FileSpreadsheet,
  PhoneCall,
  Printer,
  RefreshCw,
  Save,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import {
  DONPHUT_ER_STAFF,
  ER_DOCTORS,
  ER_NURSES,
  exportRosterExcel,
  generateBalancedMonthlyRoster,
  getCurrentShiftKey,
  SHIFT_META,
} from '../data/rosterGenerator';
import {
  DailyDutyRoster,
  DoctorAlertEvent,
  ErActivePatient,
  ErTargetConfig,
  ErVisitRecord,
  MonthlySummaryMetrics,
  ShiftAssignment,
  ShiftKey,
} from '../types/er';
import { playErAlertTone } from '../utils/audioAlert';
import { evaluateActivePatientStatus } from '../utils/erAnalytics';
import { SectionNurseShiftWorkload } from './ErCharts';

interface ErDutyRosterProps {
  monthKey: string;
  summary: MonthlySummaryMetrics;
  rosters: DailyDutyRoster[];
  monthVisits?: ErVisitRecord[];
  selectedDay?: number | null;
  onChangeRosters: (next: DailyDutyRoster[]) => void;
  onSaveRosterToCloud: (next: DailyDutyRoster[]) => Promise<void>;
  canPersistCloud: boolean;
  activePatients: ErActivePatient[];
  targets: ErTargetConfig;
  doctorAlerts: DoctorAlertEvent[];
  onSendDoctorAlert: (params: {
    doctorName: string;
    shiftLabel: string;
    reason: string;
    severity: 'urgent' | 'backup';
  }) => void;
  onAcknowledgeDoctorAlert: (alertId: string) => void;
}

export function ErDutyRoster({
  monthKey,
  summary,
  rosters,
  monthVisits,
  selectedDay = null,
  onChangeRosters,
  onSaveRosterToCloud,
  canPersistCloud,
  activePatients,
  targets,
  doctorAlerts,
  onSendDoctorAlert,
  onAcknowledgeDoctorAlert,
}: ErDutyRosterProps) {
  const [subTab, setSubTab] = useState<'calendar' | 'workload' | 'alerts'>('calendar');
  const [showHighLoadOnly, setShowHighLoadOnly] = useState(false);
  const [rotationSeed, setRotationSeed] = useState(1);
  const [savingCloud, setSavingCloud] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Shift Editor Modal State
  const [editingCell, setEditingCell] = useState<{
    day: number;
    shiftKey: ShiftKey;
    draft: ShiftAssignment;
  } | null>(null);

  // Custom Doctor Page Reason
  const [customPageReason, setCustomPageReason] = useState(
    'ผู้ป่วยวิกฤต Triage 1 / เคสเร่งด่วน ต้องการแพทย์ประเมินทันที',
  );

  const now = new Date();
  const currentShiftKey = getCurrentShiftKey(now);
  const currentDayNum = Math.min(rosters.length, Math.max(1, now.getDate()));
  const todayRoster =
    rosters.find((r) => r.day === currentDayNum) ?? rosters[0];
  const currentShiftAssignment = todayRoster?.shifts[currentShiftKey];

  const activeDocProfile = DONPHUT_ER_STAFF.find(
    (s) => s.name === currentShiftAssignment?.doctorName,
  );
  const backupDocProfile = DONPHUT_ER_STAFF.find(
    (s) => s.name === currentShiftAssignment?.backupDoctorName,
  );

  // Live ER clinical escalation check
  const liveUrgentSummary = useMemo(() => {
    const nowMs = Date.now();
    const active = activePatients.filter((p) => !p.isArchived);
    const evals = active.map((p) => evaluateActivePatientStatus(p, nowMs, targets));
    const t1List = evals.filter((e) => e.patient.triageLevel === 1);
    const waitExceededList = evals.filter((e) => e.waitExceeded);
    const occupancyPct = Math.round(
      (active.length / Math.max(1, targets.erBedCapacity)) * 100,
    );
    return {
      totalActive: active.length,
      t1List,
      waitExceededList,
      occupancyPct,
      needsImmediateDoctor:
        t1List.length > 0 || waitExceededList.length > 0 || occupancyPct >= 85,
    };
  }, [activePatients, targets]);

  const dailyVolumeMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const d of summary.dailyPoints) {
      map.set(d.day, d.count);
    }
    return map;
  }, [summary.dailyPoints]);

  const displayedRosters = useMemo(() => {
    if (!showHighLoadOnly) return rosters;
    return rosters.filter(
      (r) =>
        r.isWeekend || (dailyVolumeMap.get(r.day) ?? 0) >= summary.avgPerDay * 1.05,
    );
  }, [rosters, showHighLoadOnly, dailyVolumeMap, summary.avgPerDay]);

  const workloadStats = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        role: 'doctor' | 'nurse';
        position: string;
        morning: number;
        afternoon: number;
        night: number;
      }
    >();

    for (const st of DONPHUT_ER_STAFF) {
      map.set(st.name, {
        name: st.name,
        role: st.role,
        position: st.position,
        morning: 0,
        afternoon: 0,
        night: 0,
      });
    }

    for (const dayRow of rosters) {
      (['morning', 'afternoon', 'night'] as ShiftKey[]).forEach((sk) => {
        const sh = dayRow.shifts[sk];
        if (sh.doctorName) {
          const entry = map.get(sh.doctorName) ?? {
            name: sh.doctorName,
            role: 'doctor' as const,
            position: 'แพทย์เวร ER',
            morning: 0,
            afternoon: 0,
            night: 0,
          };
          entry[sk] += 1;
          map.set(sh.doctorName, entry);
        }
        for (const rn of sh.nurses) {
          const entry = map.get(rn) ?? {
            name: rn,
            role: 'nurse' as const,
            position: 'พยาบาลวิชาชีพ ER',
            morning: 0,
            afternoon: 0,
            night: 0,
          };
          entry[sk] += 1;
          map.set(rn, entry);
        }
      });
    }

    return Array.from(map.values());
  }, [rosters]);

  const handleAutoBalance = () => {
    const nextSeed = rotationSeed + 1;
    setRotationSeed(nextSeed);
    const nextRoster = generateBalancedMonthlyRoster(monthKey, nextSeed);
    onChangeRosters(nextRoster);
    setSaveNotice('จัดตารางเวรหมุนเวียนอัตโนมัติเรียบร้อย (กดบันทึกเพื่อยืนยันขึ้นระบบ)');
  };

  const handleSaveCloud = async () => {
    setSavingCloud(true);
    setSaveNotice(null);
    try {
      await onSaveRosterToCloud(rosters);
      setSaveNotice(
        canPersistCloud
          ? 'บันทึกตารางเวรประจำเดือนขึ้นฐานข้อมูลกลางเรียบร้อย'
          : 'บันทึกตารางเวรในเซสชันปัจจุบันแล้ว (เข้าสู่ระบบเจ้าหน้าที่เพื่อซิงค์ขึ้นฐานข้อมูลกลาง)',
      );
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'บันทึกตารางเวรไม่สำเร็จ');
    } finally {
      setSavingCloud(false);
    }
  };

  const handleSaveShiftEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    const updated = rosters.map((row) =>
      row.day === editingCell.day
        ? {
            ...row,
            shifts: {
              ...row.shifts,
              [editingCell.shiftKey]: editingCell.draft,
            },
          }
        : row,
    );
    onChangeRosters(updated);
    setEditingCell(null);
    setSaveNotice(`อัปเดตเวรวันที่ ${editingCell.day} แล้ว`);
  };

  const triggerDoctorAlert = async (severity: 'urgent' | 'backup') => {
    const targetDoc =
      severity === 'urgent'
        ? currentShiftAssignment?.doctorName || ER_DOCTORS[0].name
        : currentShiftAssignment?.backupDoctorName || ER_DOCTORS[1].name;
    const shiftLabel = `${SHIFT_META[currentShiftKey].label} (${SHIFT_META[currentShiftKey].timeRange})`;
    const reason =
      severity === 'urgent'
        ? customPageReason.trim() ||
          `แจ้งเตือนแพทย์เวร ER: Triage 1 (${liveUrgentSummary.t1List.length} ราย) / รอเกินเกณฑ์ (${liveUrgentSummary.waitExceededList.length} ราย)`
        : `ขอแพทย์ On-Call สำรองเสริมทีม (ความหนาแน่นเตียง ${liveUrgentSummary.occupancyPct}%)`;

    await playErAlertTone(severity === 'urgent' ? 'triage1' : 'wait_exceeded');
    onSendDoctorAlert({
      doctorName: targetDoc,
      shiftLabel,
      reason,
      severity,
    });
  };

  const unackCount = doctorAlerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="space-y-4">
      {/* On-Duty ER Doctor & Auto-Alert Command Card */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-blue-300" />
            <h2 className="text-sm font-bold">
              แพทย์และทีมพยาบาลเวร ER ปัจจุบัน · {targets.hospitalName}
            </h2>
          </div>
          <div className="text-xs text-slate-200 font-mono-tabular">
            วันที่ {currentDayNum} {summary.thaiMonthShort} · {SHIFT_META[currentShiftKey].label} (
            {SHIFT_META[currentShiftKey].timeRange})
          </div>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Active ER Doctor */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">แพทย์เวร ER ประจำเวรนี้</div>
              <div className="text-base font-bold text-slate-900 mt-1">
                {currentShiftAssignment?.doctorName || 'ยังไม่ระบุ'}
              </div>
              <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5 font-mono-tabular">
                <PhoneCall className="w-3.5 h-3.5 text-blue-700" />
                <span>เบอร์ภายใน ER: ต่อ {activeDocProfile?.ext || '1101'}</span>
              </div>
            </div>

            {/* Backup On-call Doctor */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">แพทย์ On-Call สำรอง (กรณีเคสซ้อน)</div>
              <div className="text-base font-bold text-slate-900 mt-1">
                {currentShiftAssignment?.backupDoctorName || 'ยังไม่ระบุ'}
              </div>
              <div className="text-xs text-slate-600 mt-1 font-mono-tabular">
                เบอร์ติดต่อสำรอง: ต่อ {backupDocProfile?.ext || '1102'}
              </div>
            </div>

            {/* Nursing Team on Shift */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">
                ทีมพยาบาลเวร ER ({currentShiftAssignment?.nurses.length || 0} RN ·{' '}
                {currentShiftAssignment?.emtCount || 0} EMT)
              </div>
              <div className="text-xs font-semibold text-slate-900 mt-1.5 leading-relaxed">
                {currentShiftAssignment?.nurses.join(' · ') || '-'}
              </div>
            </div>
          </div>

          {/* Real-time ER Doctor Escalation Alert Strip */}
          <div
            className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
              liveUrgentSummary.needsImmediateDoctor
                ? 'bg-red-50 border-red-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                {liveUrgentSummary.needsImmediateDoctor ? (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <BellRing className="w-4 h-4 text-[#0F294A] shrink-0" />
                )}
                <span>
                  {liveUrgentSummary.needsImmediateDoctor
                    ? `สถานะฉุกเฉิน: พบ Triage 1 (${liveUrgentSummary.t1List.length} ราย) · รอแพทย์เกินเกณฑ์ (${liveUrgentSummary.waitExceededList.length} ราย) · ครองเตียง ${liveUrgentSummary.occupancyPct}%`
                    : `สถานะเวรปกติ: ผู้ป่วยใน ER ${liveUrgentSummary.totalActive} ราย (${liveUrgentSummary.occupancyPct}%)`}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customPageReason}
                  onChange={(e) => setCustomPageReason(e.target.value)}
                  placeholder="ระบุข้อความแจ้งเตือนแพทย์เวร ER..."
                  className="w-full sm:w-96 min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => triggerDoctorAlert('urgent')}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <BellRing className="w-4 h-4" />
                แจ้งเตือนแพทย์เวร ER ทันที
              </button>
              <button
                type="button"
                onClick={() => triggerDoctorAlert('backup')}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-amber-600 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Users className="w-4 h-4" />
                เรียกแพทย์เสริม On-Call
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Roster Toolbar & Sub-tabs */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('calendar')}
            className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
              subTab === 'calendar'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ตารางเวรประจำเดือน ({summary.thaiMonthShort})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('workload')}
            className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
              subTab === 'workload'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สรุปภาระงานรายบุคคล ({workloadStats.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('alerts')}
            className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              subTab === 'alerts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>ประวัติแจ้งเตือนแพทย์เวร</span>
            {unackCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono-tabular">
                {unackCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'calendar' && (
            <button
              type="button"
              onClick={() => setShowHighLoadOnly((v) => !v)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                showHighLoadOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {showHighLoadOnly ? 'แสดงทุกวัน' : 'กรองวันหยุด/เคสหนาแน่น'}
            </button>
          )}
          <button
            type="button"
            onClick={handleAutoBalance}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            จัดตารางเวรอัตโนมัติ
          </button>
          <button
            type="button"
            onClick={() => exportRosterExcel(monthKey, summary.thaiMonthLabel, rosters)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            ส่งออก Excel เวร
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์ตารางเวร
          </button>
          <button
            type="button"
            onClick={handleSaveCloud}
            disabled={savingCloud}
            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingCloud ? 'กำลังบันทึก...' : 'บันทึกตารางเวร'}
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          {saveNotice}
        </div>
      )}

      {/* SubTab 1: Monthly 3-Shift Roster Table */}
      {subTab === 'calendar' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0F294A] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="w-4 h-4" />
              <span>ตารางเวรแพทย์และพยาบาลห้องฉุกเฉิน · {summary.thaiMonthLabel}</span>
            </div>
            <span className="text-xs text-slate-200">
              แตะที่ช่องเวรเพื่อจัดเปลี่ยนแพทย์/พยาบาล
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-28 whitespace-nowrap">วันที่ / คาดการณ์เคส</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[230px]">เวรเช้า (08:00–16:00)</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[230px]">เวรบ่าย (16:00–24:00)</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[230px]">เวรดึก (00:00–08:00)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {displayedRosters.map((row) => {
                  const estVisits = dailyVolumeMap.get(row.day) ?? 0;
                  const isToday = row.day === currentDayNum;
                  const isBusyDay = estVisits >= summary.avgPerDay * 1.1;

                  return (
                    <tr
                      key={row.day}
                      className={`${
                        isToday
                          ? 'bg-blue-50/50'
                          : row.isWeekend
                            ? 'bg-slate-50/70'
                            : 'bg-white'
                      }`}
                    >
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular font-bold text-sm text-slate-900">
                            {row.day}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              row.isWeekend ? 'text-red-700' : 'text-slate-600'
                            }`}
                          >
                            ({row.dayOfWeekLabel})
                          </span>
                        </div>
                        {isToday && (
                          <div className="text-[10px] font-bold text-blue-700 mt-0.5">
                            วันนี้
                          </div>
                        )}
                        <div
                          className={`text-[11px] font-mono-tabular mt-1 ${
                            isBusyDay ? 'text-red-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          ~{estVisits} ราย/วัน
                        </div>
                      </td>

                      {(['morning', 'afternoon', 'night'] as ShiftKey[]).map((sk) => {
                        const sh = row.shifts[sk];
                        const isActiveNow = isToday && sk === currentShiftKey;
                        return (
                          <td key={sk} className="p-2 align-top">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCell({
                                  day: row.day,
                                  shiftKey: sk,
                                  draft: {
                                    ...sh,
                                    nurses: [...sh.nurses],
                                  },
                                })
                              }
                              className={`w-full text-left p-2.5 rounded-lg border transition-colors hover:border-blue-500 cursor-pointer ${
                                isActiveNow
                                  ? 'border-blue-600 bg-blue-50/70'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 truncate">
                                  {sh.doctorName || 'ยังไม่ระบุแพทย์'}
                                </span>
                                <Edit3 className="w-3 h-3 text-slate-400 shrink-0 no-print" />
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                สำรอง: {sh.backupDoctorName || '-'}
                              </div>
                              <div className="text-[11px] text-slate-700 mt-1.5 leading-snug">
                                <span className="font-semibold text-blue-800">
                                  RN ({sh.nurses.length}):
                                </span>{' '}
                                {sh.nurses.map((n) => n.replace('พว.', '')).join(', ')}
                              </div>
                              {sh.note && (
                                <div className="text-[10px] text-amber-800 mt-1 font-medium">
                                  * {sh.note}
                                </div>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SubTab 2: Staff Workload Summary */}
      {subTab === 'workload' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0F294A] text-white px-4 py-2.5 text-sm font-semibold">
              แผนภูมิภาระงานและสัดส่วนผู้ป่วยที่พยาบาลคัดกรอง (Triage) และดูแลต่อเวร · {summary.thaiMonthLabel}
            </div>
            <div className="p-4">
              <SectionNurseShiftWorkload
                summary={summary}
                monthVisits={monthVisits}
                rosters={rosters}
                selectedDay={selectedDay}
                compact
              />
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0F294A] text-white px-4 py-2.5 text-sm font-semibold">
              สรุปจำนวนเวรรายบุคคล · {summary.thaiMonthLabel}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">ชื่อ-สกุล</th>
                    <th className="py-2.5 px-4 font-semibold">ตำแหน่ง</th>
                    <th className="py-2.5 px-4 font-semibold text-right">เวรเช้า</th>
                    <th className="py-2.5 px-4 font-semibold text-right">เวรบ่าย</th>
                    <th className="py-2.5 px-4 font-semibold text-right">เวรดึก</th>
                    <th className="py-2.5 px-4 font-semibold text-right">รวมเวรทั้งหมด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workloadStats.map((w) => {
                    const total = w.morning + w.afternoon + w.night;
                    return (
                      <tr key={w.name} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{w.name}</td>
                        <td className="py-2.5 px-4 text-slate-600">{w.position}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{w.morning}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{w.afternoon}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{w.night}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#0F294A]">
                          {total} เวร
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SubTab 3: ER Doctor Alert Log */}
      {subTab === 'alerts' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#B91C1C] text-white px-4 py-2.5 flex items-center justify-between">
            <span className="text-sm font-semibold">
              บันทึกการแจ้งเตือนแพทย์เวร ER (Doctor Pager & Escalation Log)
            </span>
            <span className="text-xs font-mono-tabular">ทั้งหมด {doctorAlerts.length} รายการ</span>
          </div>
          {doctorAlerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              ยังไม่มีประวัติการเรียกแพทย์เวรในเซสชันนี้ (กดปุ่ม &ldquo;แจ้งเตือนแพทย์เวร ER ทันที&rdquo; ด้านบนเพื่อส่งสัญญาณ)
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {doctorAlerts.map((al) => (
                <div
                  key={al.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !al.acknowledged ? 'bg-red-50/40' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          al.severity === 'urgent'
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {al.severity === 'urgent' ? 'เรียกแพทย์ด่วน' : 'ขอแพทย์เสริม'}
                      </span>
                      <span className="font-bold text-slate-900">{al.doctorName}</span>
                      <span className="text-slate-500 font-mono-tabular">
                        · {new Date(al.timestampIso).toLocaleTimeString('th-TH')} · {al.shiftLabel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700">{al.reason}</div>
                  </div>

                  {al.acknowledged ? (
                    <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1 shrink-0">
                      <Check className="w-4 h-4" /> แพทย์รับทราบแล้ว
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAcknowledgeDoctorAlert(al.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      บันทึกแพทย์รับทราบ
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Shift Assignment Editor Modal */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingCell(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-300">{summary.thaiMonthLabel}</div>
                <h3 className="text-sm font-bold">
                  จัดเวรวันที่ {editingCell.day} · {SHIFT_META[editingCell.shiftKey].label} (
                  {SHIFT_META[editingCell.shiftKey].timeRange})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveShiftEdit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">แพทย์เวร ER หลัก</span>
                  <select
                    value={editingCell.draft.doctorName}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        draft: { ...editingCell.draft, doctorName: e.target.value },
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {ER_DOCTORS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">แพทย์สำรอง (On-Call)</span>
                  <select
                    value={editingCell.draft.backupDoctorName}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        draft: {
                          ...editingCell.draft,
                          backupDoctorName: e.target.value,
                        },
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {ER_DOCTORS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">
                  เลือกทีมพยาบาลวิชาชีพ (RN) ประจำเวร ({editingCell.draft.nurses.length} คน)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-2 rounded-lg bg-slate-50 border border-slate-200">
                  {ER_NURSES.map((rn) => {
                    const checked = editingCell.draft.nurses.includes(rn.name);
                    return (
                      <label
                        key={rn.id}
                        className="flex items-center gap-2 p-1.5 rounded hover:bg-white cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextNurses = e.target.checked
                              ? [...editingCell.draft.nurses, rn.name]
                              : editingCell.draft.nurses.filter((n) => n !== rn.name);
                            setEditingCell({
                              ...editingCell,
                              draft: { ...editingCell.draft, nurses: nextNurses },
                            });
                          }}
                          className="rounded border-slate-300"
                        />
                        <span className="text-slate-800">{rn.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">EMT / พนักงานเปล</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={editingCell.draft.emtCount}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        draft: {
                          ...editingCell.draft,
                          emtCount: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono-tabular"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-slate-700">หมายเหตุเวร</span>
                  <input
                    type="text"
                    value={editingCell.draft.note || ''}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        draft: { ...editingCell.draft, note: e.target.value },
                      })
                    }
                    placeholder="เช่น เสริมกำลังช่วงเทศกาล / รับผู้ป่วย Refer"
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-[#0F294A] text-white font-semibold cursor-pointer"
                >
                  บันทึกเวรนี้
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
