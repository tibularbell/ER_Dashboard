import { useMemo, useState } from 'react';
import {
  Ambulance,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Plus,
  Search,
  Trash2,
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
  canUpdateStatus: boolean;
  canDelete: boolean;
  onOpenAddModal: () => void;
  onUpdateStatus: (logId: string, status: ReferLogStatus) => void;
  onDeleteLog: (logId: string) => void;
}

export function DailyReferLogPanel({
  logs,
  canUpdateStatus,
  canDelete,
  onOpenAddModal,
  onUpdateStatus,
  onDeleteLog,
}: DailyReferLogPanelProps) {
  const todayStr = useMemo(() => formatDateLocal(0), []);
  const yesterdayStr = useMemo(() => formatDateLocal(-1), []);

  const [expanded, setExpanded] = useState(true);
  const [dateFilterMode, setDateFilterMode] = useState<'today' | 'yesterday' | 'custom' | 'all'>('today');
  const [customDate, setCustomDate] = useState(todayStr);
  const [hospitalFilter, setHospitalFilter] = useState<'all' | ReferDestinationHospital>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.referDate === todayStr),
    [logs, todayStr],
  );
  const activeCoordTodayCount = useMemo(
    () => todayLogs.filter((l) => l.status === 'กำลังประสานปลายทาง').length,
    [todayLogs],
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs
      .filter((entry) => {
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
      })
      .sort((a, b) => {
        if (a.referDate !== b.referDate) return b.referDate.localeCompare(a.referDate);
        if (a.referTime !== b.referTime) return b.referTime.localeCompare(a.referTime);
        return b.createdAtIso.localeCompare(a.createdAtIso);
      });
  }, [logs, dateFilterMode, todayStr, yesterdayStr, customDate, hospitalFilter, searchQuery]);

  const statusSummary = useMemo(() => {
    let coord = 0;
    let transit = 0;
    let received = 0;
    for (const r of filteredLogs) {
      if (r.status === 'กำลังประสานปลายทาง') coord += 1;
      else if (r.status === 'ส่งตัวออกเดินทางแล้ว') transit += 1;
      else if (r.status === 'ปลายทางรับผู้ป่วยแล้ว') received += 1;
    }
    return { total: filteredLogs.length, coord, transit, received };
  }, [filteredLogs]);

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

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="bg-[#0F294A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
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

        <div className="flex items-center gap-2 shrink-0">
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
              <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 overflow-x-auto">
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
                        ? 'bg-white text-[#0F294A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
                <CalendarDays className="w-3.5 h-3.5 text-[#0F294A] shrink-0" />
                <input
                  type="date"
                  value={dateFilterMode === 'custom' ? customDate : todayStr}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    setDateFilterMode('custom');
                  }}
                  aria-label="เลือกวันที่ดูประวัติส่งต่อ"
                  className="bg-transparent text-xs font-mono-tabular focus:outline-none cursor-pointer"
                />
              </label>

              <select
                value={hospitalFilter}
                onChange={(e) =>
                  setHospitalFilter(e.target.value as 'all' | ReferDestinationHospital)
                }
                aria-label="กรองตามโรงพยาบาลแม่ข่าย"
                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">ทุกโรงพยาบาลแม่ข่าย</option>
                {REFER_HOSPITAL_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาคิว, อาการ, รพ., ผู้ประสาน..."
                className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Daily Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <span className="text-slate-600">รายการที่แสดง</span>
              <span className="font-bold font-mono-tabular text-slate-900">
                {statusSummary.total} ราย
              </span>
            </div>
            <div className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <span className="text-amber-900">กำลังประสาน</span>
              <span className="font-bold font-mono-tabular text-amber-950">
                {statusSummary.coord} ราย
              </span>
            </div>
            <div className="px-3 py-2 rounded-lg bg-blue-50/70 border border-blue-200 flex items-center justify-between">
              <span className="text-blue-900">ออกเดินทางแล้ว</span>
              <span className="font-bold font-mono-tabular text-blue-950">
                {statusSummary.transit} ราย
              </span>
            </div>
            <div className="px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
              <span className="text-emerald-900">รับผู้ป่วยแล้ว</span>
              <span className="font-bold font-mono-tabular text-emerald-950">
                {statusSummary.received} ราย
              </span>
            </div>
          </div>

          {/* Referral History List */}
          {filteredLogs.length === 0 ? (
            <div className="p-6 text-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
              ยังไม่มีประวัติการส่งต่อผู้ป่วยตามวันที่/ตัวกรองที่เลือก กดปุ่ม &ldquo;บันทึกส่งต่อ&rdquo; เพื่อเริ่มบันทึกเคสส่งต่อโรงพยาบาลแม่ข่าย
            </div>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((entry) => {
                const stStyle = STATUS_STYLE[entry.status];
                const isCopied = copiedId === entry.id;
                return (
                  <article
                    key={entry.id}
                    className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="shrink-0 flex flex-col items-center gap-1 pt-0.5">
                        <TriageBadge level={entry.triageLevel} variant="compact" />
                        <span className="text-[11px] font-mono-tabular font-semibold text-slate-600">
                          {entry.referTime} น.
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className="font-bold text-[#0F294A]">
                            {entry.destinationHospital}
                          </span>
                          {entry.patientQueueCode && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[11px] font-mono-tabular font-semibold">
                              {entry.patientQueueCode}
                            </span>
                          )}
                          <span className="font-semibold text-slate-900">
                            {entry.patientLabel}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono-tabular">
                            · {entry.referDate}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-800 leading-snug">
                          {entry.diagnosisOrReason}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span>การนำส่ง: {entry.transportType}</span>
                          <span aria-hidden="true">·</span>
                          <span>ผู้ประสาน: {entry.authorName}</span>
                          {entry.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700 font-medium">
                                หมายเหตุ: {entry.notes}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      <select
                        value={entry.status}
                        onChange={(e) =>
                          onUpdateStatus(entry.id, e.target.value as ReferLogStatus)
                        }
                        disabled={!canUpdateStatus && entry.syncedToCloud}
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

                      <button
                        type="button"
                        onClick={() => void handleCopyLog(entry)}
                        title="คัดลอกสรุปส่งต่อรายนี้"
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-700 border-emerald-700 text-white'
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
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-red-700 hover:border-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
