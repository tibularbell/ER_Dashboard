import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { ErTargetConfig, ErVisitRecord, MonthlySummaryMetrics } from '../types/er';
import { exportMonthlyReportCsv } from '../utils/csvHelper';
import { exportSsjExcelWorkbook } from '../utils/excelExport';

interface MonthlyMeetingReportProps {
  summary: MonthlySummaryMetrics;
  monthVisits: ErVisitRecord[];
  targets: ErTargetConfig;
  selectedDay: number | null;
  activePatientsCount?: number;
  autoPrintNonce?: number;
  onConsumeAutoPrint?: () => void;
}

export function MonthlyMeetingReport({
  summary,
  monthVisits,
  targets,
  selectedDay,
  activePatientsCount = 0,
  autoPrintNonce = 0,
  onConsumeAutoPrint,
}: MonthlyMeetingReportProps) {
  const [reportFormat, setReportFormat] = useState<'official16' | 'compact'>('official16');
  const lastHandledNonceRef = useRef(0);

  useEffect(() => {
    if (autoPrintNonce > 0 && autoPrintNonce !== lastHandledNonceRef.current) {
      lastHandledNonceRef.current = autoPrintNonce;
      setReportFormat('official16');
      let innerRaf = 0;
      const outerRaf = requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => {
          onConsumeAutoPrint?.();
          window.print();
        });
      });
      return () => {
        cancelAnimationFrame(outerRaf);
        if (innerRaf) cancelAnimationFrame(innerRaf);
      };
    }
  }, [autoPrintNonce, onConsumeAutoPrint]);

  const periodTitle = selectedDay
    ? `วันที่ ${selectedDay} ${summary.thaiMonthLabel}`
    : `ประจำเดือน ${summary.thaiMonthLabel}`;

  const shiftMorning = summary.hourlyCounts.slice(8, 16).reduce((a, b) => a + b, 0);
  const shiftAfternoon = summary.hourlyCounts.slice(16, 24).reduce((a, b) => a + b, 0);
  const shiftNight = summary.hourlyCounts.slice(0, 8).reduce((a, b) => a + b, 0);

  const section16Matrix = [
    {
      num: 1,
      title: 'KPI Summary (ภาพรวมผู้รับบริการ)',
      metric: `${summary.totalVisits.toLocaleString()} ราย (เฉลี่ย ${summary.avgPerDay} ราย/วัน)`,
      target: 'ติดตามปริมาณงานเทียบอัตรากำลัง',
      status: 'ปกติ',
      pass: true,
    },
    {
      num: 2,
      title: 'แนวโน้มรายเดือน',
      metric: `เดือน ${summary.thaiMonthShort} · ${summary.daysInMonth} วันทำการ`,
      target: 'เปรียบเทียบ 12 เดือนย้อนหลัง',
      status: 'ปกติ',
      pass: true,
    },
    {
      num: 3,
      title: 'ผู้ป่วยตามช่วงเวลา (เวรเช้า / บ่าย / ดึก)',
      metric: `เช้า ${shiftMorning.toLocaleString()} · บ่าย ${shiftAfternoon.toLocaleString()} · ดึก ${shiftNight.toLocaleString()}`,
      target: `Peak ${summary.peakWindowLabel} (${summary.peakWindowPct}%)`,
      status: summary.peakWindowPct >= 24 ? 'ติดตามกำลังคน' : 'ปกติ',
      pass: summary.peakWindowPct < 24,
    },
    {
      num: 4,
      title: 'ระดับความเร่งด่วน (Triage 1–5)',
      metric: `T1: ${summary.triageCounts[1]} · T2: ${summary.triageCounts[2]} · T3: ${summary.triageCounts[3]} · T4-5: ${(summary.triageCounts[4] + summary.triageCounts[5]).toLocaleString()}`,
      target: 'คัดกรอง 5 ระดับตามเกณฑ์ MOPH',
      status: 'ครบถ้วน',
      pass: true,
    },
    {
      num: 5,
      title: 'เวลารอพบแพทย์เฉลี่ย (Door-to-Doctor)',
      metric: `T1: ${summary.avgWaitByTriage[1]} น. · T2: ${summary.avgWaitByTriage[2]} น. · T3: ${summary.avgWaitByTriage[3]} น.`,
      target: `T1 ≤ ${targets.triage1MaxWaitMin} น. · T2 ≤ ${targets.triage2MaxWaitMin} น.`,
      status:
        summary.triage1DelayedCount === 0 &&
        summary.avgWaitByTriage[2] <= targets.triage2MaxWaitMin
          ? 'ผ่านเกณฑ์'
          : 'เกินเป้าหมาย',
      pass:
        summary.triage1DelayedCount === 0 &&
        summary.avgWaitByTriage[2] <= targets.triage2MaxWaitMin,
    },
    {
      num: 6,
      title: 'รับไว้ / จำหน่าย / ส่งต่อ (Disposition)',
      metric: `Admit ${summary.admitRatePct}% · Refer ${summary.referRatePct}% · หนีกลับ ${summary.amaOrAbscondCount} · เสียชีวิต ${summary.deathCount}`,
      target: 'ทบทวนเคสเสียชีวิต/หนีกลับทุกราย',
      status: summary.deathCount > 0 ? 'ทบทวนรายเคส' : 'ปกติ',
      pass: summary.deathCount === 0,
    },
    {
      num: 7,
      title: 'ผู้ป่วยรายวัน (สูงสุด / ต่ำสุด)',
      metric: `สูงสุดวันที่ ${summary.maxDay.day} (${summary.maxDay.count} ราย) · ต่ำสุดวันที่ ${summary.minDay.day} (${summary.minDay.count} ราย)`,
      target: `เฉลี่ย ${summary.avgPerDay} ราย/วัน`,
      status: 'ปกติ',
      pass: true,
    },
    {
      num: 8,
      title: 'ระยะเวลาอยู่ใน ER (LOS)',
      metric: `มัธยฐาน ${summary.medianLosMin} น. · >4 ชม. ${summary.losOver4hPct}% · >6 ชม. ${summary.losOver6hPct}%`,
      target: `>4 ชม. ≤ ${targets.losOver4hMaxPct}% · >6 ชม. ≤ ${targets.losOver6hMaxPct}%`,
      status:
        summary.losOver4hPct <= targets.losOver4hMaxPct &&
        summary.losOver6hPct <= targets.losOver6hMaxPct
          ? 'ผ่านเกณฑ์'
          : 'เร่งแก้ไข',
      pass:
        summary.losOver4hPct <= targets.losOver4hMaxPct &&
        summary.losOver6hPct <= targets.losOver6hMaxPct,
    },
    {
      num: 9,
      title: 'ประเภทคลินิกหลัก',
      metric: summary.clinics
        .slice(0, 3)
        .map((c) => `${c.name} ${c.pct}%`)
        .join(' · '),
      target: 'จำแนกรายกลุ่มโรค',
      status: 'ปกติ',
      pass: true,
    },
    {
      num: 10,
      title: 'Top 10 การวินิจฉัย (Dx)',
      metric: summary.topDiagnoses
        .slice(0, 3)
        .map((d, i) => `${i + 1}.${d.name.split(' (')[0]} (${d.count})`)
        .join(' · '),
      target: 'เฝ้าระวังโรคสำคัญระดับจังหวัด',
      status: 'ปกติ',
      pass: true,
    },
    {
      num: 11,
      title: 'Alert & Action ประเด็นเร่งด่วน',
      metric: `พบประเด็นเร่งดำเนินการ ${summary.alerts.filter((a) => a.severity === 'critical').length} ข้อ · ติดตาม ${summary.alerts.filter((a) => a.severity === 'warning').length} ข้อ`,
      target: 'แก้ไขตามแผนพัฒนาคุณภาพ',
      status:
        summary.alerts.some((a) => a.severity === 'critical')
          ? 'มีประเด็นเร่งด่วน'
          : 'ปกติ',
      pass: !summary.alerts.some((a) => a.severity === 'critical'),
    },
    {
      num: 12,
      title: 'ความหนาแน่นของ ER (Heatmap 24×7)',
      metric: `ช่วงแออัดสูงสุด ${summary.peakWindowLabel} คิดเป็น ${summary.peakWindowPct}% ของผู้ป่วย`,
      target: 'จัดอัตรากำลังเสริมช่วง Peak',
      status: summary.peakWindowPct >= 24 ? 'ควรเสริมเวร' : 'สมดุล',
      pass: summary.peakWindowPct < 24,
    },
    {
      num: 13,
      title: 'ความแม่นยำการคัดกรอง (Triage Accuracy)',
      metric: `ตรงระดับ ${summary.exactTriagePct}% · Under ${summary.underTriagePct}% · Over ${summary.overTriagePct}%`,
      target: `Under ≤ ${targets.underTriageMaxPct}% · Over ≤ ${targets.overTriageMaxPct}%`,
      status:
        summary.underTriagePct <= targets.underTriageMaxPct &&
        summary.overTriagePct <= targets.overTriageMaxPct
          ? 'ผ่านเกณฑ์'
          : 'ทบทวน',
      pass:
        summary.underTriagePct <= targets.underTriageMaxPct &&
        summary.overTriagePct <= targets.overTriageMaxPct,
    },
    {
      num: 14,
      title: 'กลับมาซ้ำภายใน 48 / 72 ชั่วโมง',
      metric: `48 ชม.: ${summary.revisit48hCount} ราย (${summary.revisit48hPct}%) · 72 ชม.: ${summary.revisit72hPct}%`,
      target: `48 ชม. ≤ ${targets.revisit48hMaxPct}%`,
      status:
        summary.revisit48hPct <= targets.revisit48hMaxPct ? 'ผ่านเกณฑ์' : 'เกินเกณฑ์',
      pass: summary.revisit48hPct <= targets.revisit48hMaxPct,
    },
    {
      num: 15,
      title: 'ระดับความแออัด (ER Overcrowding)',
      metric: `ครองเตียงเฉลี่ย ${summary.avgOccupancyPct}% · สูงสุดพร้อมกัน ${summary.peakConcurrentPatients} ราย`,
      target: `ความจุ ${targets.erBedCapacity} เตียง (${summary.overcrowdingStatus})`,
      status: summary.overcrowdingStatus.includes('ปกติ') ? 'ผ่านเกณฑ์' : 'เฝ้าระวัง',
      pass: summary.overcrowdingStatus.includes('ปกติ'),
    },
    {
      num: 16,
      title: 'ระบบติดตามเรียลไทม์และภาพจำลองรายนาที',
      metric: `คิวติดตามปัจจุบัน ${activePatientsCount} ราย · พร้อมเล่นย้อนหลัง 24 ชม.`,
      target: 'เปิดใช้งาน Real-time Monitoring & Audio Alert',
      status: 'พร้อมใช้งาน',
      pass: true,
    },
  ];

  const criticalAlerts = summary.alerts.filter((a) => a.severity !== 'nominal');

  const thaiDateFull = new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-4">
      {/* Action Bar (hidden when printing) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900">
            รายงานราชการ PDF สำหรับประชุมประจำเดือนและนำเสนอ สสจ.
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setReportFormat('official16')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  reportFormat === 'official16'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ฉบับเต็ม 16 หมวด (เสนอ สสจ.)
              </button>
              <button
                type="button"
                onClick={() => setReportFormat('compact')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  reportFormat === 'compact'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ฉบับย่อประชุม (1 หน้า)
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportSsjExcelWorkbook({ summary, monthVisits, targets, selectedDay })
            }
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-emerald-700 bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            ส่งออก Excel สสจ. (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportMonthlyReportCsv(summary, selectedDay)}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            ส่งออก CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ / บันทึกเป็น PDF ({reportFormat === 'official16' ? '16 หมวด' : 'ฉบับย่อ'})
          </button>
        </div>
      </div>

      {/* Printable Official Government A4 Report Sheet */}
      <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 max-w-4xl mx-auto space-y-5 print:border-0 print:rounded-none print:p-0">
        {/* Official Thai Government Memo Header */}
        <header className="border-b-2 border-[#0F294A] pb-4 space-y-2.5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-lg font-bold text-[#0F294A]">บันทึกข้อความ</div>
              <div className="text-xs text-slate-600">
                รายงานผลการดำเนินงานและตัวชี้วัดห้องอุบัติเหตุและฉุกเฉิน (ER)
              </div>
            </div>
            <div className="text-right text-xs text-slate-600 font-mono-tabular">
              <div>เอกสารราชการ · แบบสรุป สสจ.</div>
              <div>รหัสหน่วยงาน: ร.พ.ดอนพุด</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs pt-2 border-t border-slate-200">
            <div>
              <span className="font-bold text-slate-800">ส่วนราชการ:</span>{' '}
              งานอุบัติเหตุและฉุกเฉิน {targets.hospitalName}
            </div>
            <div>
              <span className="font-bold text-slate-800">วันที่:</span> {thaiDateFull}
            </div>
            <div>
              <span className="font-bold text-slate-800">ที่:</span> สบ ๐๐๓๓.๓๐๑/...............
            </div>
            <div>
              <span className="font-bold text-slate-800">จำนวนผู้รับบริการ:</span>{' '}
              <span className="font-mono-tabular font-semibold">
                {summary.totalVisits.toLocaleString()} ราย
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold text-slate-800">เรื่อง:</span>{' '}
              รายงานสรุปตัวชี้วัดห้องฉุกเฉิน 16 หมวด {periodTitle}
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold text-slate-800">เรียน:</span>{' '}
              ผู้อำนวยการ{targets.hospitalName} และนายแพทย์สาธารณสุขจังหวัดสระบุรี (สสจ.)
            </div>
          </div>
        </header>

        {/* Executive Highlights */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 print-break-inside-avoid">
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">ผู้ป่วยทั้งหมด</div>
            <div className="text-base font-bold font-mono-tabular text-slate-900">
              {summary.totalVisits.toLocaleString()} ราย
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">ช่วงเวลาแออัดสูงสุด</div>
            <div className="text-base font-bold font-mono-tabular text-slate-900">
              {summary.peakWindowLabel}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">มัธยฐานเวลาใน ER</div>
            <div className="text-base font-bold font-mono-tabular text-slate-900">
              {summary.medianLosMin} นาที
            </div>
          </div>
          <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="text-[11px] text-slate-500">ความแออัดเฉลี่ย</div>
            <div className="text-xs font-bold text-slate-900 mt-1">
              {summary.overcrowdingStatus}
            </div>
          </div>
        </section>

        {/* Section 1: Complete 16-Category Matrix (or Compact 10-KPI subset) */}
        <section className="print-break-inside-avoid">
          <h2 className="text-sm font-bold text-[#0F294A] mb-2">
            {reportFormat === 'official16'
              ? '1. ตารางสรุปตัวชี้วัดห้องฉุกเฉินครบทั้ง 16 หมวด เทียบเป้าหมายกระทรวงสาธารณสุข (สธ.)'
              : '1. ตารางสรุปตัวชี้วัดสำคัญเทียบเป้าหมายกระทรวงสาธารณสุข (สธ.)'}
          </h2>
          <table className="w-full text-[11px] border border-slate-300 border-collapse">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="border border-slate-300 py-1.5 px-2 text-center w-10">หมวด</th>
                <th className="border border-slate-300 py-1.5 px-2.5 text-left">ตัวชี้วัด / หัวข้อประเมิน</th>
                <th className="border border-slate-300 py-1.5 px-2.5 text-left">ผลงานจริง</th>
                <th className="border border-slate-300 py-1.5 px-2.5 text-left">เกณฑ์เป้าหมาย สธ.</th>
                <th className="border border-slate-300 py-1.5 px-2 text-center w-24">สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {(reportFormat === 'official16'
                ? section16Matrix
                : section16Matrix.filter((r) => [1, 4, 5, 6, 8, 11, 13, 14, 15].includes(r.num))
              ).map((row) => (
                <tr key={row.num}>
                  <td className="border border-slate-300 py-1.5 px-2 text-center font-mono-tabular font-semibold">
                    {row.num}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 font-medium text-slate-900">
                    {row.title}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 font-mono-tabular text-slate-800">
                    {row.metric}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-slate-600">
                    {row.target}
                  </td>
                  <td
                    className={`border border-slate-300 py-1.5 px-2 text-center font-semibold ${
                      row.pass ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {row.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Page 2 Details when in Official 16-Section Report */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 print-break-inside-avoid">
          <div>
            <h2 className="text-sm font-bold text-[#0F294A] mb-2">
              2. อันดับการวินิจฉัยโรคที่พบบ่อย ({reportFormat === 'official16' ? 'Top 10 Dx' : 'Top 5 Dx'})
            </h2>
            <table className="w-full text-[11px] border border-slate-300 border-collapse">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-left">การวินิจฉัย (Dx)</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">จำนวน (%)</th>
                </tr>
              </thead>
              <tbody>
                {summary.topDiagnoses
                  .slice(0, reportFormat === 'official16' ? 10 : 5)
                  .map((d, idx) => (
                    <tr key={d.name}>
                      <td className="border border-slate-300 py-1 px-2.5">
                        {idx + 1}. {d.name}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {d.count.toLocaleString()} ({d.pct}%)
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0F294A] mb-2">
                3. สัดส่วนผู้ป่วยตามระดับความเร่งด่วน (Triage)
              </h2>
              <table className="w-full text-[11px] border border-slate-300 border-collapse">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-left">ระดับคัดกรอง</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">จำนวน (ราย)</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">รอแพทย์เฉลี่ย</th>
                  </tr>
                </thead>
                <tbody>
                  {([1, 2, 3, 4, 5] as const).map((lvl) => (
                    <tr key={lvl}>
                      <td className="border border-slate-300 py-1 px-2.5">Level {lvl}</td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {summary.triageCounts[lvl].toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {summary.avgWaitByTriage[lvl]} นาที
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {reportFormat === 'official16' && (
              <div>
                <h2 className="text-sm font-bold text-[#0F294A] mb-2">
                  4. ระยะเวลาใน ER (LOS) แยกตามช่วงเวลา
                </h2>
                <table className="w-full text-[11px] border border-slate-300 border-collapse font-mono-tabular">
                  <thead className="bg-slate-100 font-sans">
                    <tr>
                      <th className="border border-slate-300 py-1 px-2 text-center">&lt;1 ชม.</th>
                      <th className="border border-slate-300 py-1 px-2 text-center">1-2 ชม.</th>
                      <th className="border border-slate-300 py-1 px-2 text-center">2-4 ชม.</th>
                      <th className="border border-slate-300 py-1 px-2 text-center">4-6 ชม.</th>
                      <th className="border border-slate-300 py-1 px-2 text-center">&gt;6 ชม.</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 py-1.5 px-2 text-center">
                        {summary.losBuckets.under1h.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center">
                        {summary.losBuckets.h1to2.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center">
                        {summary.losBuckets.h2to4.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-semibold text-amber-800">
                        {summary.losBuckets.h4to6.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-bold text-red-700">
                        {summary.losBuckets.over6h.toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {reportFormat === 'official16' && (
          <section className="print-break-inside-avoid">
            <h2 className="text-sm font-bold text-[#0F294A] mb-2">
              5. สัดส่วนประเภทสิทธิ์การรักษาและประมาณการภาระค่าใช้จ่าย ER
            </h2>
            <table className="w-full text-[11px] border border-slate-300 border-collapse">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-left">ประเภทสิทธิ์การรักษา</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">จำนวน (ราย)</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">สัดส่วนผู้ป่วย</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">ค่าใช้จ่ายประมาณการ (บาท)</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">สัดส่วนค่าใช้จ่าย</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">เฉลี่ยต่อราย</th>
                </tr>
              </thead>
              <tbody>
                {summary.insuranceBreakdown.map((ins) => (
                  <tr key={ins.name}>
                    <td className="border border-slate-300 py-1 px-2.5 font-medium text-slate-800">
                      {ins.name}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {ins.count.toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {ins.pct.toFixed(1)}%
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {ins.totalCostThb.toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {ins.costPct.toFixed(1)}%
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {ins.avgCostThb.toLocaleString()} บ.
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold">
                  <td className="border border-slate-300 py-1.5 px-2.5">รวมทั้งหมด</td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                    {summary.totalVisits.toLocaleString()}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                    100.0%
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                    {summary.totalEstimatedCostThb.toLocaleString()}
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                    100.0%
                  </td>
                  <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                    {summary.avgCostPerVisitThb.toLocaleString()} บ.
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        )}

        {reportFormat === 'official16' && (
          <section className="print-break-inside-avoid">
            <h2 className="text-sm font-bold text-[#0F294A] mb-2">
              6. สัดส่วนโรงพยาบาลปลายทางที่มีการส่งต่อ (Refer Out)
            </h2>
            {summary.referDestinations.length === 0 ? (
              <p className="text-xs text-slate-600">ไม่มีรายการส่งต่อผู้ป่วยในช่วงเวลาที่เลือก</p>
            ) : (
              <table className="w-full text-[11px] border border-slate-300 border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-left">โรงพยาบาลปลายทาง</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">จำนวน (ราย)</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">สัดส่วน</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">เคส T1–T2</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">รอส่งต่อเฉลี่ย</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-left">โรค/สาเหตุหลัก</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.referDestinations.map((dest) => (
                    <tr key={dest.name}>
                      <td className="border border-slate-300 py-1 px-2.5 font-medium text-slate-800">
                        {dest.name}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {dest.count.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {dest.pct.toFixed(1)}%
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {dest.triage12Count.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {dest.avgLosMin} นาที
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-slate-700">
                        {dest.topDiagnosis}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td className="border border-slate-300 py-1.5 px-2.5">รวมส่งต่อทั้งหมด</td>
                    <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                      {summary.totalReferOutCount.toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                      100.0%
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                      {summary.referDestinations
                        .reduce((sum, d) => sum + d.triage12Count, 0)
                        .toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5 text-right font-mono-tabular">
                      -
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5">-</td>
                  </tr>
                </tbody>
              </table>
            )}
          </section>
        )}

        {reportFormat === 'official16' && (
          <section className="print-break-inside-avoid">
            <h2 className="text-sm font-bold text-[#0F294A] mb-2">
              7. สรุปภาระงานพยาบาลคัดกรอง (Triage) และดูแลต่อเวร
            </h2>
            <table className="w-full text-[11px] border border-slate-300 border-collapse">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-left">ผลัดเวร</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">ผู้ป่วยรวม</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">สัดส่วน</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">T1–T2</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">พยาบาล/เวร</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-right">ผู้ป่วย/RN/เวร</th>
                  <th className="border border-slate-300 py-1.5 px-2.5 text-center">สถานะกำลังคน</th>
                </tr>
              </thead>
              <tbody>
                {summary.nurseShiftWorkload.map((sw) => (
                  <tr key={sw.shiftKey}>
                    <td className="border border-slate-300 py-1 px-2.5 font-medium text-slate-800">
                      {sw.label} ({sw.timeRange})
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {sw.totalPatients.toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {sw.pct.toFixed(1)}%
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {sw.highAcuityCount.toLocaleString()}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                      {sw.avgNursesOnDuty}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular font-semibold">
                      {sw.patientsPerNursePerShift}
                    </td>
                    <td className="border border-slate-300 py-1 px-2.5 text-center">
                      {sw.staffingStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {reportFormat === 'official16' && (
          <section className="print-break-inside-avoid">
            <h2 className="text-sm font-bold text-[#0F294A] mb-2">
              8. สรุปอุบัติเหตุจราจร ยานพาหนะ และอัตราการสวมหมวกกันน็อก (Trauma & Road Accident)
            </h2>
            <div className="mb-2 text-[11px] text-slate-700">
              ผู้ป่วยอุบัติเหตุจราจรรวม{' '}
              <strong className="font-mono-tabular">
                {summary.traumaAnalytics.totalTrafficCases.toLocaleString()} ราย
              </strong>{' '}
              ({summary.traumaAnalytics.pctOfAllVisits}% ของผู้ป่วย ER) · อัตราสวมหมวกกันน็อกรถ จยย.{' '}
              <strong className="font-mono-tabular">
                {summary.traumaAnalytics.helmetKnownTotal > 0
                  ? `${summary.traumaAnalytics.helmetCompliancePct}%`
                  : '-'}
              </strong>{' '}
              (สวม {summary.traumaAnalytics.helmetWornCount} / ไม่สวม{' '}
              {summary.traumaAnalytics.noHelmetCount} / ไม่ระบุ{' '}
              {summary.traumaAnalytics.helmetUnknownCount}) · เกี่ยวข้องแอลกอฮอล์{' '}
              <strong className="font-mono-tabular">
                {summary.traumaAnalytics.alcoholPct}%
              </strong>{' '}
              · ช่วงพีค {summary.traumaAnalytics.peakHourLabel}
            </div>
            {summary.traumaAnalytics.vehicleBreakdown.length === 0 ? (
              <p className="text-xs text-slate-600">ไม่พบรายการอุบัติเหตุจราจรในช่วงเวลาที่เลือก</p>
            ) : (
              <table className="w-full text-[11px] border border-slate-300 border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-left">ประเภทยานพาหนะ</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">จำนวน (ราย)</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">สัดส่วน</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">เคส T1–T2</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">บาดเจ็บศีรษะ</th>
                    <th className="border border-slate-300 py-1.5 px-2.5 text-right">ส่งต่อ Refer</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.traumaAnalytics.vehicleBreakdown.map((v) => (
                    <tr key={v.vehicleType}>
                      <td className="border border-slate-300 py-1 px-2.5 font-medium text-slate-800">
                        {v.vehicleType}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {v.count.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {v.pct.toFixed(1)}%
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {v.triage12Count.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {v.headInjuryCount.toLocaleString()}
                      </td>
                      <td className="border border-slate-300 py-1 px-2.5 text-right font-mono-tabular">
                        {v.referCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* Action Items for Meeting */}
        <section className="print-break-inside-avoid">
          <h2 className="text-sm font-bold text-[#0F294A] mb-2">
            {reportFormat === 'official16' ? '9.' : '4.'} ประเด็นเร่งด่วนและข้อเสนอแนะเพื่อนำเข้าที่ประชุม / รายงาน สสจ.
          </h2>
          {criticalAlerts.length === 0 ? (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
              ตัวชี้วัดหลักทุกหมวดอยู่ในเกณฑ์มาตรฐานกระทรวงสาธารณสุข คงระดับการเฝ้าระวังตามปกติ
            </p>
          ) : (
            <ul className="space-y-1 text-xs text-slate-800 list-disc pl-5">
              {criticalAlerts.map((item) => (
                <li key={item.id}>
                  <span className="font-semibold">{item.title}:</span> {item.detail}{' '}
                  <span className="text-slate-500">({item.statusLabel})</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Official Sign-off Block */}
        <footer className="pt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-700 print-break-inside-avoid">
          <div className="text-center space-y-5">
            <div>ผู้จัดทำรายงาน / หัวหน้างาน ER</div>
            <div className="border-b border-dotted border-slate-400 w-44 mx-auto pt-4" />
            <div>(.................................................)</div>
          </div>
          <div className="text-center space-y-5">
            <div>หัวหน้ากลุ่มงานการพยาบาล</div>
            <div className="border-b border-dotted border-slate-400 w-44 mx-auto pt-4" />
            <div>(.................................................)</div>
          </div>
          <div className="text-center space-y-5">
            <div>ผู้อำนวยการ{targets.hospitalName}</div>
            <div className="border-b border-dotted border-slate-400 w-44 mx-auto pt-4" />
            <div>(.................................................)</div>
          </div>
        </footer>
      </article>
    </div>
  );
}
