import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  MonitorSmartphone,
  Printer,
  RotateCcw,
  Server,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { ErTargetConfig } from '../types/er';
import { downloadCsvTemplate } from '../utils/csvHelper';
import { copyTextToClipboard } from '../utils/referSummary';

interface HospitalAdoptionGuideProps {
  targets: ErTargetConfig;
  onOpenSettings: () => void;
}

const CHECKLIST_STORAGE_KEY = 'donphut_er_adoption_checklist_v1';

const CSV_COLUMNS: {
  name: string;
  required: boolean;
  example: string;
  desc: string;
}[] = [
  { name: 'day', required: true, example: '1–31', desc: 'วันที่เข้ารับบริการในเดือนนั้น' },
  { name: 'arrival_time', required: false, example: '09:15', desc: 'เวลาลงทะเบียน ER (รูปแบบ HH:MM)' },
  { name: 'triage_level', required: true, example: '1–5', desc: 'ระดับคัดแยก MOPH ED Triage (1=วิกฤต ถึง 5=ไม่เร่งด่วน)' },
  { name: 'doctor_wait_min', required: false, example: '8', desc: 'ระยะเวลารอพบแพทย์ (นาที)' },
  { name: 'los_min', required: true, example: '185', desc: 'ระยะเวลาอยู่ในห้องฉุกเฉินทั้งหมด (นาที)' },
  { name: 'clinic', required: false, example: 'อายุรกรรม', desc: 'แผนกหรือกลุ่มคลินิกที่รับผิดชอบ' },
  { name: 'diagnosis', required: false, example: 'Chest pain (R07.4)', desc: 'การวินิจฉัยโรคหลักและรหัส ICD-10' },
  { name: 'disposition', required: false, example: 'จำหน่ายกลับบ้าน', desc: 'ผลลัพธ์ (จำหน่าย / รับไว้ / ส่งต่อ / ปฏิเสธ / เสียชีวิต)' },
  { name: 'revisit_48h', required: false, example: '0 หรือ 1', desc: 'กลับมาตรวจซ้ำภายใน 48 ชั่วโมง' },
  { name: 'insurance_right', required: false, example: 'สิทธิบัตรทอง (UC)', desc: 'สิทธิ์การรักษา (UC / SSS / ข้าราชการ / พรบ. / ชำระเอง)' },
  { name: 'cost_thb', required: false, example: '2850', desc: 'ประมาณการค่าใช้จ่ายต่อครั้ง (บาท)' },
  { name: 'refer_destination', required: false, example: 'รพ.สระบุรี', desc: 'โรงพยาบาลปลายทางกรณีส่งต่อ (Refer Out)' },
];

const CORE_CAPABILITIES: { title: string; detail: string }[] = [
  {
    title: 'กระดานติดตามผู้ป่วยเรียลไทม์ (Live ER Board)',
    detail:
      'แยกสีและสัญลักษณ์ Triage 1–5 ชัดเจน รองรับโหมดแสงน้อย ER กรองตามโซนปฏิบัติงาน กลุ่มโรคเรื้อรัง (NCDs) และปักหมุด/ติดสถานะพิเศษ เช่น รอผลแล็บ รอเอ็กซเรย์ เตรียม admit',
  },
  {
    title: 'ระบบแจ้งเตือนวิกฤต Triage 1 (เสียง + ภาพกระพริบ)',
    detail:
      'เมื่อมีเคส T1 หน้ากระดานและแถบด้านบนจะกระพริบพร้อมเสียงเตือนอัตโนมัติซ้ำทุก 15 วินาที ตัวนับถอยหลัง ระบบสั่นบนมือถือ และเตือนบนแท็บเบราว์เซอร์จนกว่าเจ้าหน้าที่จะกดรับทราบ',
  },
  {
    title: 'การส่งต่อเวรและส่งต่อผู้ป่วย (Handover & Refer)',
    detail:
      'จดโน้ตส่งเวรและคำสั่งการด่วนแยกผลัด พร้อมพิมพ์ใบรายงานส่งเวรขนาด A4 ได้ในคลิกเดียว คัดลอกข้อความสรุป Refer สำหรับ LINE และบันทึกทะเบียนส่งต่อรายวัน',
  },
  {
    title: 'ตัวชี้วัด ER 16 หมวด & วิเคราะห์อุบัติเหตุจราจร',
    detail:
      'สรุปเวลารอแพทย์ LOS ความแออัด คุณภาพการคัดกรอง (Under/Over-triage) สิทธิ์การรักษา ปลายทาง Refer อุบัติเหตุจราจร/หมวกกันน็อก (10ข) และเปรียบเทียบภาระงานพยาบาล 24 ชม. (12ข)',
  },
  {
    title: 'ตารางเวร สายรัดข้อมือ และรายงานราชการ',
    detail:
      'จัดตารางเวรแพทย์/พยาบาลประจำเดือนพร้อมปุ่มเรียกแพทย์เวร พิมพ์สติ๊กเกอร์สายรัดข้อมือบาร์โค้ด ส่งออกรายงานราชการ PDF A4 และ Excel (8 ชีต) รวมถึง CSV แยกหมวดอุบัติเหตุ',
  },
];

const ROADMAP_STEPS: { step: string; phase: string; title: string; tasks: string[] }[] = [
  {
    step: '01',
    phase: 'วันที่ 1–2',
    title: 'ตั้งค่าข้อมูลพื้นฐานของโรงพยาบาล',
    tasks: [
      'กำหนดชื่อโรงพยาบาล จำนวนเตียง ER และเกณฑ์เวลารอแพทย์ T1–T5 ตามบริบทหน่วยงานในเมนู CSV / HOSxP / เป้าหมาย',
      'ทบทวนเกณฑ์ตัวชี้วัดความแออัด สัดส่วน Under/Over-triage และ Revisit 48 ชม. ให้ตรงกับข้อตกลง สสจ. ของจังหวัด',
    ],
  },
  {
    step: '02',
    phase: 'วันที่ 3–5',
    title: 'นำเข้าข้อมูลย้อนหลังจาก HOSxP ด้วยไฟล์ CSV',
    tasks: [
      'ดาวน์โหลดไฟล์ตัวอย่าง CSV จากระบบและจัดเตรียมรายงานส่งออกจาก HOSxP ให้ตรงชื่อคอลัมน์มาตรฐาน',
      'อัปโหลดข้อมูลย้อนหลังอย่างน้อย 1–3 เดือนเพื่อตรวจเทียบแนวโน้มกราฟและเตรียมนำเสนอในที่ประชุมประจำเดือน',
    ],
  },
  {
    step: '03',
    phase: 'สัปดาห์ที่ 2',
    title: 'เชื่อมต่อคิวสดอัตโนมัติ (HIS Sync)',
    tasks: [
      'ให้ทีม IT ตั้งค่าตัวแปรสภาพแวดล้อม HOSXP_API_KEY บนเซิร์ฟเวอร์เพื่อป้องกันการส่งข้อมูลโดยไม่ได้รับอนุญาต',
      'ตั้งสคริปต์ส่งข้อมูลผู้ป่วยปัจจุบันจาก HOSxP Gateway เข้ามายัง POST /api/hosxp/ingest และตรวจรับผ่านสตรีม SSE',
    ],
  },
  {
    step: '04',
    phase: 'สัปดาห์ที่ 3+',
    title: 'กำหนดสิทธิ์ทีมงานและเปิดใช้งานจริงหน้างาน',
    tasks: [
      'เพิ่มบัญชีผู้ดูแลระบบ (Admin) และบัญชีแพทย์/พยาบาลประจำเวร (Staff) เพื่อแยกสิทธิ์แก้ไขเป้าหมาย ลบรายการ และรับทราบเคส',
      'ติดตั้งจอแสดงผลที่เคาน์เตอร์ ER ทดสอบเสียงเตือน T1 ซักซ้อมการบันทึกส่งเวร และเริ่มใช้รายงาน PDF/Excel ประจำเดือน',
    ],
  },
];

const GO_LIVE_CHECKLIST: { id: string; label: string; group: string }[] = [
  { id: 'cfg-name', group: 'ตั้งค่าระบบ', label: 'เปลี่ยนชื่อโรงพยาบาลและจำนวนเตียง ER ให้ตรงกับหน่วยงานจริง' },
  { id: 'cfg-kpi', group: 'ตั้งค่าระบบ', label: 'ยืนยันเกณฑ์เวลารอแพทย์ T1–T5 และเป้าหมาย สสจ. ประจำจังหวัด' },
  { id: 'csv-test', group: 'ข้อมูล HIS', label: 'ทดสอบนำเข้าไฟล์ CSV จาก HOSxP อย่างน้อย 1 เดือนและตรวจสอบยอดรวม' },
  { id: 'api-key', group: 'ข้อมูล HIS', label: 'ตั้งค่า HOSXP_API_KEY ฝั่งเซิร์ฟเวอร์ก่อนเปิดรับข้อมูลสดจาก Gateway' },
  { id: 'auth-rbac', group: 'ความปลอดภัย', label: 'กำหนดสิทธิ์ Admin และ Staff สำหรับทีมแพทย์/พยาบาลเรียบร้อย' },
  { id: 'pdpa-check', group: 'ความปลอดภัย', label: 'ตรวจสอบว่ากระดานหน้าห้องใช้รหัสคิว/นามแฝง ไม่เปิดเผยชื่อ-สกุลจริง (PDPA)' },
  { id: 'audio-t1', group: 'หน้างาน ER', label: 'เปิดทดสอบเสียงเตือน Triage 1 และปลดล็อกเสียงบนจอทีวี/แท็บเล็ตประจำเวร' },
  { id: 'lowlight', group: 'หน้างาน ER', label: 'ทดสอบความคมชัดป้าย Triage ทั้งโหมดแสงปกติและโหมดแสงน้อย ER' },
  { id: 'handover', group: 'การอบรม', label: 'ซักซ้อมทีมพยาบาลบันทึกส่งเวร ปักหมุดสถานะพิเศษ และพิมพ์ใบส่งเวร A4' },
  { id: 'report-ssj', group: 'การอบรม', label: 'ทดลองพิมพ์รายงานประชุม PDF 16 หมวด และส่งออก Excel/CSV อุบัติเหตุจราจร' },
];

export function HospitalAdoptionGuide({
  targets,
  onOpenSettings,
}: HospitalAdoptionGuideProps) {
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(Array.from(checkedIds)));
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedIds]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetChecklist = () => {
    setCheckedIds(new Set());
  };

  const completedCount = checkedIds.size;
  const progressPct = Math.round((completedCount / GO_LIVE_CHECKLIST.length) * 100);

  const shareSummaryText = [
    `แนะนำระบบบริหารจัดการห้องฉุกเฉิน (ER Dashboard) — ต้นแบบจาก${targets.hospitalName}`,
    '',
    'จุดเด่นที่นำไปปรับใช้ได้ทันที:',
    '1) กระดานติดตามผู้ป่วยเรียลไทม์ แยกโซน โรคเรื้อรัง (NCDs) และสถานะพิเศษ (รอแล็บ/เอ็กซเรย์/เตรียม admit)',
    '2) ระบบแจ้งเตือน Triage 1 กระพริบและเสียงเตือนอัตโนมัติซ้ำทุก 15 วินาทีจนกว่าจะรับทราบ',
    '3) บันทึกส่งเวร (Shift Handover) พร้อมพิมพ์ใบส่งเวร A4 และคัดลอกสรุปส่งต่อ Refer ผ่าน LINE',
    '4) ตัวชี้วัด ER 16 หมวด วิเคราะห์อุบัติเหตุจราจร/หมวกกันน็อก และเปรียบเทียบภาระงานพยาบาล 24 ชม.',
    '5) ส่งออกรายงานราชการ PDF A4, Excel 8 ชีต และ CSV แยกหมวดอุบัติเหตุจราจร รองรับ สสจ.',
    '',
    'การนำไปใช้สำหรับ รพ.อื่น:',
    '- ปรับชื่อ รพ. จำนวนเตียง และเกณฑ์เวลารอแพทย์ T1–T5 ได้ในหน้าตั้งค่า',
    '- นำเข้าข้อมูลจาก HOSxP ได้ทั้งแบบอัปโหลด CSV และเชื่อมต่อคิวสดผ่าน REST API (/api/hosxp/ingest) + SSE',
    '- คำนึงถึง PDPA ใช้รหัสคิว/นามแฝงบนกระดานหน้าห้อง พร้อมแยกสิทธิ์ Admin / Staff',
  ].join('\n');

  const handleCopyPitch = async () => {
    const ok = await copyTextToClipboard(shareSummaryText);
    if (ok) {
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 2400);
    }
  };

  const handlePrintGuide = () => {
    document.body.classList.add('printing-guide');
    const cleanup = () => {
      document.body.classList.remove('printing-guide');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  };

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="hidden guide-print-only bg-white text-slate-900 p-6 font-sans space-y-5">
            <header className="border-b-2 border-[#0F294A] pb-3 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-600">
                  เอกสารต้นแบบการบริหารจัดการห้องฉุกเฉิน · {targets.hospitalName}
                </div>
                <h1 className="text-xl font-bold text-[#0F294A] mt-0.5">
                  คู่มือแนะนำและนำไปปรับใช้สำหรับโรงพยาบาลอื่น
                </h1>
                <div className="text-xs text-slate-600 mt-0.5">
                  ระบบติดตามผู้ป่วย ER เรียลไทม์ ตัวชี้วัด 16 หมวด และการเชื่อมต่อข้อมูล HOSxP
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600 shrink-0 font-mono-tabular">
                <div className="font-bold text-slate-900">ฉบับพร้อมเผยแพร่</div>
                <div>
                  พิมพ์เมื่อ{' '}
                  {new Date().toLocaleDateString('th-TH', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
              </div>
            </header>

            <section className="space-y-2">
              <h2 className="text-sm font-bold text-[#0F294A] border-b border-slate-200 pb-1">
                1. ภาพรวมและความสามารถหลัก
              </h2>
              <ul className="space-y-1.5 text-xs text-slate-800 list-disc pl-5 leading-relaxed">
                {CORE_CAPABILITIES.map((c) => (
                  <li key={c.title}>
                    <span className="font-bold">{c.title}:</span> {c.detail}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-sm font-bold text-[#0F294A] border-b border-slate-200 pb-1">
                2. แผนขั้นตอนนำไปปรับใช้ (4 ระยะ)
              </h2>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {ROADMAP_STEPS.map((st) => (
                  <div
                    key={st.step}
                    className="border border-slate-300 rounded-md p-2.5 print-break-inside-avoid"
                  >
                    <div className="font-bold text-[#0F294A]">
                      ระยะที่ {st.step}: {st.title} ({st.phase})
                    </div>
                    <ul className="mt-1 space-y-1 list-disc pl-4 text-slate-700 leading-relaxed">
                      {st.tasks.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2 print-break-inside-avoid">
              <h2 className="text-sm font-bold text-[#0F294A] border-b border-slate-200 pb-1">
                3. โครงสร้างคอลัมน์ CSV มาตรฐาน (ส่งออกจาก HOSxP)
              </h2>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-400 px-2 py-1.5 text-left">ชื่อคอลัมน์</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center w-16">จำเป็น</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left w-28">ตัวอย่างค่า</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">คำอธิบาย</th>
                  </tr>
                </thead>
                <tbody>
                  {CSV_COLUMNS.map((col) => (
                    <tr key={col.name}>
                      <td className="border border-slate-300 px-2 py-1 font-mono-tabular font-semibold">
                        {col.name}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center">
                        {col.required ? 'บังคับ' : 'เสริม'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono-tabular text-slate-600">
                        {col.example}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{col.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-[11px] text-slate-700 mt-1">
                <strong>จุดเชื่อมต่อข้อมูลสด (IT):</strong> POST <code>/api/hosxp/ingest</code> · SSE{' '}
                <code>/api/hosxp/stream</code> · ป้องกันด้วยตัวแปร <code>HOSXP_API_KEY</code> ฝั่งเซิร์ฟเวอร์
              </div>
            </section>

            <section className="space-y-2 print-break-inside-avoid">
              <h2 className="text-sm font-bold text-[#0F294A] border-b border-slate-200 pb-1">
                4. เช็กลิสต์ก่อนเปิดใช้งานจริง (Go-Live Checklist)
              </h2>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-800">
                {GO_LIVE_CHECKLIST.map((item) => (
                  <div key={item.id} className="flex items-start gap-1.5">
                    <span>{checkedIds.has(item.id) ? '☑' : '☐'}</span>
                    <span>
                      <strong className="text-slate-900">[{item.group}]</strong> {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <footer className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
              <span>คู่มือต้นแบบระบบบริหารจัดการห้องฉุกเฉิน · {targets.hospitalName}</span>
              <span>คำนึงถึงหลัก PDPA: ไม่แสดงชื่อ-สกุลจริงบนหน้ากระดานรวม</span>
            </footer>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold">
                คู่มือแนะนำและนำไปปรับใช้สำหรับโรงพยาบาลอื่น
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                สรุปแนวทางติดตั้ง เตรียมข้อมูลจาก HOSxP มาตรฐานความปลอดภัย PDPA และเช็กลิสต์เปิดใช้งานจริง
                (ต้นแบบจาก {targets.hospitalName})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyPitch()}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                copiedPitch
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              {copiedPitch ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedPitch ? 'คัดลอกข้อความแล้ว!' : 'คัดลอกสรุปส่ง LINE'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintGuide}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์คู่มือ PDF (A4)</span>
            </button>
          </div>
        </div>

        {/* Quick Jump Actions */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            เหมาะสำหรับผู้อำนวยการ หัวหน้าห้องฉุกเฉิน และทีม IT ของโรงพยาบาลชุมชนหรือโรงพยาบาลทั่วไปที่ใช้ระบบ HOSxP
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadCsvTemplate}
              className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0F294A]" />
              ดาวน์โหลดเทมเพลต CSV
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#0F294A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              ไปหน้าตั้งค่า รพ. / HOSxP
            </button>
          </div>
        </div>
      </section>

      {/* Chapter 1: Core Capabilities */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          1. ภาพรวมความสามารถที่โรงพยาบาลอื่นจะได้รับ
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {CORE_CAPABILITIES.map((cap) => (
            <div
              key={cap.title}
              className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5"
            >
              <div className="text-xs font-bold text-slate-900">{cap.title}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{cap.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Chapter 2: Implementation Roadmap */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[#0F294A]" />
          2. ขั้นตอนนำไปปรับใช้ (Roadmap 4 ระยะ)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ROADMAP_STEPS.map((st) => (
            <div
              key={st.step}
              className="p-4 rounded-lg border border-slate-200 bg-white space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#0F294A]">
                  ระยะที่ {st.step} · {st.title}
                </div>
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {st.phase}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4 leading-relaxed">
                {st.tasks.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Chapter 3: HOSxP Data Preparation & API */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            3. การเตรียมข้อมูลจาก HOSxP (รูปแบบ CSV &amp; จุดเชื่อมต่อ API)
          </h3>
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="min-h-[34px] px-3 py-1 rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            โหลดไฟล์ตัวอย่าง CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <th className="py-2 px-2.5 text-left font-semibold">ชื่อคอลัมน์</th>
                <th className="py-2 px-2 text-center font-semibold w-20">สถานะ</th>
                <th className="py-2 px-2.5 text-left font-semibold w-36">ตัวอย่างค่า</th>
                <th className="py-2 px-2.5 text-left font-semibold">คำอธิบาย</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CSV_COLUMNS.map((col) => (
                <tr key={col.name}>
                  <td className="py-2 px-2.5 font-mono-tabular font-semibold text-[#0F294A]">
                    {col.name}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <span
                      className={`text-[11px] font-semibold ${
                        col.required ? 'text-red-700' : 'text-slate-500'
                      }`}
                    >
                      {col.required ? 'บังคับ' : 'เสริม'}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 font-mono-tabular text-slate-600">
                    {col.example}
                  </td>
                  <td className="py-2 px-2.5 text-slate-700">{col.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Server className="w-4 h-4 text-[#0F294A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-900">
                สำหรับทีม IT เชื่อมต่อคิวสดอัตโนมัติ (HOSxP Gateway)
              </div>
              <div className="text-slate-600 font-mono-tabular">
                POST /api/hosxp/ingest · Live SSE: /api/hosxp/stream · ป้องกันด้วยตัวแปร{' '}
                <strong className="text-slate-900">HOSXP_API_KEY</strong> ฝั่งเซิร์ฟเวอร์
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter 4: PDPA, Security & Hardware */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            4. ความปลอดภัยและคุ้มครองข้อมูลส่วนบุคคล (PDPA)
          </h3>
          <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4 leading-relaxed">
            <li>
              <strong>ลดการเปิดเผยตัวตนบนหน้าจอรวม:</strong> กระดานเรียลไทม์แสดงรหัสคิวและนามแฝง
              ไม่ควรแสดงชื่อ-สกุลเต็มหรือเลขบัตรประชาชนบนจอทีวีที่ผู้ป่วยและญาติมองเห็น
            </li>
            <li>
              <strong>การแยกสิทธิ์ผู้ใช้งาน (RBAC):</strong> กำหนดบัญชี Admin สำหรับผู้ดูแลระบบที่แก้ไขเป้าหมายและลบข้อมูลได้
              และบัญชี Staff สำหรับแพทย์/พยาบาลประจำเวร
            </li>
            <li>
              <strong>API Key ฝั่งเซิร์ฟเวอร์เท่านั้น:</strong> ตั้งค่า <code>HOSXP_API_KEY</code> ใน Environment Secrets
              ห้ามฝังคีย์ลงในไฟล์ฝั่งเบราว์เซอร์
            </li>
            <li>
              <strong>ฐานข้อมูลแยกตามหน่วยงาน:</strong> ก่อนนำไปใช้จริงใน รพ.อื่น แนะนำให้แยกโครงการฐานข้อมูลและปรับชื่อหน่วยงานในค่าตั้งต้นเพื่อไม่ให้ข้อมูลปะปนกัน
            </li>
          </ul>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-[#0F294A] flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-[#0F294A]" />
            ข้อแนะนำอุปกรณ์และการติดตั้งหน้างาน ER
          </h3>
          <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4 leading-relaxed">
            <li>
              <strong>จอทีวีหรือมอนิเตอร์ประจำเคาน์เตอร์ ER:</strong> แนะนำขนาด 43 นิ้วขึ้นไป (1080p)
              เปิดมุมมองกระดานเรียลไทม์เต็มจอ พร้อมเปิดใช้ <em>โหมดแสงน้อย ER</em> ในช่วงเวรดึก
            </li>
            <li>
              <strong>ปลดล็อกเสียงเตือน Triage 1:</strong> เบราว์เซอร์ต้องมีการแตะหน้าจอหรือกดปุ่ม{' '}
              <em>ทดสอบเสียง T1</em> 1 ครั้งหลังเปิดแท็บใหม่ เพื่อให้เสียงแจ้งเตือนฉุกเฉินดังอัตโนมัติ
            </li>
            <li>
              <strong>มือถือและแท็บเล็ตประจำเวร:</strong> ใช้ตรวจดูคิว กรองโซน ปักหมุดสถานะพิเศษ
              และรับแรงสั่นเตือนเมื่อมีเคส T1 (รองรับทั้ง Android/iPad)
            </li>
            <li>
              <strong>เครื่องพิมพ์สติ๊กเกอร์ &amp; กระดาษ A4:</strong> รองรับการพิมพ์สายรัดข้อมือบาร์โค้ด
              ใบรายงานส่งเวรประจำผลัด และรายงานประชุม 16 หมวดขนาด A4 โดยตรงจากเบราว์เซอร์
            </li>
          </ul>
        </section>
      </div>

      {/* Chapter 5: Interactive Go-Live Checklist */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F294A]">
              5. เช็กลิสต์เตรียมความพร้อมก่อนเปิดใช้งานจริง (Go-Live Checklist)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกความคืบหน้าอัตโนมัติบนเบราว์เซอร์นี้ · ดำเนินการแล้ว{' '}
              <span className="font-mono-tabular font-bold text-slate-900">
                {completedCount}/{GO_LIVE_CHECKLIST.length}
              </span>{' '}
              รายการ ({progressPct}%)
            </p>
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={resetChecklist}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              รีเซ็ตเช็กลิสต์
            </button>
          )}
        </div>

        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-emerald-700 rounded-full transition-all duration-200"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {GO_LIVE_CHECKLIST.map((item) => {
            const checked = checkedIds.has(item.id);
            return (
              <label
                key={item.id}
                className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                    : 'bg-slate-50/60 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleCheck(item.id)}
                  className="mt-0.5 w-4 h-4 accent-emerald-700 rounded shrink-0 cursor-pointer"
                />
                <span className="leading-relaxed">
                  <span className="font-semibold text-[#0F294A]">[{item.group}]</span>{' '}
                  <span className={checked ? 'line-through opacity-80' : ''}>
                    {item.label}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {printPortal}
    </div>
  );
}
