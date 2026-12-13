import { Download, FileSpreadsheet } from 'lucide-react';
import { ErTargetConfig, MonthlySummaryMetrics } from '../types/er';
import { exportMultiMonthCsv } from '../utils/csvHelper';
import { exportMultiMonthExcelWorkbook } from '../utils/excelExport';

interface MultiMonthOverviewProps {
  summaries: MonthlySummaryMetrics[];
  targets: ErTargetConfig;
  activeMonthKey: string;
  onSelectMonth: (monthKey: string) => void;
}

export function MultiMonthOverview({
  summaries,
  targets,
  activeMonthKey,
  onSelectMonth,
}: MultiMonthOverviewProps) {
  const ordered = [...summaries].reverse(); // chronological Jan..Dec
  const maxVisits = Math.max(...ordered.map((m) => m.totalVisits), 1);
  const total12 = ordered.reduce((s, m) => s + m.totalVisits, 0);
  const avgMonthly = Math.round(total12 / Math.max(1, ordered.length));
  const avgLos4 = Number(
    (ordered.reduce((s, m) => s + m.losOver4hPct, 0) / Math.max(1, ordered.length)).toFixed(1),
  );
  const avgRevisit48 = Number(
    (ordered.reduce((s, m) => s + m.revisit48hPct, 0) / Math.max(1, ordered.length)).toFixed(1),
  );

  return (
    <div className="space-y-4">
      {/* Header & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              ภาพรวมย้อนหลัง 12 เดือน — ห้องฉุกเฉิน {targets.hospitalName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เปรียบเทียบปริมาณผู้ป่วย เวลารอคอย LOS และตัวชี้วัดคุณภาพรายเดือนเทียบเป้าหมาย สธ.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => exportMultiMonthExcelWorkbook(ordered, targets)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ส่งออก Excel สสจ. (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => exportMultiMonthCsv(ordered, targets)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              ส่งออก CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">ยอดผู้ป่วยรวม 12 เดือน</div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {total12.toLocaleString()} <span className="text-xs font-normal text-slate-500">ราย</span>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">เฉลี่ยต่อเดือน</div>
            <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {avgMonthly.toLocaleString()} <span className="text-xs font-normal text-slate-500">ราย</span>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">เฉลี่ยอยู่ใน ER &gt; 4 ชม.</div>
            <div
              className={`text-2xl font-bold font-mono-tabular mt-1 ${
                avgLos4 <= targets.losOver4hMaxPct ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {avgLos4}%
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">เฉลี่ยกลับมาซ้ำ 48 ชม.</div>
            <div
              className={`text-2xl font-bold font-mono-tabular mt-1 ${
                avgRevisit48 <= targets.revisit48hMaxPct ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {avgRevisit48}%
            </div>
          </div>
        </div>
      </div>

      {/* Comparative Multi-Month Bar Chart */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-4 py-2.5 text-sm font-semibold">
          แนวโน้มปริมาณผู้ป่วยและสัดส่วน Triage 1–2 รายเดือน (12 เดือน)
        </div>
        <div className="p-4">
          <div className="h-52 flex items-end gap-2 pt-4">
            {ordered.map((m) => {
              const totalH = Math.max(12, Math.round((m.totalVisits / maxVisits) * 100));
              const t12Count = m.triageCounts[1] + m.triageCounts[2];
              const t12Pct = Math.round((t12Count / Math.max(1, m.totalVisits)) * 100);
              const isSelected = m.monthKey === activeMonthKey;
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => onSelectMonth(m.monthKey)}
                  className="flex-1 flex flex-col items-center group cursor-pointer min-w-0"
                  title={`${m.thaiMonthLabel}: ${m.totalVisits.toLocaleString()} ราย (T1-2: ${t12Count} ราย)`}
                >
                  <span className="text-[10px] font-mono-tabular text-slate-600 mb-1 hidden md:block">
                    {m.totalVisits.toLocaleString()}
                  </span>
                  <div className="w-full h-36 flex items-end">
                    <div
                      style={{ height: `${totalH}%` }}
                      className={`w-full rounded-t overflow-hidden flex flex-col justify-end transition-opacity ${
                        isSelected ? 'ring-2 ring-[#0F294A]' : 'opacity-90 group-hover:opacity-100'
                      }`}
                    >
                      <div className="w-full flex-1 bg-blue-600" />
                      <div
                        style={{ height: `${t12Pct}%` }}
                        className="w-full bg-orange-500"
                      />
                    </div>
                  </div>
                  <span
                    className={`text-[11px] mt-1.5 truncate w-full text-center ${
                      isSelected ? 'font-bold text-[#0F294A]' : 'text-slate-600'
                    }`}
                  >
                    {m.thaiMonthShort.replace(' 2569', '')}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 mt-3 pt-2 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-blue-600" /> Triage 3–5
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-orange-500" /> Triage 1–2 (วิกฤต/ฉุกเฉิน)
            </span>
            <span className="text-slate-400">· คลิกเดือนเพื่อเปิดแดชบอร์ดรายเดือนนั้น</span>
          </div>
        </div>
      </div>

      {/* Historical Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F294A] text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-semibold">ตารางเปรียบเทียบตัวชี้วัดย้อนหลัง 12 เดือน</span>
          <span className="text-xs text-slate-200">เทียบเกณฑ์มาตรฐาน สธ.</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">เดือน</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">ผู้ป่วยรวม</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">เฉลี่ย/วัน</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">T1 / T2</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  รอแพทย์ T2 (≤{targets.triage2MaxWaitMin}น.)
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">มัธยฐาน LOS</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  &gt;4 ชม. (≤{targets.losOver4hMaxPct}%)
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  &gt;6 ชม. (≤{targets.losOver6hMaxPct}%)
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Admit / Refer</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Under-Triage (≤{targets.underTriageMaxPct}%)
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Revisit 48h (≤{targets.revisit48hMaxPct}%)
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">ความแออัด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-tabular">
              {ordered.map((m) => {
                const isActive = m.monthKey === activeMonthKey;
                return (
                  <tr
                    key={m.monthKey}
                    onClick={() => onSelectMonth(m.monthKey)}
                    className={`hover:bg-slate-50 cursor-pointer ${
                      isActive ? 'bg-blue-50/60 font-semibold' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 whitespace-nowrap">
                      {m.thaiMonthShort}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-900">
                      {m.totalVisits.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{m.avgPerDay}</td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {m.triageCounts[1]} / {m.triageCounts[2]}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        m.avgWaitByTriage[2] <= targets.triage2MaxWaitMin
                          ? 'text-emerald-700'
                          : 'text-red-700 font-bold'
                      }`}
                    >
                      {m.avgWaitByTriage[2]} น.
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">{m.medianLosMin} น.</td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        m.losOver4hPct <= targets.losOver4hMaxPct
                          ? 'text-emerald-700'
                          : 'text-amber-700 font-bold'
                      }`}
                    >
                      {m.losOver4hPct}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        m.losOver6hPct <= targets.losOver6hMaxPct
                          ? 'text-emerald-700'
                          : 'text-red-700 font-bold'
                      }`}
                    >
                      {m.losOver6hPct}%
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {m.admitRatePct}% / {m.referRatePct}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        m.underTriagePct <= targets.underTriageMaxPct
                          ? 'text-emerald-700'
                          : 'text-red-700 font-bold'
                      }`}
                    >
                      {m.underTriagePct}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        m.revisit48hPct <= targets.revisit48hMaxPct
                          ? 'text-emerald-700'
                          : 'text-red-700 font-bold'
                      }`}
                    >
                      {m.revisit48hPct}%
                    </td>
                    <td className="py-2.5 px-3 font-sans whitespace-nowrap text-slate-700">
                      {m.overcrowdingStatus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
