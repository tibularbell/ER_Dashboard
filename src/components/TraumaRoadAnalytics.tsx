import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ShieldAlert,
  ShieldCheck,
  Wine,
} from 'lucide-react';
import { MonthlySummaryMetrics, TrafficVehicleType } from '../types/er';
import { exportTraumaRoadAccidentCsv } from '../utils/csvHelper';
import {
  HELMET_TARGET_PCT,
  TRAFFIC_VEHICLE_ORDER,
} from '../utils/traumaAnalytics';

interface TraumaRoadAnalyticsProps {
  summary: MonthlySummaryMetrics;
  dayFilter?: number | null;
}

function getVehicleMeta(type: TrafficVehicleType) {
  return (
    TRAFFIC_VEHICLE_ORDER.find((v) => v.type === type) ?? {
      type,
      shortLabel: type,
      hex: '#64748B',
      swatchClass: 'bg-slate-500',
    }
  );
}

export function SectionTraumaRoadAccident({
  summary,
  dayFilter = null,
}: TraumaRoadAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<'vehicle_helmet' | 'time_age'>('vehicle_helmet');
  const [hoveredVehicle, setHoveredVehicle] = useState<TrafficVehicleType | null>(null);
  const [exported, setExported] = useState(false);

  useEffect(() => {
    if (!exported) return;
    const t = setTimeout(() => setExported(false), 2400);
    return () => clearTimeout(t);
  }, [exported]);

  const handleExportCsv = () => {
    exportTraumaRoadAccidentCsv(summary, dayFilter);
    setExported(true);
  };

  const data = summary.traumaAnalytics;

  if (data.totalTrafficCases === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500">
        ไม่พบรายการอุบัติเหตุจราจรในช่วงเวลาที่เลือก
      </div>
    );
  }

  const helmetKnown = data.helmetKnownTotal;
  const helmetWornBarPct =
    data.motorcycleCases > 0
      ? (data.helmetWornCount / data.motorcycleCases) * 100
      : 0;
  const noHelmetBarPct =
    data.motorcycleCases > 0
      ? (data.noHelmetCount / data.motorcycleCases) * 100
      : 0;
  const unknownBarPct = Math.max(0, 100 - helmetWornBarPct - noHelmetBarPct);

  const severityRatio =
    data.helmetWornSeverePct > 0
      ? (data.noHelmetSeverePct / data.helmetWornSeverePct).toFixed(1)
      : null;

  const isHelmetBelowTarget =
    helmetKnown > 0 && data.helmetCompliancePct < HELMET_TARGET_PCT;

  const focusedVehicle = hoveredVehicle
    ? data.vehicleBreakdown.find((v) => v.vehicleType === hoveredVehicle) ?? null
    : null;

  // Donut chart geometry
  const cx = 100;
  const cy = 100;
  const r = 68;
  const circumference = 2 * Math.PI * r;
  let cumulativeFrac = 0;

  const slices = data.vehicleBreakdown.map((item) => {
    const frac = item.count / Math.max(1, data.totalTrafficCases);
    const strokeDasharray = `${frac * circumference} ${circumference}`;
    const strokeDashoffset = -cumulativeFrac * circumference;
    cumulativeFrac += frac;
    return { item, frac, strokeDasharray, strokeDashoffset, meta: getVehicleMeta(item.vehicleType) };
  });

  // 24-hour SVG bar chart scale
  const maxHourly = Math.max(...data.hourlyCounts, 1);

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>อุบัติเหตุจราจรรวม</span>
            <Bike className="w-4 h-4 text-[#0F294A] shrink-0" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
              {data.totalTrafficCases.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-600">
              ราย ({data.pctOfAllVisits}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            รถ จยย. {data.motorcycleCases.toLocaleString()} ราย ({data.motorcyclePct}%)
          </div>
        </div>

        <div
          className={`p-3.5 rounded-xl border ${
            isHelmetBelowTarget
              ? 'bg-red-50/70 border-red-200'
              : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <div
            className={`flex items-center justify-between gap-2 text-xs font-medium ${
              isHelmetBelowTarget ? 'text-red-800' : 'text-emerald-800'
            }`}
          >
            <span>สวมหมวกกันน็อก (จยย.)</span>
            {isHelmetBelowTarget ? (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold font-mono-tabular ${
                isHelmetBelowTarget ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {helmetKnown > 0 ? `${data.helmetCompliancePct}%` : '-'}
            </span>
            <span className="text-[11px] text-slate-600">
              เป้า ≥ {HELMET_TARGET_PCT}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 font-mono-tabular">
            สวม {data.helmetWornCount} · ไม่สวม {data.noHelmetCount} · ไม่ระบุ {data.helmetUnknownCount}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>วิกฤต T1–T2 / ศีรษะ</span>
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
              {data.triage12Count.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-slate-600">
              ราย ({data.triage12Pct}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono-tabular">
            บาดเจ็บศีรษะ {data.headInjuryCount} · ส่งต่อ {data.referCount} ราย
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>เกี่ยวข้องแอลกอฮอล์</span>
            <Wine className="w-4 h-4 text-rose-700 shrink-0" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700 font-mono-tabular">
              {data.alcoholPct}%
            </span>
            <span className="text-xs font-medium text-slate-600 font-mono-tabular">
              ({data.alcoholSuspectedCount.toLocaleString()} ราย)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
            <Clock className="w-3 h-3 shrink-0" />
            <span>ช่วงพีค: {data.peakHourLabel}</span>
          </div>
        </div>
      </div>

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('vehicle_helmet')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'vehicle_helmet'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ยานพาหนะ & หมวกกันน็อก
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('time_age')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'time_age'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ช่วงเวลาเสี่ยง & กลุ่มอายุ
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
              data.safetyStatus === 'อยู่ในเกณฑ์ดี'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : data.safetyStatus === 'เฝ้าระวังปานกลาง'
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {data.safetyStatus === 'อยู่ในเกณฑ์ดี' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>สถานะความปลอดภัย: {data.safetyStatus}</span>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className={`no-print min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              exported
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-white border-slate-300 text-[#0F294A] hover:bg-slate-50'
            }`}
          >
            {exported ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>ดาวน์โหลด CSV แล้ว</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>ส่งออก CSV อุบัติเหตุ &amp; หมวกกันน็อก</span>
              </>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'vehicle_helmet' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Vehicle Type Donut + Breakdown Table */}
          <div className="lg:col-span-7 space-y-3">
            <h3 className="text-xs font-bold text-[#0F294A]">
              สัดส่วนประเภทยานพาหนะที่เกิดอุบัติเหตุจราจร
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col items-center">
                <div className="relative w-48 h-48">
                  <svg
                    viewBox="0 0 200 200"
                    className="w-full h-full -rotate-90"
                    role="img"
                    aria-label="แผนภูมิสัดส่วนประเภทยานพาหนะ"
                  >
                    {slices.map(({ item, strokeDasharray, strokeDashoffset, meta }) => {
                      const isActive = hoveredVehicle === item.vehicleType;
                      const isDimmed = hoveredVehicle !== null && !isActive;
                      return (
                        <circle
                          key={item.vehicleType}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill="transparent"
                          stroke={meta.hex}
                          strokeWidth={isActive ? 30 : 25}
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                          opacity={isDimmed ? 0.35 : 1}
                          className="transition-all duration-150 cursor-pointer"
                          onMouseEnter={() => setHoveredVehicle(item.vehicleType)}
                          onMouseLeave={() => setHoveredVehicle(null)}
                          onClick={() =>
                            setHoveredVehicle((prev) =>
                              prev === item.vehicleType ? null : item.vehicleType,
                            )
                          }
                        >
                          <title>
                            {item.vehicleType}: {item.count} ราย ({item.pct}%)
                          </title>
                        </circle>
                      );
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                    <div className="text-[10px] font-medium text-slate-500">
                      {focusedVehicle ? focusedVehicle.shortLabel : 'ทั้งหมด'}
                    </div>
                    <div className="text-xl font-bold text-slate-900 font-mono-tabular leading-tight">
                      {focusedVehicle
                        ? focusedVehicle.count.toLocaleString()
                        : data.totalTrafficCases.toLocaleString()}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 font-mono-tabular">
                      {focusedVehicle ? `${focusedVehicle.pct}%` : 'ราย'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-7 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200">
                      <th className="py-1.5 pr-2 text-left font-medium">ยานพาหนะ</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">ราย (%)</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">T1–T2</th>
                      <th className="py-1.5 px-1.5 text-right font-medium">ศีรษะ</th>
                      <th className="py-1.5 pl-1.5 text-right font-medium">ส่งต่อ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.vehicleBreakdown.map((item) => {
                      const meta = getVehicleMeta(item.vehicleType);
                      const isActive = hoveredVehicle === item.vehicleType;
                      return (
                        <tr
                          key={item.vehicleType}
                          onMouseEnter={() => setHoveredVehicle(item.vehicleType)}
                          onMouseLeave={() => setHoveredVehicle(null)}
                          className={`transition-colors cursor-pointer ${
                            isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2 pr-2 font-medium text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${meta.swatchClass}`} />
                              {item.vehicleType}
                            </span>
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                            {item.count} ({item.pct}%)
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono-tabular text-red-700 font-medium">
                            {item.triage12Count}
                          </td>
                          <td className="py-2 px-1.5 text-right font-mono-tabular text-slate-700">
                            {item.headInjuryCount}
                          </td>
                          <td className="py-2 pl-1.5 text-right font-mono-tabular text-slate-700">
                            {item.referCount}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: Helmet Compliance & Severity Comparison */}
          <div className="lg:col-span-5 space-y-3 lg:border-l lg:border-slate-100 lg:pl-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#0F294A]">
                การสวมหมวกกันน็อก (ผู้บาดเจ็บรถจักรยานยนต์)
              </h3>
              <span className="text-[11px] font-mono-tabular text-slate-500 whitespace-nowrap">
                n = {data.motorcycleCases.toLocaleString()} ราย
              </span>
            </div>

            {data.motorcycleCases === 0 ? (
              <div className="p-4 rounded-lg bg-slate-50 text-xs text-slate-500 text-center">
                ไม่มีผู้บาดเจ็บจากรถจักรยานยนต์ในช่วงเวลานี้
              </div>
            ) : (
              <>
                {/* Stacked Distribution Bar */}
                <div className="space-y-2">
                  <div className="relative h-7 rounded-lg bg-slate-100 overflow-hidden flex border border-slate-200">
                    {helmetWornBarPct > 0 && (
                      <div
                        style={{ width: `${helmetWornBarPct}%` }}
                        className="bg-emerald-700 h-full flex items-center justify-center text-[11px] font-bold text-white font-mono-tabular transition-all"
                        title={`สวมหมวกกันน็อก: ${data.helmetWornCount} ราย`}
                      >
                        {helmetWornBarPct >= 14 ? `${helmetWornBarPct.toFixed(0)}%` : ''}
                      </div>
                    )}
                    {noHelmetBarPct > 0 && (
                      <div
                        style={{ width: `${noHelmetBarPct}%` }}
                        className="bg-red-700 h-full flex items-center justify-center text-[11px] font-bold text-white font-mono-tabular transition-all"
                        title={`ไม่สวมหมวกกันน็อก: ${data.noHelmetCount} ราย`}
                      >
                        {noHelmetBarPct >= 14 ? `${noHelmetBarPct.toFixed(0)}%` : ''}
                      </div>
                    )}
                    {unknownBarPct > 0 && (
                      <div
                        style={{ width: `${unknownBarPct}%` }}
                        className="bg-slate-300 h-full flex items-center justify-center text-[10px] font-semibold text-slate-700 font-mono-tabular transition-all"
                        title={`ไม่ระบุ: ${data.helmetUnknownCount} ราย`}
                      >
                        {unknownBarPct >= 12 ? `${unknownBarPct.toFixed(0)}%` : ''}
                      </div>
                    )}
                    {/* Target 80% marker line */}
                    <div
                      style={{ left: `${HELMET_TARGET_PCT}%` }}
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-900/80 pointer-events-none"
                      title={`เป้าหมาย สสจ. ${HELMET_TARGET_PCT}%`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700" />
                      สวมหมวก {data.helmetWornCount} ราย
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm bg-red-700" />
                      ไม่สวมหมวก {data.noHelmetCount} ราย
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                      ไม่ระบุ {data.helmetUnknownCount} ราย
                    </span>
                  </div>
                </div>

                {/* Clinical Severity Comparison Cards */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-[11px] font-semibold text-emerald-900">
                      กลุ่มสวมหมวกกันน็อก
                    </div>
                    <div className="mt-1 text-lg font-bold text-emerald-800 font-mono-tabular">
                      {data.helmetWornSeverePct}%
                    </div>
                    <div className="text-[11px] text-emerald-800/80">
                      วิกฤต T1–T2 / ศีรษะ ({data.helmetWornSevereCount} ราย)
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                    <div className="text-[11px] font-semibold text-red-900">
                      กลุ่มไม่สวมหมวกกันน็อก
                    </div>
                    <div className="mt-1 text-lg font-bold text-red-700 font-mono-tabular">
                      {data.noHelmetSeverePct}%
                    </div>
                    <div className="text-[11px] text-red-800/80">
                      วิกฤต T1–T2 / ศีรษะ ({data.noHelmetSevereCount} ราย)
                    </div>
                  </div>
                </div>

                {severityRatio && Number(severityRatio) > 1.1 && (
                  <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                    ผู้ไม่สวมหมวกกันน็อกมีสัดส่วนบาดเจ็บวิกฤตหรือบาดเจ็บศีรษะสูงกว่า{' '}
                    <span className="font-bold font-mono-tabular">{severityRatio} เท่า</span>{' '}
                    เมื่อเทียบกับผู้สวมหมวกกันน็อก
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: 24-hour Traffic Accident Histogram */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#0F294A]">
                ความถี่อุบัติเหตุจราจรรายชั่วโมง (24 ชม.)
              </h3>
              <span className="text-[11px] text-slate-500 font-mono-tabular">
                สูงสุด {data.peakHourLabel} ({data.peakHourCount} ราย)
              </span>
            </div>

            <div className="w-full overflow-x-auto pb-1">
              <div className="min-w-[420px]">
                <svg
                  viewBox="0 0 480 140"
                  className="w-full h-36"
                  role="img"
                  aria-label="กราฟแท่งอุบัติเหตุจราจรรายชั่วโมง"
                >
                  {[0, 0.5, 1].map((frac) => {
                    const y = 112 - frac * 94;
                    return (
                      <line
                        key={frac}
                        x1={22}
                        y1={y}
                        x2={474}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                    );
                  })}

                  {data.hourlyCounts.map((count, hour) => {
                    const barW = 14;
                    const gap = 4.6;
                    const x = 26 + hour * (barW + gap);
                    const barH = Math.max(count > 0 ? 3 : 0, (count / maxHourly) * 92);
                    const y = 112 - barH;
                    const isPeak = hour === data.peakHour;
                    const isEvening = hour >= 16 && hour <= 20;
                    const fill = isPeak ? '#B91C1C' : isEvening ? '#D97706' : '#0F294A';

                    return (
                      <g key={hour}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx={2}
                          fill={fill}
                        >
                          <title>
                            เวลา {String(hour).padStart(2, '0')}:00–{String((hour + 1) % 24).padStart(2, '0')}:00 · {count} ราย
                          </title>
                        </rect>
                        {hour % 3 === 0 && (
                          <text
                            x={x + barW / 2}
                            y={128}
                            textAnchor="middle"
                            fontSize={10}
                            fill="#64748B"
                          >
                            {String(hour).padStart(2, '0')}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-700" />
                    ชั่วโมงสูงสุด ({data.peakHourLabel})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-600" />
                    ช่วงเย็นเร่งด่วน (16:00–20:59)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#0F294A]" />
                    ช่วงเวลาอื่น
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Risk Time Bands & Age Groups */}
          <div className="lg:col-span-5 space-y-4 lg:border-l lg:border-slate-100 lg:pl-5">
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#0F294A]">
                ตารางเปรียบเทียบช่วงเวลาเสี่ยง
              </h3>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200">
                    <th className="py-1.5 pr-2 text-left font-medium">ช่วงเวลา</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">เคส (%)</th>
                    <th className="py-1.5 px-1.5 text-right font-medium">ไม่สวมหมวก</th>
                    <th className="py-1.5 pl-1.5 text-right font-medium">แอลกอฮอล์</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.timeBandBreakdown.map((band) => (
                    <tr key={band.key}>
                      <td className="py-2 pr-2 font-medium text-slate-800 whitespace-nowrap">
                        {band.label}
                        <div className="text-[10px] text-slate-500 font-mono-tabular">
                          {band.timeRange}
                        </div>
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {band.count} ({band.pct}%)
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono-tabular text-red-700">
                        {band.noHelmetPct}%
                      </td>
                      <td className="py-2 pl-1.5 text-right font-mono-tabular text-rose-800">
                        {band.alcoholPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#0F294A]">
                กลุ่มอายุผู้บาดเจ็บอุบัติเหตุจราจร
              </h3>
              <div className="space-y-2">
                {data.ageGroupBreakdown.map((ag) => (
                  <div key={ag.ageGroup} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{ag.ageGroup}</span>
                      <span className="font-mono-tabular text-slate-900 font-semibold">
                        {ag.count.toLocaleString()} ราย ({ag.pct}%) · จยย. {ag.motorcycleCount}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(ag.count > 0 ? 3 : 0, ag.pct)}%` }}
                        className="h-full bg-[#0F294A] rounded-full transition-all"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actionable Footer Summary */}
      <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          ข้อเสนอแนะ สสจ. / คปสอ.ดอนพุด: เฝ้าระวังและตั้งจุดตรวจหมวกกันน็อกช่วง{' '}
          <strong className="text-slate-900">{data.peakHourLabel}</strong> และรณรงค์ดื่มไม่ขับในกลุ่มวัยทำงาน
        </span>
        <span className="font-mono-tabular text-slate-500">
          Admit {data.admitCount} · Refer {data.referCount} · เสียชีวิต {data.deathCount} ราย
        </span>
      </div>
    </div>
  );
}
