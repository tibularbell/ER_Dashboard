import { useMemo, useState } from 'react';
import { Clock, Flame } from 'lucide-react';
import {
  ErVisitRecord,
  NurseShiftWorkloadItem,
  ShiftKey,
} from '../types/er';
import { computeShiftWorkloadDistribution } from '../utils/nurseWorkload';

const SHIFT_BAR_COLORS: Record<
  ShiftKey,
  { hex: string; peakHex: string; badge: string; label: string; dot: string }
> = {
  morning: {
    hex: '#0284C7',
    peakHex: '#0369A1',
    badge: 'bg-sky-50 text-sky-900 border-sky-200',
    label: 'เวรเช้า (08:00–15:59)',
    dot: 'bg-sky-600',
  },
  afternoon: {
    hex: '#D97706',
    peakHex: '#B45309',
    badge: 'bg-amber-50 text-amber-950 border-amber-200',
    label: 'เวรบ่าย (16:00–23:59)',
    dot: 'bg-amber-600',
  },
  night: {
    hex: '#312E81',
    peakHex: '#1E1B4B',
    badge: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    label: 'เวรดึก (00:00–07:59)',
    dot: 'bg-indigo-900',
  },
};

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
  const [metric, setMetric] = useState<'volume' | 'perNurseWeighted'>('perNurseWeighted');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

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
    const order = [...Array.from({ length: 16 }, (_, i) => i + 8), ...Array.from({ length: 8 }, (_, i) => i)];
    return order.map((h) => dist.hourlyPoints[h]);
  }, [dist.hourlyPoints]);

  const maxVal = useMemo(() => {
    const vals = orderedHours.map((p) =>
      metric === 'volume' ? p.avgPatientsPerDay : p.weightedPerNursePerHour,
    );
    return Math.max(0.5, ...vals);
  }, [orderedHours, metric]);

  const peakPoint =
    metric === 'volume' ? dist.heaviestHour : dist.heaviestWeightedHour;
  const focusedPoint =
    hoveredHour !== null ? dist.hourlyPoints[hoveredHour] : peakPoint;

  const shiftMaxScore = useMemo(
    () => Math.max(1, ...dist.shiftSummaries.map((s) => s.weightedScoreTotal)),
    [dist.shiftSummaries],
  );

  return (
    <div className="border border-slate-200 rounded-lg p-3.5 sm:p-4 bg-white space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-[#0F294A]">
            เปรียบเทียบภาระงาน (Workload Distribution) เวรเช้า · เวรบ่าย · เวรดึก รายชั่วโมง
          </h4>
          <p className="text-[11px] text-slate-500">
            วิเคราะห์ชั่วโมงเร่งด่วนที่พยาบาลรับภาระหนักที่สุด (เรียงตามรอบเวร 08:00–07:59 น.)
          </p>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setMetric('perNurseWeighted')}
            className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              metric === 'perNurseWeighted'
                ? 'bg-[#0F294A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ภาระงานถ่วงน้ำหนัก/RN
          </button>
          <button
            type="button"
            onClick={() => setMetric('volume')}
            className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              metric === 'volume'
                ? 'bg-[#0F294A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ผู้ป่วยเฉลี่ย/ชั่วโมง
          </button>
        </div>
      </div>

      {/* Interactive Peak / Hover Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-8 w-full overflow-x-auto pb-1">
          <div className="min-w-[560px]">
            <svg
              viewBox="0 0 600 185"
              className="w-full h-48"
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
                const y = 148 - frac * 108;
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

                const value =
                  metric === 'volume' ? pt.avgPatientsPerDay : pt.weightedPerNursePerHour;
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
                      opacity={hoveredHour !== null && !isHovered ? 0.55 : 1}
                    >
                      <title>
                        {pt.label} น. ({color.label}) · เฉลี่ย {pt.avgPatientsPerDay} ราย/ชม. · {pt.patientsPerNursePerHour} ราย/RN · WI/RN {pt.weightedPerNursePerHour}
                      </title>
                    </rect>
                    {isPeak && (
                      <circle cx={x + barW / 2} cy={Math.max(36, y - 6)} r={3} fill="#B91C1C" />
                    )}
                    <text
                      x={x + barW / 2}
                      y={163}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight={isPeak || isHovered ? 700 : 400}
                      fill={isPeak ? '#B91C1C' : '#475569'}
                    >
                      {String(pt.hour).padStart(2, '0')}
                    </text>
                  </g>
                );
              })}

              <text x={311} y={179} textAnchor="middle" fontSize={9.5} fill="#64748B">
                ชั่วโมงของวัน (08:00 น. – 07:59 น.) · จุดสีแดง = ชั่วโมงที่ภาระงานสูงสุด
              </text>
            </svg>
          </div>
        </div>

        {/* Focused Hour Detail Card */}
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3 flex flex-col justify-between gap-2.5 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-[#0F294A]">
                {focusedPoint.hour === peakPoint.hour ? (
                  <Flame className="w-3.5 h-3.5 text-red-700" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#0F294A]" />
                )}
                {focusedPoint.hour === peakPoint.hour ? 'ชั่วโมงภาระหนักที่สุด' : 'รายละเอียดชั่วโมงที่เลือก'}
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

            <div className="grid grid-cols-2 gap-2 pt-1.5">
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

          <div className="text-[10px] text-slate-500 leading-snug">
            ดัชนี WI ถ่วงน้ำหนักตามความเร่งด่วน (T1=4.0, T2=2.8, T3=1.8, T4=1.2, T5=0.9) เพื่อสะท้อนภาระการดูแลจริงต่อพยาบาล
          </div>
        </div>
      </div>

      {/* 3-Shift Head-to-Head Peak Comparison Bars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 border-t border-slate-100">
        {dist.shiftSummaries.map((s) => {
          const style = SHIFT_BAR_COLORS[s.shiftKey];
          const wPct = Math.round((s.weightedScoreTotal / shiftMaxScore) * 100);
          return (
            <div
              key={s.shiftKey}
              className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <span className={`w-2.5 h-2.5 rounded-sm ${style.dot}`} />
                  {s.label}
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-600">
                  RN {s.avgNursesOnDuty} คน/เวร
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
                <span>พีคสุด: {s.peakHourLabel}</span>
                <span className="font-semibold text-red-700">
                  WI/RN {s.peakHourWeightedPerNurse}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
