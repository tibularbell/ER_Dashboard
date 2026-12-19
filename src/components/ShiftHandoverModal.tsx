import React, { useState } from 'react';
import { ClipboardPen, X } from 'lucide-react';
import {
  ErActivePatient,
  HandoverCategory,
  HandoverPriority,
  ShiftKey,
} from '../types/er';
import { getCurrentShiftKey, SHIFT_META } from '../data/rosterGenerator';

const QUICK_PROMPTS = [
  'ติดตาม V/S และอาการซ้ำทุก 15–30 นาที',
  'รอผล Lab / เอกซเรย์ CT เพื่อประเมินแผนรักษาต่อ',
  'รอประสานเตียง Ward / เตรียมส่งต่อ รพ.สระบุรี',
  'NPO เตรียมหัตถการ / ประเมินซ้ำหลังให้ยา',
  'แจ้งญาติแล้ว ติดตามการเซ็นยินยอมการรักษา',
];

const CATEGORIES: HandoverCategory[] = [
  'คำสั่งแพทย์',
  'ติดตามอาการ',
  'รอผลตรวจ/ส่งต่อ',
  'ส่งเวรทั่วไป',
];

const PRIORITIES: { id: HandoverPriority; label: string; activeClass: string }[] = [
  {
    id: 'urgent',
    label: 'ด่วนมาก (เร่งด่วน)',
    activeClass: 'bg-red-700 text-white border-red-900',
  },
  {
    id: 'high',
    label: 'สำคัญ (ติดตามใกล้ชิด)',
    activeClass: 'bg-amber-400 text-slate-950 border-amber-700',
  },
  {
    id: 'normal',
    label: 'ทั่วไป (รับทราบ)',
    activeClass: 'bg-[#0F294A] text-white border-[#0F294A]',
  },
];

interface ShiftHandoverModalProps {
  patients: ErActivePatient[];
  initialQueueCode?: string;
  defaultAuthorName?: string;
  canPersistCloud: boolean;
  onSaveNote: (params: {
    shiftKey: ShiftKey;
    priority: HandoverPriority;
    category: HandoverCategory;
    patientQueueCode: string;
    message: string;
    authorName: string;
    authorRole: 'แพทย์' | 'พยาบาล' | 'จนท.ER';
  }) => Promise<void>;
  onClose: () => void;
}

export function ShiftHandoverModal({
  patients,
  initialQueueCode = '',
  defaultAuthorName = '',
  canPersistCloud,
  onSaveNote,
  onClose,
}: ShiftHandoverModalProps) {
  const [shiftKey, setShiftKey] = useState<ShiftKey>(() => getCurrentShiftKey());
  const [priority, setPriority] = useState<HandoverPriority>('urgent');
  const [category, setCategory] = useState<HandoverCategory>('คำสั่งแพทย์');
  const [patientQueueCode, setPatientQueueCode] = useState(initialQueueCode);
  const [authorRole, setAuthorRole] = useState<'แพทย์' | 'พยาบาล' | 'จนท.ER'>('พยาบาล');
  const [authorName, setAuthorName] = useState(defaultAuthorName || 'พยาบาลเวร ER');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeList = patients.filter((p) => !p.isArchived);

  const handleAppendPrompt = (promptText: string) => {
    setMessage((prev) => {
      const t = prev.trim();
      if (!t) return promptText;
      if (t.includes(promptText)) return t;
      return `${t} · ${promptText}`;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMsg = message.trim();
    const trimmedAuthor = authorName.trim();
    if (!trimmedMsg) {
      setErrorMsg('กรุณากรอกรายละเอียดหมายเหตุหรือข้อความสั่งการด่วน');
      return;
    }
    if (!trimmedAuthor) {
      setErrorMsg('กรุณาระบุชื่อผู้บันทึกส่งเวร');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onSaveNote({
        shiftKey,
        priority,
        category,
        patientQueueCode,
        message: trimmedMsg.slice(0, 500),
        authorName: trimmedAuthor.slice(0, 100),
        authorRole,
      });
      onClose();
    } catch {
      setErrorMsg('บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-slate-200 overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto my-2 sm:hidden shrink-0" />

        {/* Header */}
        <div className="bg-[#0F294A] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardPen className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                บันทึกส่งเวร / คำสั่งการด่วน (Shift Handover)
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {canPersistCloud
                  ? 'ซิงค์เรียลไทม์ไปยังหน้าจอทุกเครื่องในห้องฉุกเฉิน'
                  : 'บันทึกบนอุปกรณ์นี้ (เข้าสู่ระบบบุคลากรเพื่อซิงค์ทุกจอ)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Shift & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="handover-shift"
                className="block font-semibold text-slate-700 mb-1"
              >
                ผลัดเวร
              </label>
              <select
                id="handover-shift"
                value={shiftKey}
                onChange={(e) => setShiftKey(e.target.value as ShiftKey)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(['morning', 'afternoon', 'night'] as ShiftKey[]).map((sk) => (
                  <option key={sk} value={sk}>
                    {SHIFT_META[sk].label} ({SHIFT_META[sk].timeRange})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="handover-category"
                className="block font-semibold text-slate-700 mb-1"
              >
                ประเภทข้อความ
              </label>
              <select
                id="handover-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as HandoverCategory)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="font-semibold text-slate-700 mb-1.5">ระดับความสำคัญ</div>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPriority(item.id)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    priority === item.id
                      ? item.activeClass
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Linked Patient (optional) */}
          <div>
            <label
              htmlFor="handover-patient"
              className="block font-semibold text-slate-700 mb-1"
            >
              อ้างอิงเคสผู้ป่วยใน ER (ถ้ามี)
            </label>
            <select
              id="handover-patient"
              value={patientQueueCode}
              onChange={(e) => setPatientQueueCode(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">— บันทึกทั่วไปประจำผลัดเวร —</option>
              {activeList.map((p) => (
                <option key={p.id} value={p.queueCode}>
                  {p.queueCode} · T{p.triageLevel} · {p.bedLabel} · {p.maskedLabel} ({p.chiefComplaint.slice(0, 28)})
                </option>
              ))}
            </select>
          </div>

          {/* Message */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="handover-msg"
                className="font-semibold text-slate-700"
              >
                หมายเหตุ / คำสั่งการด่วนสำหรับเวรถัดไป
              </label>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {message.length}/500
              </span>
            </div>
            <textarea
              id="handover-msg"
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="ระบุคำสั่งการรักษา สิ่งที่ต้องติดตามด่วน ผลตรวจที่รอ หรือการประสานญาติ/ส่งต่อ..."
              className="w-full p-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAppendPrompt(q)}
                  className="min-h-[34px] px-2.5 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  + {q}
                </button>
              ))}
            </div>
          </div>

          {/* Author Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="handover-role"
                className="block font-semibold text-slate-700 mb-1"
              >
                บทบาทผู้บันทึก
              </label>
              <select
                id="handover-role"
                value={authorRole}
                onChange={(e) =>
                  setAuthorRole(e.target.value as 'แพทย์' | 'พยาบาล' | 'จนท.ER')
                }
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="พยาบาล">พยาบาล</option>
                <option value="แพทย์">แพทย์</option>
                <option value="จนท.ER">จนท.ER</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="handover-author"
                className="block font-semibold text-slate-700 mb-1"
              >
                ชื่อผู้บันทึก / แพทย์เจ้าของคำสั่ง
              </label>
              <input
                id="handover-author"
                type="text"
                maxLength={100}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="เช่น พว.วิภาดา แสงทอง / นพ.สมชาย ใจดี"
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกส่งต่อระหว่างเวร'}
          </button>
        </div>
      </form>
    </div>
  );
}
