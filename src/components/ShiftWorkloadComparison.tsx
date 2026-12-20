import { useMemo, useState } from 'react';
import { BarChart3, Clock, Flame, Layers, TrendingUp } from 'lucide-react';
import {
  ErVisitRecord,
  NurseShiftWorkloadItem,
  ShiftKey,
} from '../types/er';
import {
  HourlyShiftWorkloadPoint,
  computeShiftWorkloadDistribution,
} from '../utils/nurseWorkload';

type WorkloadMetric = 'perNurseWeighted' | 'perNurseVolume' | 'volume';
type ChartViewMode = 'timeline' | 'overlay';

const SHIFT_BAR_COLORS: Record<
  ShiftKey,
  {
    hex: string;
    peakHex: string;
    badge: string;
    label: string;
    shortLabel: string;
    dot: string;
  }
> = {
  morning: {
    hex: '#0284C7',
    peakHex: '#0369A1',
    badge: 'bg-sky-50 text-sky-900 border-sky-200',
    label: 'เวรเช้า (08:00–15:59)',
    shortLabel: 'เวรเช้า',
    dot: 'bg-sky-600',
  },
  afternoon: {
    hex: '#D97706',
    peakHex: '#B45309',
    badge: 'bg-amber-50 text-amber-950 border-amber-200',
    label: 'เวรบ่าย (16:00–23:59)',
    shortLabel: 'เวรบ่าย',
    dot: 'bg-amber-600',
  },
  night: {
    hex: '#312E81',
    peakHex: '#1E1B4B',
    badge: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    label: 'เวรดึก (00:00–07:59)',
    shortLabel: 'เวรดึก',
    dot: 'bg-indigo-900',
  },
};

function getPointValue(pt: HourlyShiftWorkloadPoint, metric: WorkloadMetric): number {
  if (metric === 'volume') return pt.avgPatientsPerDay;
  if (metric === 'perNurseVolume') return pt.patientsPerNursePerHour;
  return pt.weightedPerNursePerHour;
}

function getMetricLabel(metric: WorkloadMetric): string {
  if (metric === 'volume') return 'ราย/ชม.';
  if (metric === 'perNurseVolume') return 'ราย/RN/ชม.';
  return 'WI/RN/ชม.';
}

interface ShiftWorkloadComparisonProps {
  monthVisits: ErVisitRecord[];
  daysInMonth: number;
  selectedDay: number | null;
  shiftItems: NurseShiftWorkloadItem[];
}

export function ShiftWorkloadComparison({
  monthVisits,
  daysInMonth,
  selectedDay,
  shiftItems,
}: ShiftWorkloadComparisonProps) {
  const [metric, setMetric] = useState<WorkloadMetric>('perNurseWeighted');
  const [viewMode, setViewMode] = useState<ChartViewMode>('timeline');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null); // 0..7 in overlay mode

  const dist = useMemo(
    () =>
      computeShiftWorkloadDistribution(
        monthVisits,
        daysInMonth,
        selectedDay,
        shiftItems,
      ),
    [monthVisits, daysInMonth, selectedDay, shiftItems],
  );

  // Order hours chronologically by hospital day: 08..15 (เช้า), 16..23 (บ่าย), 00..07 (ดึก)
  const orderedHours = useMemo(() => {
    const order = [
      ...Array.from({ length: 16 }, (_, i) => i + 8),
      ...Array.from({ length: 8 }, (_, i) => i),
    ];
    return order.map((h) => dist.hourlyPoints[h]);
  }, [dist.hourlyPoints]);

  // Split by shift hour slot (0..7) for direct overlay comparison
  const overlayByShift = useMemo(() => {
    return {
      morning: Array.from({ length: 8 }, (_, i) => dist.hourlyPoints[8 + i]),
      afternoon: Array.from({ length: 8 }, (_, i) => dist.hourlyPoints[16 + i]),
      night: Array.from({ length: 8 }, (_, i) => dist.hourlyPoints[i]),
    };
  }, [dist.hourlyPoints]);

  const maxVal = useMemo(() => {
    const vals = orderedHours.map((p) => getPointValue(p, metric));
    return Math.max(0.5, ...vals);
  }, [orderedHours, metric]);

  const avg24hVal =
    metric === 'volume'
      ? dist.avgHourlyPatients
      : metric === 'perNurseVolume'
        ? dist.avgHourlyPerNurse
        : dist.avgHourlyWeightedPerNurse;

  const peakPoint =
    metric === 'volume'
      ? dist.heaviestHour
      : metric === 'perNurseVolume'
        ? dist.heaviestPerNurseHour
        : dist.heaviestWeightedHour;

  const focusedPoint =
    hoveredHour !== null ? dist.hourlyPoints[hoveredHour] : peakPoint;

  const topPeakHours = useMemo(() => {
    return [...dist.hourlyPoints]
      .sort((a, b) => getPointValue(b, metric) - getPointValue(a, metric))
      .slice(0, 3);
  }, [dist.hourlyPoints, metric]);

  const shiftMaxScore = useMemo(
    () => Math.max(1, ...dist.shiftSummaries.map((s) => s.weightedScoreTotal)),
    [dist.shiftSummaries],
  );

  const heaviestShift = useMemo(() => {
    return [...dist.shiftSummaries].sort((a, b) => {
      if (metric === 'volume') return b.totalPatients - a.totalPatients;
      if (metric === 'perNurseVolume') {
        return b.patientsPerNursePerShift - a.patientsPerNursePerShift;
      }
      return b.weightedPerNursePerShift - a.weightedPerNursePerShift;
    })[0];
  }, [dist.shiftSummaries, metric]);

  const lightestShift = useMemo(() => {
    return [...dist.shiftSummaries].sort((a, b) => {
      if (metric === 'volume') return a.totalPatients - b.totalPatients;
      if (metric === 'perNurseVolume') {
        return a.patientsPerNursePerShift - b.patientsPerNursePerShift;
      }
      return a.weightedPerNursePerShift - b.weightedPerNursePerShift;
    })[0];
  }, [dist.shiftSummaries, metric]);

  const avgLineY = 148 - Math.min(1, avg24hVal / maxVal) * 106;
  const metricUnit = getMetricLabel(metric);

  // Overlay chart geometry
  const overlayPlotLeft = 40;
  const overlayPlotRight = 576;
  const overlayPlotTop = 26;
  const overlayPlotBottom = 148;
  const overlayPlotW = overlayPlotRight - overlayPlotLeft;
  const overlayPlotH = overlayPlotBottom - overlayPlotTop;
  const slotX = (slot: number) => overlayPlotLeft + (slot / 7) * overlayPlotW;
  const valY = (v: number) =>
    overlayPlotBottom - Math.min(1, v / maxVal) * (overlayPlotH - 6);

  return (
    <div className="border border-slate-200 rounded-lg p-3.5 sm:p-4 bg-white space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-[#0F294A]">
            เปรียบเทียบภาระงาน (Workload Distribution) เวรเช้า · เวรบ่าย · เวรดึก รายชั่วโมง
          </h4>
          <p className="text-[11px] text-slate-500">
            วิเคราะห์ชั่วโมงเร่งด่วนที่พยาบาลรับภาระหนักที่สุด เพื่อวางแผนจัดกำลังเสริมช่วงรอยต่อเวร
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chart View Switch */}
          <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setViewMode('timeline');
                setHoveredSlot(null);
              }}
              className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-white text-[#0F294A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              ไทม์ไลน์ 24 ชม.
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('overlay');
                setHoveredHour(null);
              }}
              className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewMode === 'overlay'
                  ? 'bg-white text-[#0F294A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              ซ้อนทับ 3 เวร
            </button>
          </div>

          {/* Metric Selector */}
          <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 overflow-x-auto">
            {(
              [
                ['perNurseWeighted', 'WI/RN'],
                ['perNurseVolume', 'ผู้ป่วย/RN'],
                ['volume', 'ผู้ป่วยรวม/ชม.'],
              ] as [WorkloadMetric, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  metric === key
                    ? 'bg-[#0F294A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Peak-Hour Insight Banner */}
      {heaviestShift && lightestShift && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50/80 border border-amber-200 text-xs text-amber-950">
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 text-red-700 shrink-0 mt-0.5 sm:mt-0" />
            <span className="leading-snug">
              <strong>{heaviestShift.label}</strong> รับภาระหนักที่สุด (เฉลี่ย{' '}
              <span className="font-mono-tabular font-bold">
                {metric === 'volume'
                  ? `${heaviestShift.totalPatients.toLocaleString()} ราย`
                  : metric === 'perNurseVolume'
                    ? `${heaviestShift.patientsPerNursePerShift} ราย/RN`
                    : `${heaviestShift.weightedPerNursePerShift} WI/RN`}
              </span>{' '}
              เทียบกับ {lightestShift.label}){' '}
              · ชั่วโมงวิกฤตสูงสุดคือ{' '}
              <strong className="text-red-800 font-mono-tabular">
                {peakPoint.label}–{String((peakPoint.hour + 1) % 24).padStart(2, '0')}:00 น.
              </strong>{' '}
              ({getPointValue(peakPoint, metric)} {metricUnit})
            </span>
          </div>
          <span className="text-[11px] font-mono-tabular text-amber-900 whitespace-nowrap shrink-0">
            ค่าเฉลี่ย 24 ชม.: {avg24hVal} {metricUnit}
          </span>
        </div>
      )}

      {/* Main Chart + Focused Hour Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-8 w-full overflow-x-auto pb-1">
          <div className="min-w-[560px]">
            {viewMode === 'timeline' ? (
              <svg
                viewBox="0 0 600 188"
                className="w-full h-52"
                role="img"
                aria-label="แผนภูมิเปรียบเทียบภาระงานพยาบาลระหว่างเวรเช้า บ่าย และดึก รายชั่วโมง"
              >
                {/* Shift background zones */}
                <rect x={28} y={14} width={186} height={134} fill="#F0F9FF" rx={4} />
                <rect x={218} y={14} width={186} height={134} fill="#FFFBEB" rx={4} />
                <rect x={408} y={14} width={186} height={134} fill="#EEF2FF" rx={4} />

                {/* Shift headers */}
                <text x={121} y={28} textAnchor="middle" fontSize={10} fontWeight={700} fill="#0369A1">
                  เวรเช้า (08:00–15:59)
                </text>
                <text x={311} y={28} textAnchor="middle" fontSize={10} fontWeight={700} fill="#B45309">
                  เวรบ่าย (16:00–23:59)
                </text>
                <text x={501} y={28} textAnchor="middle" fontSize={10} fontWeight={700} fill="#312E81">
                  เวรดึก (00:00–07:59)
                </text>

                {/* Horizontal gridlines */}
                {[0, 0.5, 1].map((frac) => {
                  const y = 148 - frac * 106;
                  const labelVal = (maxVal * frac).toFixed(1);
                  return (
                    <g key={frac}>
                      <line
                        x1={28}
                        y1={y}
                        x2={594}
                        y2={y}
                        stroke="#CBD5E1"
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text x={24} y={y + 3} textAnchor="end" fontSize={9} fill="#64748B">
                        {labelVal}
                      </text>
                    </g>
                  );
                })}

                {/* 24 Hour Bars */}
                {orderedHours.map((pt, idx) => {
                  const shiftIdx = Math.floor(idx / 8);
                  const localIdx = idx % 8;
                  const zoneStartX = 28 + shiftIdx * 190 + 6;
                  const barW = 17;
                  const gap = 5;
                  const x = zoneStartX + localIdx * (barW + gap);

                  const value = getPointValue(pt, metric);
                  const barH = Math.max(value > 0 ? 4 : 0, (value / maxVal) * 106);
                  const y = 148 - barH;
                  const isPeak = pt.hour === peakPoint.hour;
                  const isHovered = hoveredHour === pt.hour;
                  const color = SHIFT_BAR_COLORS[pt.shiftKey];

                  return (
                    <g
                      key={pt.hour}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredHour(pt.hour)}
                      onMouseLeave={() => setHoveredHour(null)}
                      onClick={() =>
                        setHoveredHour((prev) => (prev === pt.hour ? null : pt.hour))
                      }
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={2.5}
                        fill={isPeak ? '#B91C1C' : isHovered ? color.peakHex : color.hex}
                        opacity={hoveredHour !== null && !isHovered ? 0.5 : 1}
                      >
                        <title>
                          {pt.label} น. ({color.label}) · เฉลี่ย {pt.avgPatientsPerDay} ราย/ชม. · {pt.patientsPerNursePerHour} ราย/RN · WI/RN {pt.weightedPerNursePerHour}
                        </title>
                      </rect>
                      {isPeak && (
                        <circle cx={x + barW / 2} cy={Math.max(36, y - 6)} r={3.2} fill="#B91C1C" />
                      )}
                      <text
                        x={x + barW / 2}
                        y={163}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={isPeak || isHovered ? 700 : 400}
                        fill={isPeak ? '#B91C1C' : isHovered ? '#0F294A' : '#475569'}
                      >
                        {String(pt.hour).padStart(2, '0')}
                      </text>
                    </g>
                  );
                })}

                {/* 24-Hour Average Dashed Reference Line */}
                <line
                  x1={28}
                  y1={avgLineY}
                  x2={594}
                  y2={avgLineY}
                  stroke="#0F294A"
                  strokeWidth={1.3}
                  strokeDasharray="5 4"
                  opacity={0.7}
                />
                <rect
                  x={520}
                  y={Math.max(32, avgLineY - 12)}
                  width={72}
                  height={12}
                  rx={2}
                  fill="#0F294A"
                  opacity={0.88}
                />
                <text
                  x={556}
                  y={Math.max(41, avgLineY - 3)}
                  textAnchor="middle"
                  fontSize={8}
                  fontWeight={700}
                  fill="#FFFFFF"
                >
                  เฉลี่ย {avg24hVal}
                </text>

                <text x={311} y={180} textAnchor="middle" fontSize={9.5} fill="#64748B">
                  ชั่วโมงของวัน (08:00 น. – 07:59 น.) · เส้นประ = ค่าเฉลี่ย 24 ชม. · จุดแดง = ชั่วโมงเร่งด่วนสูงสุด
                </text>
              </svg>
            ) : (
              <svg
                viewBox="0 0 600 188"
                className="w-full h-52"
                role="img"
                aria-label="แผนภูมิซ้อนทับเปรียบเทียบภาระงานชั่วโมงที่ 1 ถึง 8 ของเวรเช้า บ่าย และดึก"
              >
                <rect
                  x={overlayPlotLeft}
                  y={overlayPlotTop}
                  width={overlayPlotW}
                  height={overlayPlotH - overlayPlotTop}
                  fill="#F8FAFC"
                  rx={4}
                />

                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = overlayPlotBottom - frac * (overlayPlotH - 6);
                  return (
                    <g key={frac}>
                      <line
                        x1={overlayPlotLeft}
                        y1={y}
                        x2={overlayPlotRight}
                        y2={y}
                        stroke="#CBD5E1"
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={overlayPlotLeft - 6}
                        y={y + 3}
                        textAnchor="end"
                        fontSize={9}
                        fill="#64748B"
                      >
                        {(maxVal * frac).toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Shift legend at top */}
                {(['morning', 'afternoon', 'night'] as ShiftKey[]).map((sk, idx) => {
                  const lx = overlayPlotLeft + idx * 165;
                  return (
                    <g key={sk}>
                      <line
                        x1={lx}
                        y1={14}
                        x2={lx + 18}
                        y2={14}
                        stroke={SHIFT_BAR_COLORS[sk].hex}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                      <text x={lx + 24} y={17} fontSize={9.5} fontWeight={700} fill="#0F172A">
                        {SHIFT_BAR_COLORS[sk].label}
                      </text>
                    </g>
                  );
                })}

                {/* Vertical hover crosshair */}
                {hoveredSlot !== null && (
                  <line
                    x1={slotX(hoveredSlot)}
                    y1={overlayPlotTop}
                    x2={slotX(hoveredSlot)}
                    y2={overlayPlotBottom}
                    stroke="#64748B"
                    strokeDasharray="3 3"
                  />
                )}

                {/* 3 Overlay Shift Lines */}
                {(['morning', 'afternoon', 'night'] as ShiftKey[]).map((sk) => {
                  const pts = overlayByShift[sk];
                  const d = pts
                    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${slotX(i)} ${valY(getPointValue(pt, metric))}`)
                    .join(' ');
                  return (
                    <g key={sk}>
                      <path
                        d={d}
                        fill="none"
                        stroke={SHIFT_BAR_COLORS[sk].hex}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {pts.map((pt, i) => {
                        const cx = slotX(i);
                        const cy = valY(getPointValue(pt, metric));
                        const isPeak = pt.hour === peakPoint.hour;
                        const isFocus = hoveredSlot === i;
                        return (
                          <circle
                            key={pt.hour}
                            cx={cx}
                            cy={cy}
                            r={isPeak ? 5 : isFocus ? 4.5 : 3.2}
                            fill={isPeak ? '#B91C1C' : SHIFT_BAR_COLORS[sk].hex}
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                            className="cursor-pointer"
                            onMouseEnter={() => {
                              setHoveredSlot(i);
                              setHoveredHour(pt.hour);
                            }}
                            onClick={() => {
                              setHoveredSlot(i);
                              setHoveredHour(pt.hour);
                            }}
                          >
                            <title>
                              ชั่วโมงที่ {i + 1} · {SHIFT_BAR_COLORS[sk].shortLabel} ({pt.label} น.): {getPointValue(pt, metric)} {metricUnit}
                            </title>
                          </circle>
                        );
                      })}
                    </g>
                  );
                })}

                {/* X-axis slot labels */}
                {Array.from({ length: 8 }, (_, i) => (
                  <g
                    key={i}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredSlot(i)}
                    onClick={() => setHoveredSlot(i)}
                  >
                    <text
                      x={slotX(i)}
                      y={162}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={hoveredSlot === i ? 700 : 600}
                      fill={hoveredSlot === i ? '#0F294A' : '#334155'}
                    >
                      ชม. {i + 1}
                    </text>
                    <text x={slotX(i)} y={172} textAnchor="middle" fontSize={7.8} fill="#64748B">
                      {`${String(8 + i).padStart(2, '0')}/${String(16 + i).padStart(2, '0')}/${String(i).padStart(2, '0')}`}
                    </text>
                  </g>
                ))}

                <text x={308} y={184} textAnchor="middle" fontSize={9} fill="#64748B">
                  เปรียบเทียบชั่วโมงที่ 1–8 ของแต่ละเวรบนแกนเดียวกัน (เช้า/บ่าย/ดึก)
                </text>
              </svg>
            )}
          </div>
        </div>

        {/* Focused Hour Detail Card + Top 3 Peak Hours */}
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3 flex flex-col justify-between gap-2.5 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-[#0F294A]">
                {focusedPoint.hour === peakPoint.hour ? (
                  <Flame className="w-3.5 h-3.5 text-red-700" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#0F294A]" />
                )}
                {focusedPoint.hour === peakPoint.hour
                  ? 'ชั่วโมงภาระหนักที่สุด'
                  : 'รายละเอียดชั่วโมงที่เลือก'}
              </span>
              <span className="font-mono-tabular font-bold text-slate-900">
                {focusedPoint.label}–{String((focusedPoint.hour + 1) % 24).padStart(2, '0')}:00
              </span>
            </div>

            <div
              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                SHIFT_BAR_COLORS[focusedPoint.shiftKey].badge
              }`}
            >
              {SHIFT_BAR_COLORS[focusedPoint.shiftKey].label}
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <div className="bg-white rounded border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500">ผู้ป่วยเฉลี่ย/ชม.</div>
                <div className="text-base font-bold font-mono-tabular text-slate-900">
                  {focusedPoint.avgPatientsPerDay}
                </div>
              </div>
              <div className="bg-white rounded border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500">เคสวิกฤต T1–T2/ชม.</div>
                <div className="text-base font-bold font-mono-tabular text-red-700">
                  {focusedPoint.highAcuityAvg}
                </div>
              </div>
              <div className="bg-white rounded border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500">ผู้ป่วย/RN/ชม.</div>
                <div className="text-base font-bold font-mono-tabular text-[#0F294A]">
                  {focusedPoint.patientsPerNursePerHour}
                </div>
              </div>
              <div className="bg-white rounded border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500">ดัชนี WI/RN/ชม.</div>
                <div className="text-base font-bold font-mono-tabular text-amber-800">
                  {focusedPoint.weightedPerNursePerHour}
                </div>
              </div>
            </div>
          </div>

          {/* Clickable Top 3 Peak Hours */}
          <div className="space-y-1 pt-1 border-t border-slate-200">
            <div className="text-[10px] font-semibold text-slate-600">
              3 ชั่วโมงเร่งด่วนสูงสุด (แตะเพื่อดู):
            </div>
            <div className="flex flex-wrap gap-1">
              {topPeakHours.map((pt, idx) => {
                const isSelected = focusedPoint.hour === pt.hour;
                return (
                  <button
                    key={pt.hour}
                    type="button"
                    onClick={() => {
                      setHoveredHour(pt.hour);
                      const slot = pt.hour >= 8 && pt.hour < 16 ? pt.hour - 8 : pt.hour >= 16 ? pt.hour - 16 : pt.hour;
                      setHoveredSlot(slot);
                    }}
                    className={`min-h-[26px] px-2 py-0.5 rounded border text-[10px] font-mono-tabular font-semibold cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-red-700 border-red-800 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-red-50 hover:border-red-300'
                    }`}
                  >
                    #{idx + 1} {pt.label} ({getPointValue(pt, metric)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-[10px] text-slate-500 leading-snug">
            WI ถ่วงน้ำหนักตามความเร่งด่วน (T1=4.0, T2=2.8, T3=1.8, T4=1.2, T5=0.9)
          </div>
        </div>
      </div>

      {/* 3-Shift Head-to-Head Summary Cards (Metric-Consistent Peak Hour) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 border-t border-slate-100">
        {dist.shiftSummaries.map((s) => {
          const style = SHIFT_BAR_COLORS[s.shiftKey];
          const wPct = Math.round((s.weightedScoreTotal / shiftMaxScore) * 100);
          const isHeaviest = heaviestShift?.shiftKey === s.shiftKey;
          const cardPeakLabel =
            metric === 'perNurseWeighted' ? s.peakWeightedHourLabel : s.peakHourLabel;
          const cardPeakValue =
            metric === 'volume'
              ? `${s.peakHourAvgPatients} ราย/ชม.`
              : metric === 'perNurseVolume'
                ? `${s.peakHourPerNurse} ราย/RN`
                : `WI/RN ${s.peakWeightedHourPerNurse}`;
          return (
            <div
              key={s.shiftKey}
              className={`rounded-lg border p-3 space-y-2 text-xs ${
                isHeaviest
                  ? 'border-red-300 bg-red-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <span className={`w-2.5 h-2.5 rounded-sm ${style.dot}`} />
                  {s.label}
                  {isHeaviest && (
                    <span className="px-1.5 py-0.5 rounded bg-red-700 text-white text-[9px] font-bold">
                      หนักสุด
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-600 whitespace-nowrap">
                  RN {s.avgNursesOnDuty} คน
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>สัดส่วนภาระงานรวม (WI)</span>
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {s.weightedSharePct}% ({s.weightedScoreTotal.toLocaleString()})
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${wPct}%`, backgroundColor: style.hex }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-0.5 text-slate-700 font-mono-tabular">
                <span>พีคสุด: {cardPeakLabel}</span>
                <span className="font-semibold text-red-700">{cardPeakValue}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
