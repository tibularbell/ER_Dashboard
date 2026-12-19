import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ambulance,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  HardDrive,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DailyReferLogEntry,
  ReferDestinationHospital,
  ReferLogStatus,
} from '../types/er';
import {
  REFER_HOSPITAL_OPTIONS,
  copyTextToClipboard,
} from '../utils/referSummary';
import { REFER_STATUS_OPTIONS } from './DailyReferLogModal';
import { TriageBadge } from './TriageBadge';

const STATUS_STYLE: Record<
  ReferLogStatus,
  { short: string; badge: string }
> = {
  กำลังประสานปลายทาง: {
    short: 'กำลังประสาน',
    badge: 'bg-amber-100 text-amber-950 border-amber-300',
  },
  ส่งตัวออกเดินทางแล้ว: {
    short: 'ออกเดินทางแล้ว',
    badge: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  ปลายทางรับผู้ป่วยแล้ว: {
    short: 'รับผู้ป่วยแล้ว',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  'ยกเลิก/รักษาต่อที่ ER': {
    short: 'ยกเลิก/รักษาต่อ',
    badge: 'bg-slate-200 text-slate-800 border-slate-300',
  },
};

function formatDateLocal(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadDailyReferCsv(rows: DailyReferLogEntry[], label: string) {
  const headers = [
    'วันที่ส่งต่อ',
    'เวลา',
    'รหัสคิว ER',
    'ผู้ป่วย (PDPA)',
    'Triage',
    'โรงพยาบาลแม่ข่ายปลายทาง',
    'การวินิจฉัย/เหตุผล',
    'การนำส่ง',
    'สถานะ',
    'ผู้ประสานงาน',
    'หมายเหตุ',
  ];
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.referDate,
        r.referTime,
        r.patientQueueCode || '-',
        r.patientLabel,
        `T${r.triageLevel}`,
        r.destinationHospital,
        r.diagnosisOrReason,
        r.transportType,
        r.status,
        r.authorName,
        r.notes || '-',
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `donphut-er-refer-log-${label}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface DailyReferLogPanelProps {
  logs: DailyReferLogEntry[];
  hospitalName?: string;
  lowLightMode?: boolean;
  canUpdateStatus: boolean;
  canDelete: boolean;
  onOpenAddModal: () => void;
  onUpdateStatus: (logId: string, status: ReferLogStatus) => void;
  onUpdateNotes?: (logId: string, notes: string) => void;
  onDeleteLog: (logId: string) => void;
}

export function DailyReferLogPanel({
  logs,
  hospitalName = 'โรงพยาบาลดอนพุด จังหวัดสระบุรี',
  lowLightMode = false,
  canUpdateStatus,
  canDelete,
  onOpenAddModal,
  onUpdateStatus,
  onUpdateNotes,
  onDeleteLog,
}: DailyReferLogPanelProps) {
  const todayStr = useMemo(() => formatDateLocal(0), []);
  const yesterdayStr = useMemo(() => formatDateLocal(-1), []);

  const [expanded, setExpanded] = useState(true);
  const [dateFilterMode, setDateFilterMode] = useState<'today' | 'yesterday' | 'custom' | 'all'>('today');
  const [customDate, setCustomDate] = useState(todayStr);
  const [hospitalFilter, setHospitalFilter] = useState<'all' | ReferDestinationHospital>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReferLogStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState('');
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-refer-log');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.referDate === todayStr),
    [logs, todayStr],
  );
  const activeCoordTodayCount = useMemo(
    () => todayLogs.filter((l) => l.status === 'กำลังประสานปลายทาง').length,
    [todayLogs],
  );

  // Scoped by date + hospital + search (used for status summary counts)
  const dateScopedLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (dateFilterMode === 'today' && entry.referDate !== todayStr) return false;
      if (dateFilterMode === 'yesterday' && entry.referDate !== yesterdayStr) return false;
      if (dateFilterMode === 'custom' && customDate && entry.referDate !== customDate) {
        return false;
      }
      if (hospitalFilter !== 'all' && entry.destinationHospital !== hospitalFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.patientQueueCode.toLowerCase().includes(q) ||
        entry.patientLabel.toLowerCase().includes(q) ||
        entry.destinationHospital.toLowerCase().includes(q) ||
        entry.diagnosisOrReason.toLowerCase().includes(q) ||
        entry.authorName.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    });
  }, [logs, dateFilterMode, todayStr, yesterdayStr, customDate, hospitalFilter, searchQuery]);

  const filteredLogs = useMemo(() => {
    return dateScopedLogs
      .filter((entry) => statusFilter === 'all' || entry.status === statusFilter)
      .sort((a, b) => {
        if (a.referDate !== b.referDate) return b.referDate.localeCompare(a.referDate);
        if (a.referTime !== b.referTime) return b.referTime.localeCompare(a.referTime);
        return b.createdAtIso.localeCompare(a.createdAtIso);
      });
  }, [dateScopedLogs, statusFilter]);

  const statusSummary = useMemo(() => {
    let coord = 0;
    let transit = 0;
    let received = 0;
    for (const r of dateScopedLogs) {
      if (r.status === 'กำลังประสานปลายทาง') coord += 1;
      else if (r.status === 'ส่งตัวออกเดินทางแล้ว') transit += 1;
      else if (r.status === 'ปลายทางรับผู้ป่วยแล้ว') received += 1;
    }
    return { total: dateScopedLogs.length, coord, transit, received };
  }, [dateScopedLogs]);

  const hospitalBreakdown = useMemo(() => {
    const counts = new Map<ReferDestinationHospital, number>();
    for (const entry of filteredLogs) {
      counts.set(entry.destinationHospital, (counts.get(entry.destinationHospital) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredLogs]);

  const hasActiveFilters =
    hospitalFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '';

  const handleResetFilters = () => {
    setHospitalFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleStartEditNote = (entry: DailyReferLogEntry) => {
    setEditingNoteId(entry.id);
    setEditingNoteDraft(entry.notes || '');
  };

  const handleSaveEditNote = (logId: string) => {
    if (!onUpdateNotes) return;
    onUpdateNotes(logId, editingNoteDraft);
    setEditingNoteId(null);
    setEditingNoteDraft('');
    setSavedNoteId(logId);
    setTimeout(() => setSavedNoteId((prev) => (prev === logId ? null : prev)), 2000);
  };

  const handlePrintDailyReport = () => {
    document.body.classList.add('printing-refer-log');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('printing-refer-log');
      }, 300);
    }, 60);
  };

  const handleCopyLog = async (entry: DailyReferLogEntry) => {
    const text = [
      `[ประวัติส่งต่อผู้ป่วย ER รพ.ดอนพุด]`,
      `วันที่/เวลา: ${entry.referDate} เวลา ${entry.referTime} น.`,
      `ปลายทาง: ${entry.destinationHospital}`,
      `ผู้ป่วย: ${entry.patientLabel}${entry.patientQueueCode ? ` (คิว ${entry.patientQueueCode})` : ''} | Triage ${entry.triageLevel}`,
      `การวินิจฉัย/เหตุผล: ${entry.diagnosisOrReason}`,
      `การนำส่ง: ${entry.transportType} | สถานะ: ${entry.status}`,
      entry.notes ? `หมายเหตุ: ${entry.notes}` : '',
      `ผู้ประสาน: ${entry.authorName}`,
    ]
      .filter(Boolean)
      .join('\n');
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 2000);
    }
  };

  const activeExportLabel =
    dateFilterMode === 'today'
      ? todayStr
      : dateFilterMode === 'yesterday'
        ? yesterdayStr
        : dateFilterMode === 'custom'
          ? customDate || 'custom'
          : 'all';

  const activePeriodLabel =
    dateFilterMode === 'today'
      ? `วันนี้ (${todayStr})`
      : dateFilterMode === 'yesterday'
        ? `เมื่อวาน (${yesterdayStr})`
        : dateFilterMode === 'custom'
          ? `วันที่ ${customDate || todayStr}`
          : 'ประวัติทั้งหมด';

  const datePickerValue =
    dateFilterMode === 'custom'
      ? customDate
      : dateFilterMode === 'yesterday'
        ? yesterdayStr
        : todayStr;

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="refer-log-print-only hidden bg-white text-slate-900 p-6 font-sans text-xs">
            <header className="border-b-2 border-[#0F294A] pb-3 mb-4 flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-[#0F294A]">
                  รายงานประวัติการส่งต่อผู้ป่วยไปยังโรงพยาบาลแม่ข่าย (Refer Out Log)
                </h1>
                <p className="text-xs text-slate-700 mt-0.5">
                  ห้องฉุกเฉิน {hospitalName} · ข้อมูลปกปิดตัวตนตามมาตรฐาน PDPA
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 shrink-0 font-mono-tabular">
                <div>ช่วงรายงาน: {activePeriodLabel}</div>
                <div>
                  พิมพ์เมื่อ:{' '}
                  {new Date().toLocaleString('th-TH', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </div>
              </div>
            </header>

            <div className="grid grid-cols-4 gap-2 mb-4 text-[11px]">
              <div className="border border-slate-300 rounded p-2">
                <div className="text-slate-500">ส่งต่อรวม</div>
                <div className="text-base font-bold font-mono-tabular">
                  {filteredLogs.length} ราย
                </div>
              </div>
              <div className="border border-amber-300 bg-amber-50 rounded p-2">
                <div className="text-amber-900">กำลังประสาน</div>
                <div className="text-base font-bold font-mono-tabular text-amber-950">
                  {filteredLogs.filter((r) => r.status === 'กำลังประสานปลายทาง').length} ราย
                </div>
              </div>
              <div className="border border-blue-300 bg-blue-50 rounded p-2">
                <div className="text-blue-900">ออกเดินทางแล้ว</div>
                <div className="text-base font-bold font-mono-tabular text-blue-950">
                  {filteredLogs.filter((r) => r.status === 'ส่งตัวออกเดินทางแล้ว').length} ราย
                </div>
              </div>
              <div className="border border-emerald-300 bg-emerald-50 rounded p-2">
                <div className="text-emerald-900">รับผู้ป่วยแล้ว</div>
                <div className="text-base font-bold font-mono-tabular text-emerald-950">
                  {filteredLogs.filter((r) => r.status === 'ปลายทางรับผู้ป่วยแล้ว').length} ราย
                </div>
              </div>
            </div>

            {hospitalBreakdown.length > 0 && (
              <div className="mb-3 text-[11px] text-slate-700">
                <span className="font-semibold">สรุปปลายทาง: </span>
                {hospitalBreakdown.map(([hosp, count]) => `${hosp} (${count})`).join(' · ')}
              </div>
            )}

            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="border border-slate-300 px-2 py-1.5">วันที่/เวลา</th>
                  <th className="border border-slate-300 px-2 py-1.5">คิว / ผู้ป่วย</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">T</th>
                  <th className="border border-slate-300 px-2 py-1.5">รพ.ปลายทาง</th>
                  <th className="border border-slate-300 px-2 py-1.5">การวินิจฉัย / เหตุผล</th>
                  <th className="border border-slate-300 px-2 py-1.5">การนำส่ง</th>
                  <th className="border border-slate-300 px-2 py-1.5">สถานะ / หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="border border-slate-300 px-3 py-6 text-center text-slate-500"
                    >
                      ไม่มีรายการส่งต่อในช่วงเวลาที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((entry) => (
                    <tr key={entry.id}>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                        <div>{entry.referDate}</div>
                        <div>{entry.referTime} น.</div>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <div className="font-semibold">{entry.patientLabel}</div>
                        {entry.patientQueueCode && (
                          <div className="text-[10px] font-mono-tabular text-slate-600">
                            {entry.patientQueueCode}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold font-mono-tabular">
                        T{entry.triageLevel}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                        {entry.destinationHospital}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {entry.diagnosisOrReason}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {entry.transportType}
                        <div className="text-[10px] text-slate-600">
                          ผู้ประสาน: {entry.authorName}
                        </div>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <div className="font-semibold">{entry.status}</div>
                        {entry.notes && (
                          <div className="text-[10px] text-slate-600 mt-0.5">
                            {entry.notes}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <div className="grid grid-cols-3 gap-6 mt-8 text-[11px] text-center">
              <div>
                <div className="border-b border-slate-400 h-8 mb-1" />
                <div>พยาบาลผู้บันทึก/ประสานงาน</div>
              </div>
              <div>
                <div className="border-b border-slate-400 h-8 mb-1" />
                <div>แพทย์เวรห้องฉุกเฉิน</div>
              </div>
              <div>
                <div className="border-b border-slate-400 h-8 mb-1" />
                <div>หัวหน้างานห้องฉุกเฉิน</div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {printPortal}
      <section
        id="daily-refer-log-panel"
        className={`rounded-xl overflow-hidden border transition-colors ${
          lowLightMode
            ? 'bg-slate-950 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white ${
            lowLightMode
              ? 'bg-slate-900 border-b border-slate-700'
              : 'bg-[#0F294A]'
          }`}
        >
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-2 text-left cursor-pointer min-w-0"
          >
            <Ambulance className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="text-sm font-semibold truncate">
              บันทึกและประวัติส่งต่อโรงพยาบาลแม่ข่ายรายวัน (Refer Out Log)
            </span>
            <span className="px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold bg-emerald-600 text-white whitespace-nowrap">
              วันนี้ {todayLogs.length}
            </span>
            {activeCoordTodayCount > 0 && (
              <span className="px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold bg-amber-400 text-slate-950 whitespace-nowrap">
                รอประสาน {activeCoordTodayCount}
              </span>
            )}
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
            )}
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintDailyReport}
              title="พิมพ์สรุปประวัติการส่งต่อประจำวัน (A4)"
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">พิมพ์รายงาน</span>
            </button>
            {filteredLogs.length > 0 && (
              <button
                type="button"
                onClick={() => downloadDailyReferCsv(filteredLogs, activeExportLabel)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ส่งออก CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddModal}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>บันทึกส่งต่อ</span>
            </button>
          </div>
        </div>

        {expanded && (
          <div className="p-3.5 sm:p-4 space-y-3">
            {/* Date & Filter Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className={`inline-flex p-1 rounded-lg border overflow-x-auto ${
                    lowLightMode
                      ? 'bg-slate-900 border-slate-700'
                      : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  {(
                    [
                      ['today', 'วันนี้'],
                      ['yesterday', 'เมื่อวาน'],
                      ['all', 'ทั้งหมด'],
                    ] as ['today' | 'yesterday' | 'all', string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDateFilterMode(mode)}
                      className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        dateFilterMode === mode
                          ? lowLightMode
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-[#0F294A] shadow-xs'
                          : lowLightMode
                            ? 'text-slate-300 hover:text-white'
                            : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[36px] rounded-lg border text-xs ${
                    lowLightMode
                      ? 'border-slate-700 bg-slate-900 text-slate-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <CalendarDays
                    className={`w-3.5 h-3.5 shrink-0 ${
                      lowLightMode ? 'text-blue-300' : 'text-[#0F294A]'
                    }`}
                  />
                  <input
                    type="date"
                    value={datePickerValue}
                    onChange={(e) => {
                      setCustomDate(e.target.value);
                      setDateFilterMode('custom');
                    }}
                    aria-label="เลือกวันที่ดูประวัติส่งต่อ"
                    className={`bg-transparent text-xs font-mono-tabular focus:outline-none cursor-pointer ${
                      lowLightMode ? 'color-scheme-dark text-slate-100' : ''
                    }`}
                  />
                </label>

                <select
                  value={hospitalFilter}
                  onChange={(e) =>
                    setHospitalFilter(e.target.value as 'all' | ReferDestinationHospital)
                  }
                  aria-label="กรองตามโรงพยาบาลแม่ข่าย"
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    lowLightMode
                      ? 'border-slate-700 bg-slate-900 text-slate-100'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <option value="all">ทุกโรงพยาบาลแม่ข่าย</option>
                  {REFER_HOSPITAL_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ค้นหาคิว, อาการ, รพ., ผู้ประสาน..."
                    className={`w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                      lowLightMode
                        ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  />
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    title="ล้างตัวกรองทั้งหมด"
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                      lowLightMode
                        ? 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ล้าง</span>
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Daily Status Summary Filter Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(
                [
                  {
                    key: 'all' as const,
                    label: 'รายการทั้งหมด',
                    count: statusSummary.total,
                    baseLight: 'bg-slate-50 border-slate-200/80 text-slate-700',
                    activeLight: 'bg-[#0F294A] border-[#0F294A] text-white',
                    baseDark: 'bg-slate-900 border-slate-700 text-slate-200',
                    activeDark: 'bg-blue-600 border-blue-400 text-white',
                  },
                  {
                    key: 'กำลังประสานปลายทาง' as const,
                    label: 'กำลังประสาน',
                    count: statusSummary.coord,
                    baseLight: 'bg-amber-50/70 border-amber-200 text-amber-950',
                    activeLight: 'bg-amber-500 border-amber-600 text-slate-950',
                    baseDark: 'bg-amber-950/50 border-amber-700 text-amber-200',
                    activeDark: 'bg-amber-400 border-amber-200 text-slate-950',
                  },
                  {
                    key: 'ส่งตัวออกเดินทางแล้ว' as const,
                    label: 'ออกเดินทางแล้ว',
                    count: statusSummary.transit,
                    baseLight: 'bg-blue-50/70 border-blue-200 text-blue-950',
                    activeLight: 'bg-blue-700 border-blue-800 text-white',
                    baseDark: 'bg-blue-950/50 border-blue-700 text-blue-200',
                    activeDark: 'bg-blue-500 border-blue-300 text-white',
                  },
                  {
                    key: 'ปลายทางรับผู้ป่วยแล้ว' as const,
                    label: 'รับผู้ป่วยแล้ว',
                    count: statusSummary.received,
                    baseLight: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
                    activeLight: 'bg-emerald-700 border-emerald-800 text-white',
                    baseDark: 'bg-emerald-950/50 border-emerald-700 text-emerald-200',
                    activeDark: 'bg-emerald-500 border-emerald-300 text-slate-950',
                  },
                ]
              ).map((tile) => {
                const isSelected = statusFilter === tile.key;
                const style = lowLightMode
                  ? isSelected
                    ? tile.activeDark
                    : tile.baseDark
                  : isSelected
                    ? tile.activeLight
                    : tile.baseLight;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setStatusFilter((prev) =>
                        tile.key === 'all' ? 'all' : prev === tile.key ? 'all' : tile.key,
                      )
                    }
                    className={`min-h-[40px] px-3 py-2 rounded-lg border flex items-center justify-between transition-colors cursor-pointer ${style}`}
                  >
                    <span className="font-medium truncate">{tile.label}</span>
                    <span className="font-bold font-mono-tabular whitespace-nowrap ml-2">
                      {tile.count} ราย
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Destination Hospital Breakdown Strip */}
            {hospitalBreakdown.length > 0 && (
              <div
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg border text-[11px] ${
                  lowLightMode
                    ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span className="font-semibold shrink-0">ปลายทางที่ส่งต่อ:</span>
                {hospitalBreakdown.map(([hosp, count]) => (
                  <button
                    key={hosp}
                    type="button"
                    onClick={() =>
                      setHospitalFilter((prev) => (prev === hosp ? 'all' : hosp))
                    }
                    className={`font-medium inline-flex items-center gap-1 cursor-pointer hover:underline ${
                      hospitalFilter === hosp
                        ? lowLightMode
                          ? 'text-emerald-300 font-bold'
                          : 'text-[#0F294A] font-bold'
                        : ''
                    }`}
                  >
                    <span>{hosp}</span>
                    <span className="font-mono-tabular font-bold">({count})</span>
                  </button>
                ))}
              </div>
            )}

            {/* Referral History List */}
            {filteredLogs.length === 0 ? (
              <div
                className={`p-6 text-center rounded-lg border border-dashed text-xs space-y-2 ${
                  lowLightMode
                    ? 'border-slate-700 bg-slate-900/50 text-slate-400'
                    : 'border-slate-300 bg-slate-50 text-slate-500'
                }`}
              >
                <p>
                  ยังไม่มีประวัติการส่งต่อผู้ป่วยตามวันที่/ตัวกรองที่เลือก กดปุ่ม &ldquo;บันทึกส่งต่อ&rdquo; เพื่อเริ่มบันทึกเคสส่งต่อโรงพยาบาลแม่ข่าย
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      lowLightMode
                        ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    ล้างตัวกรอง
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLogs.map((entry) => {
                  const stStyle = STATUS_STYLE[entry.status];
                  const isCopied = copiedId === entry.id;
                  const isEditingNote = editingNoteId === entry.id;
                  const canEditEntry = canUpdateStatus || !entry.syncedToCloud;
                  return (
                    <article
                      key={entry.id}
                      className={`rounded-lg border p-3 flex flex-col gap-2.5 transition-colors ${
                        lowLightMode
                          ? 'border-slate-700 bg-slate-900 hover:border-slate-500'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="shrink-0 flex flex-col items-center gap-1 pt-0.5">
                            <TriageBadge level={entry.triageLevel} variant="compact" />
                            <span
                              className={`text-[11px] font-mono-tabular font-semibold ${
                                lowLightMode ? 'text-slate-300' : 'text-slate-600'
                              }`}
                            >
                              {entry.referTime} น.
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              <span
                                className={`font-bold ${
                                  lowLightMode ? 'text-emerald-300' : 'text-[#0F294A]'
                                }`}
                              >
                                {entry.destinationHospital}
                              </span>
                              {entry.patientQueueCode && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono-tabular font-semibold ${
                                    lowLightMode
                                      ? 'bg-slate-700 text-white'
                                      : 'bg-slate-900 text-white'
                                  }`}
                                >
                                  {entry.patientQueueCode}
                                </span>
                              )}
                              <span
                                className={`font-semibold ${
                                  lowLightMode ? 'text-slate-100' : 'text-slate-900'
                                }`}
                              >
                                {entry.patientLabel}
                              </span>
                              <span
                                className={`text-[11px] font-mono-tabular ${
                                  lowLightMode ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                · {entry.referDate}
                              </span>
                              <span
                                title={
                                  entry.syncedToCloud
                                    ? 'ซิงก์ Cloud ข้ามเวรแล้ว'
                                    : 'บันทึกไว้บนเครื่องนี้'
                                }
                                className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                  entry.syncedToCloud
                                    ? lowLightMode
                                      ? 'text-emerald-300'
                                      : 'text-emerald-700'
                                    : lowLightMode
                                      ? 'text-amber-300'
                                      : 'text-amber-700'
                                }`}
                              >
                                {entry.syncedToCloud ? (
                                  <Cloud className="w-3 h-3" />
                                ) : (
                                  <HardDrive className="w-3 h-3" />
                                )}
                                <span>{entry.syncedToCloud ? 'Cloud' : 'Local'}</span>
                              </span>
                            </div>

                            <p
                              className={`text-xs sm:text-sm leading-snug ${
                                lowLightMode ? 'text-slate-100' : 'text-slate-800'
                              }`}
                            >
                              {entry.diagnosisOrReason}
                            </p>

                            <div
                              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${
                                lowLightMode ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              <span>การนำส่ง: {entry.transportType}</span>
                              <span aria-hidden="true">·</span>
                              <span>ผู้ประสาน: {entry.authorName}</span>
                              {entry.notes && !isEditingNote && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-medium ${
                                      lowLightMode ? 'text-slate-200' : 'text-slate-700'
                                    }`}
                                  >
                                    หมายเหตุ: {entry.notes}
                                  </span>
                                </>
                              )}
                              {savedNoteId === entry.id && (
                                <span className="text-emerald-600 font-semibold inline-flex items-center gap-0.5">
                                  <Check className="w-3 h-3" /> บันทึกหมายเหตุแล้ว
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                          <select
                            value={entry.status}
                            onChange={(e) =>
                              onUpdateStatus(entry.id, e.target.value as ReferLogStatus)
                            }
                            disabled={!canEditEntry}
                            aria-label={`อัปเดตสถานะส่งต่อ ${entry.patientLabel}`}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60 ${stStyle.badge}`}
                          >
                            {REFER_STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt}
                                value={opt}
                                className="bg-white text-slate-900"
                              >
                                {opt}
                              </option>
                            ))}
                          </select>

                          {onUpdateNotes && canEditEntry && (
                            <button
                              type="button"
                              onClick={() =>
                                isEditingNote
                                  ? setEditingNoteId(null)
                                  : handleStartEditNote(entry)
                              }
                              title="เพิ่มหรือแก้ไขหมายเหตุการประสานงาน"
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                isEditingNote
                                  ? 'bg-blue-700 border-blue-700 text-white'
                                  : lowLightMode
                                    ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                              <span className="hidden sm:inline">หมายเหตุ</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleCopyLog(entry)}
                            title="คัดลอกสรุปส่งต่อรายนี้"
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : lowLightMode
                                  ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {isCopied ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{isCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteLog(entry.id)}
                              title="ลบรายการส่งต่อ"
                              className={`min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border cursor-pointer ${
                                lowLightMode
                                  ? 'border-slate-600 bg-slate-800 text-slate-300 hover:text-red-300 hover:border-red-400'
                                  : 'border-slate-300 bg-white text-slate-500 hover:text-red-700 hover:border-red-300'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditingNote && onUpdateNotes && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveEditNote(entry.id);
                          }}
                          className={`pt-2 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
                            lowLightMode ? 'border-slate-700' : 'border-slate-200'
                          }`}
                        >
                          <input
                            type="text"
                            value={editingNoteDraft}
                            onChange={(e) => setEditingNoteDraft(e.target.value)}
                            maxLength={400}
                            autoFocus
                            placeholder="บันทึกเพิ่มเติม เช่น ชื่อแพทย์ผู้รับเคส เตียงที่รับ เวลาออกรถ..."
                            className={`flex-1 min-h-[36px] px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                              lowLightMode
                                ? 'border-slate-600 bg-slate-950 text-slate-100'
                                : 'border-slate-300 bg-slate-50 text-slate-900'
                            }`}
                          />
                          <div className="flex items-center gap-1.5 justify-end shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                lowLightMode
                                  ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                              ยกเลิก
                            </button>
                            <button
                              type="submit"
                              className="min-h-[36px] px-3.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              บันทึก
                            </button>
                          </div>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
