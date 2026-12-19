import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPen,
  Copy,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { SHIFT_META } from '../data/rosterGenerator';
import { HandoverPriority, ShiftHandoverNote, ShiftKey } from '../types/er';
import { copyTextToClipboard } from '../utils/referSummary';

const PRIORITY_STYLE: Record<
  HandoverPriority,
  { label: string; badge: string; card: string }
> = {
  urgent: {
    label: 'ด่วนมาก',
    badge: 'bg-red-700 text-white',
    card: 'bg-red-50/70 border-red-300',
  },
  high: {
    label: 'สำคัญ',
    badge: 'bg-amber-400 text-slate-950',
    card: 'bg-amber-50/60 border-amber-300',
  },
  normal: {
    label: 'ทั่วไป',
    badge: 'bg-slate-700 text-white',
    card: 'bg-white border-slate-200',
  },
};

interface ShiftHandoverPanelProps {
  notes: ShiftHandoverNote[];
  canAcknowledge: boolean;
  canDelete: boolean;
  hospitalName?: string;
  currentShiftDoctor?: {
    doctorName: string;
    backupDoctorName: string;
    shiftLabel: string;
    timeRange: string;
    ext: string;
  };
  onOpenAddModal: (patientQueueCode?: string) => void;
  onAcknowledgeNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
}

export function ShiftHandoverPanel({
  notes,
  canAcknowledge,
  canDelete,
  hospitalName = 'โรงพยาบาลดอนพุด จังหวัดสระบุรี',
  currentShiftDoctor,
  onOpenAddModal,
  onAcknowledgeNote,
  onDeleteNote,
}: ShiftHandoverPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftKey>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const unackCount = useMemo(
    () => notes.filter((n) => !n.acknowledged).length,
    [notes],
  );
  const urgentUnackCount = useMemo(
    () => notes.filter((n) => !n.acknowledged && n.priority === 'urgent').length,
    [notes],
  );

  const visibleNotes = useMemo(() => {
    return notes
      .filter((n) => shiftFilter === 'all' || n.shiftKey === shiftFilter)
      .sort((a, b) => {
        if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
        const rank: Record<HandoverPriority, number> = {
          urgent: 0,
          high: 1,
          normal: 2,
        };
        if (rank[a.priority] !== rank[b.priority]) {
          return rank[a.priority] - rank[b.priority];
        }
        return b.createdAtIso.localeCompare(a.createdAtIso);
      });
  }, [notes, shiftFilter]);

  const handleCopyNote = async (note: ShiftHandoverNote) => {
    const line = [
      `[ส่งเวร ER · ${SHIFT_META[note.shiftKey].label} · ${PRIORITY_STYLE[note.priority].label}]`,
      `ประเภท: ${note.category}${note.patientQueueCode ? ` · เคส ${note.patientQueueCode}` : ''}`,
      note.message,
      `ผู้บันทึก: ${note.authorName} (${note.authorRole}) · ${new Date(note.createdAtIso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`,
    ].join('\n');
    const ok = await copyTextToClipboard(line);
    if (ok) {
      setCopiedId(note.id);
      setTimeout(() => setCopiedId((prev) => (prev === note.id ? null : prev)), 2000);
    }
  };

  const handlePrintShiftSheet = () => {
    document.body.classList.add('printing-handover');
    const cleanup = () => {
      document.body.classList.remove('printing-handover');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  };

  const shiftReportTitle =
    shiftFilter === 'all'
      ? 'ทุกผลัดเวร (เช้า · บ่าย · ดึก)'
      : `${SHIFT_META[shiftFilter].label} (${SHIFT_META[shiftFilter].timeRange})`;

  const visibleUrgentCount = visibleNotes.filter((n) => n.priority === 'urgent').length;
  const visibleHighCount = visibleNotes.filter((n) => n.priority === 'high').length;
  const visibleUnackCount = visibleNotes.filter((n) => !n.acknowledged).length;

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="hidden handover-print-only bg-white text-slate-900 p-6 font-sans">
            {/* Official Hospital Header */}
            <header className="border-b-2 border-[#0F294A] pb-3 mb-4 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-600">
                  งานอุบัติเหตุและฉุกเฉิน (ER) · {hospitalName}
                </div>
                <h1 className="text-xl font-bold text-[#0F294A] mt-0.5">
                  แบบรายงานสรุปหมายเหตุส่งเวรประจำผลัด (Shift Handover Sheet)
                </h1>
                <div className="text-xs text-slate-700 mt-1">
                  <span className="font-bold">ผลัดเวร:</span> {shiftReportTitle}
                  {currentShiftDoctor ? (
                    <>
                      {' · '}
                      <span className="font-bold">แพทย์เวร ER:</span>{' '}
                      {currentShiftDoctor.doctorName} (ต่อ {currentShiftDoctor.ext})
                    </>
                  ) : null}
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600 shrink-0 font-mono-tabular">
                <div className="font-bold text-slate-900">
                  {new Date().toLocaleDateString('th-TH', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
                <div>
                  พิมพ์เมื่อ{' '}
                  {new Date().toLocaleTimeString('th-TH', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  น.
                </div>
              </div>
            </header>

            {/* Summary Metrics Row */}
            <div className="grid grid-cols-4 gap-2 mb-4 text-xs">
              <div className="border border-slate-300 rounded-md px-3 py-2 bg-slate-50">
                <div className="text-[10px] text-slate-600">รายการทั้งหมด</div>
                <div className="text-lg font-bold font-mono-tabular text-slate-900">
                  {visibleNotes.length}
                </div>
              </div>
              <div className="border border-red-300 rounded-md px-3 py-2 bg-red-50">
                <div className="text-[10px] text-red-800 font-semibold">ด่วนมาก</div>
                <div className="text-lg font-bold font-mono-tabular text-red-800">
                  {visibleUrgentCount}
                </div>
              </div>
              <div className="border border-amber-300 rounded-md px-3 py-2 bg-amber-50">
                <div className="text-[10px] text-amber-900 font-semibold">สำคัญ</div>
                <div className="text-lg font-bold font-mono-tabular text-amber-900">
                  {visibleHighCount}
                </div>
              </div>
              <div className="border border-slate-300 rounded-md px-3 py-2 bg-white">
                <div className="text-[10px] text-slate-600 font-semibold">รอรับทราบ</div>
                <div className="text-lg font-bold font-mono-tabular text-slate-900">
                  {visibleUnackCount}
                </div>
              </div>
            </div>

            {/* Formal Handover Table */}
            <table className="w-full border-collapse text-xs mb-5">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-400 px-2 py-2 text-center w-9">ที่</th>
                  <th className="border border-slate-400 px-2 py-2 text-left w-24">ผลัด / เวลา</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-20">ระดับ</th>
                  <th className="border border-slate-400 px-2 py-2 text-left w-28">ประเภท / คิว</th>
                  <th className="border border-slate-400 px-2 py-2 text-left">
                    รายละเอียดส่งเวรและคำสั่งการ
                  </th>
                  <th className="border border-slate-400 px-2 py-2 text-left w-28">ผู้บันทึก</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">
                    สถานะ / รับทราบ
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleNotes.length === 0 ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={`blank-${idx}`} className="h-11">
                      <td className="border border-slate-300 px-2 py-2 text-center text-slate-400 font-mono-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2 py-2" />
                      <td className="border border-slate-300 px-2 py-2" />
                      <td className="border border-slate-300 px-2 py-2" />
                      <td className="border border-slate-300 px-2 py-2 text-slate-300 text-[11px]">
                        {idx === 0 ? 'ยังไม่มีรายการบันทึกในระบบ — ใช้เขียนเพิ่มเติมด้วยลายมือ' : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-2" />
                      <td className="border border-slate-300 px-2 py-2" />
                    </tr>
                  ))
                ) : (
                  visibleNotes.map((note, idx) => (
                    <tr key={note.id} className="align-top">
                      <td className="border border-slate-400 px-2 py-2 text-center font-mono-tabular font-semibold">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        <div className="font-semibold">{SHIFT_META[note.shiftKey].label}</div>
                        <div className="text-[11px] font-mono-tabular text-slate-600">
                          {new Date(note.createdAtIso).toLocaleTimeString('th-TH', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          น.
                        </div>
                      </td>
                      <td className="border border-slate-400 px-2 py-2 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-bold ${
                            note.priority === 'urgent'
                              ? 'bg-red-700 text-white'
                              : note.priority === 'high'
                                ? 'bg-amber-300 text-slate-950'
                                : 'bg-slate-200 text-slate-900'
                          }`}
                        >
                          {PRIORITY_STYLE[note.priority].label}
                        </span>
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        <div className="font-medium">{note.category}</div>
                        {note.patientQueueCode && (
                          <div className="text-[11px] font-mono-tabular font-bold text-[#0F294A] mt-0.5">
                            คิว: {note.patientQueueCode}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-400 px-2 py-2 leading-relaxed whitespace-pre-wrap">
                        {note.message}
                      </td>
                      <td className="border border-slate-400 px-2 py-2">
                        <div className="font-semibold">{note.authorName}</div>
                        <div className="text-[11px] text-slate-600">({note.authorRole})</div>
                      </td>
                      <td className="border border-slate-400 px-2 py-2 text-center text-[11px]">
                        {note.acknowledged ? (
                          <div>
                            <div className="font-bold text-emerald-800">✓ รับทราบ</div>
                            {note.acknowledgedBy && (
                              <div className="text-slate-600 mt-0.5">{note.acknowledgedBy}</div>
                            )}
                          </div>
                        ) : (
                          <div className="text-slate-500">☐ รอรับทราบ</div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* Handwritten Notes Section for Shift Briefing */}
            <div className="print-break-inside-avoid border border-slate-400 rounded-md p-3 mb-6">
              <div className="text-xs font-bold text-[#0F294A] mb-2">
                บันทึกเพิ่มเติม / คำสั่งการด่วนระหว่างส่งเวร (เขียนด้วยลายมือ):
              </div>
              <div className="space-y-5 pt-1">
                <div className="border-b border-dotted border-slate-400" />
                <div className="border-b border-dotted border-slate-400" />
                <div className="border-b border-dotted border-slate-400" />
              </div>
            </div>

            {/* Official Sign-off Area */}
            <div className="print-break-inside-avoid grid grid-cols-3 gap-6 text-xs text-slate-800 pt-2">
              {[
                { title: 'ผู้ส่งเวร (แพทย์ / พยาบาล)' },
                { title: 'ผู้รับเวร (แพทย์ / พยาบาล)' },
                { title: 'หัวหน้าเวร / พยาบาลควบคุมเวร' },
              ].map((sig) => (
                <div key={sig.title} className="text-center space-y-5">
                  <div className="font-semibold">{sig.title}</div>
                  <div>ลงชื่อ ...........................................</div>
                  <div>( ................................................... )</div>
                  <div className="text-[11px] text-slate-600">
                    เวลา .......... : .......... น.
                  </div>
                </div>
              ))}
            </div>

            <footer className="mt-6 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
              <span>เอกสารส่งเวรประจำผลัด · งานอุบัติเหตุและฉุกเฉิน {hospitalName}</span>
              <span>พิมพ์จากระบบบริหารจัดการห้องฉุกเฉิน</span>
            </footer>
          </div>,
          document.body,
        )
      : null;

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="bg-[#0F294A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left cursor-pointer min-w-0"
        >
          <ClipboardPen className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="text-sm font-semibold truncate">
            บันทึกส่งเวร / ข้อความสั่งการด่วน (Shift Handover)
          </span>
          {unackCount > 0 && (
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-mono-tabular font-bold whitespace-nowrap ${
                urgentUnackCount > 0
                  ? 'bg-red-600 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              รอรับทราบ {unackCount}
            </span>
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintShiftSheet}
            title={`พิมพ์สรุปหมายเหตุส่งเวร (${shiftReportTitle})`}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์สรุปส่งเวร</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAddModal('')}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มบันทึกส่งเวร</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3.5 sm:p-4 space-y-3">
          {/* Shift Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 overflow-x-auto">
              {(
                [
                  ['all', 'ทุกผลัดเวร'],
                  ['morning', 'เวรเช้า'],
                  ['afternoon', 'เวรบ่าย'],
                  ['night', 'เวรดึก'],
                ] as ['all' | ShiftKey, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setShiftFilter(key)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    shiftFilter === key
                      ? 'bg-white text-[#0F294A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="text-[11px] text-slate-500 font-mono-tabular">
              แสดง {visibleNotes.length} รายการ
            </div>
          </div>

          {visibleNotes.length === 0 ? (
            <div className="p-6 text-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
              ยังไม่มีบันทึกส่งเวรในผลัดที่เลือก กดปุ่ม &ldquo;เพิ่มบันทึกส่งเวร&rdquo; เพื่อแจ้งคำสั่งการด่วนหรือส่งต่อเคสสำคัญ
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {visibleNotes.map((note) => {
                const pStyle = PRIORITY_STYLE[note.priority];
                const isCopied = copiedId === note.id;
                return (
                  <article
                    key={note.id}
                    className={`rounded-lg border p-3 flex flex-col justify-between gap-2.5 transition-opacity ${
                      note.acknowledged
                        ? 'bg-slate-50 border-slate-200 opacity-75'
                        : pStyle.card
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded font-bold whitespace-nowrap ${pStyle.badge}`}
                        >
                          {pStyle.label}
                        </span>
                        <span className="font-semibold text-slate-800 whitespace-nowrap">
                          {SHIFT_META[note.shiftKey].label}
                        </span>
                        <span className="text-slate-500">· {note.category}</span>
                        {note.patientQueueCode && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0F294A] text-white font-mono-tabular font-bold">
                            {note.patientQueueCode}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                        {note.message}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                      <div className="text-slate-600 min-w-0">
                        <span className="font-semibold text-slate-800">
                          {note.authorName}
                        </span>{' '}
                        ({note.authorRole}) ·{' '}
                        <span className="font-mono-tabular">
                          {new Date(note.createdAtIso).toLocaleTimeString('th-TH', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {note.acknowledged && note.acknowledgedBy && (
                          <span className="block text-emerald-700 font-medium">
                            รับทราบโดย {note.acknowledgedBy}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyNote(note)}
                          title="คัดลอกข้อความส่งเวร"
                          className={`min-h-[34px] px-2 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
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

                        {!note.acknowledged && (
                          <button
                            type="button"
                            onClick={() => onAcknowledgeNote(note.id)}
                            disabled={!canAcknowledge && note.syncedToCloud}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#0F294A] hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Check className="w-3 h-3" />
                            <span>รับทราบ</span>
                          </button>
                        )}

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            title="ลบบันทึกส่งเวร"
                            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded border border-slate-300 bg-white text-slate-500 hover:text-red-700 hover:border-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
      {printPortal}
    </section>
  );
}
