import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
} from 'lucide-react';
import {
  DailyDutyRoster,
  ErTargetConfig,
  ErVisitRecord,
  InsuranceRightType,
  MonthlySummaryMetrics,
  ReferDestinationHospital,
  ShiftKey,
  TriageLevel,
} from '../types/er';
import {
  computeIndividualNurseWorkload,
  computeNurseShiftWorkload,
} from '../utils/nurseWorkload';
import { ShiftWorkloadComparison } from './ShiftWorkloadComparison';
import { TriageBadge } from './TriageBadge';

interface SectionCardProps {
  id: string;
  number: number | string;
  title: string;
  subtitle?: string;
  variant?: 'navy' | 'red';
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export function SectionCard({
  id,
  number,
  title,
  subtitle,
  variant = 'navy',
  rightSlot,
  children,
}: SectionCardProps) {
  const headerBg =
    variant === 'red' ? 'bg-[#B91C1C]' : 'bg-[#0F294A]';

  return (
    <section
      id={id}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-20"
    >
      <div
        className={`${headerBg} text-white px-4 py-2.5 flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-white/15 text-xs font-bold font-mono-tabular shrink-0">
            {number}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-white/75 truncate">{subtitle}</p>
            )}
          </div>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Section1KpiSummary({
  summary,
  targets,
}: {
  summary: MonthlySummaryMetrics;
  targets: ErTargetConfig;
}) {
  const items = [
    {
      label: 'ผู้ป่วยมารับบริการทั้งหมด',
      value: summary.totalVisits.toLocaleString(),
      unit: 'ราย',
      target: `เฉลี่ย ${summary.avgPerDay} ราย/วัน`,
      pass: true,
    },
    {
      label: 'เวลารอพบแพทย์ Triage 2',
      value: `${summary.avgWaitByTriage[2]}`,
      unit: 'นาที',
      target: `เป้า ≤ ${targets.triage2MaxWaitMin} น.`,
      pass: summary.avgWaitByTriage[2] <= targets.triage2MaxWaitMin,
    },
    {
      label: 'อยู่ใน ER > 4 ชั่วโมง',
      value: `${summary.losOver4hPct}%`,
      unit: `(${summary.losOver4hCount.toLocaleString()} ราย)`,
      target: `เป้า ≤ ${targets.losOver4hMaxPct}%`,
      pass: summary.losOver4hPct <= targets.losOver4hMaxPct,
    },
    {
      label: 'อยู่ใน ER > 6 ชั่วโมง',
      value: `${summary.losOver6hPct}%`,
      unit: `(${summary.losOver6hCount.toLocaleString()} ราย)`,
      target: `เป้า ≤ ${targets.losOver6hMaxPct}%`,
      pass: summary.losOver6hPct <= targets.losOver6hMaxPct,
    },
    {
      label: 'Under-triage (คัดกรองต่ำ)',
      value: `${summary.underTriagePct}%`,
      unit: `(${summary.underTriageCount} ราย)`,
      target: `เป้า ≤ ${targets.underTriageMaxPct}%`,
      pass: summary.underTriagePct <= targets.underTriageMaxPct,
    },
    {
      label: 'กลับมาซ้ำภายใน 48 ชม.',
      value: `${summary.revisit48hPct}%`,
      unit: `(${summary.revisit48hCount} ราย)`,
      target: `เป้า ≤ ${targets.revisit48hMaxPct}%`,
      pass: summary.revisit48hPct <= targets.revisit48hMaxPct,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {items.map((kpi) => (
        <div
          key={kpi.label}
          className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-slate-600 font-medium">{kpi.label}</span>
            <span
              className={`text-[11px] font-semibold whitespace-nowrap ${
                kpi.pass ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {kpi.pass ? 'ผ่านเกณฑ์' : 'เกินเป้าหมาย'}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-900 font-mono-tabular">
              {kpi.value}
            </span>
            <span className="text-xs text-slate-500">{kpi.unit}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono-tabular">
            {kpi.target}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Section2MonthlyTrend({
  summaries,
  activeMonthKey,
  onSelectMonth,
}: {
  summaries: MonthlySummaryMetrics[];
  activeMonthKey: string;
  onSelectMonth: (monthKey: string) => void;
}) {
  const ordered = [...summaries].reverse();
  const maxVal = Math.max(...ordered.map((m) => m.totalVisits), 1);

  return (
    <div className="space-y-3">
      <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-4">
        {ordered.map((m) => {
          const hPct = Math.max(10, Math.round((m.totalVisits / maxVal) * 100));
          const isSelected = m.monthKey === activeMonthKey;
          return (
            <button
              key={m.monthKey}
              type="button"
              onClick={() => onSelectMonth(m.monthKey)}
              className="flex-1 flex flex-col items-center group cursor-pointer min-w-0"
              title={`${m.thaiMonthLabel}: ${m.totalVisits.toLocaleString()} ราย`}
            >
              <span className="text-[10px] font-mono-tabular text-slate-500 mb-1 hidden sm:block">
                {m.totalVisits.toLocaleString()}
              </span>
              <div className="w-full h-32 flex items-end">
                <div
                  style={{ height: `${hPct}%` }}
                  className={`w-full rounded-t transition-opacity ${
                    isSelected
                      ? 'bg-[#0F294A]'
                      : 'bg-blue-600/80 group-hover:bg-blue-700'
                  }`}
                />
              </div>
              <span
                className={`text-[10px] mt-1.5 truncate w-full text-center ${
                  isSelected ? 'font-bold text-[#0F294A]' : 'text-slate-500'
                }`}
              >
                {m.thaiMonthShort.replace(' 2569', '')}
              </span>
            </button>
          );
        })}
      </div>
      <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-slate-700">
        คลิกแท่งเดือนเพื่อสลับช่วงข้อมูล · รวม 12 เดือน{' '}
        <span className="font-bold font-mono-tabular">
          {ordered.reduce((s, m) => s + m.totalVisits, 0).toLocaleString()}
        </span>{' '}
        ราย
      </div>
    </div>
  );
}

export function Section3HourlyChart({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const maxVal = Math.max(...summary.hourlyCounts, 1);
  const shiftMorning = summary.hourlyCounts.slice(8, 16).reduce((a, b) => a + b, 0);
  const shiftAfternoon = summary.hourlyCounts.slice(16, 24).reduce((a, b) => a + b, 0);
  const shiftNight = summary.hourlyCounts.slice(0, 8).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      <div className="h-40 flex items-end gap-1 pt-4">
        {summary.hourlyCounts.map((count, hour) => {
          const hPct = Math.max(6, Math.round((count / maxVal) * 100));
          const isPeak = hour >= 9 && hour <= 13;
          return (
            <div
              key={hour}
              className="flex-1 flex flex-col items-center min-w-0"
              title={`${String(hour).padStart(2, '0')}:00 น. · ${count.toLocaleString()} ราย`}
            >
              <div className="w-full h-28 flex items-end">
                <div
                  style={{ height: `${hPct}%` }}
                  className={`w-full rounded-t ${
                    isPeak ? 'bg-red-600' : 'bg-blue-600'
                  }`}
                />
              </div>
              <span className="text-[9px] font-mono-tabular text-slate-500 mt-1">
                {hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}
              </span>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-slate-100">
        <div className="p-2 rounded bg-slate-50">
          <div className="text-slate-500">เวรดึก (00–08)</div>
          <div className="font-bold font-mono-tabular text-slate-900">
            {shiftNight.toLocaleString()} ราย
          </div>
        </div>
        <div className="p-2 rounded bg-red-50/70">
          <div className="text-red-700">เวรเช้า (08–16)</div>
          <div className="font-bold font-mono-tabular text-red-800">
            {shiftMorning.toLocaleString()} ราย
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50">
          <div className="text-slate-500">เวรบ่าย (16–24)</div>
          <div className="font-bold font-mono-tabular text-slate-900">
            {shiftAfternoon.toLocaleString()} ราย
          </div>
        </div>
      </div>
    </div>
  );
}

export function Section4TriageBreakdown({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const levels: { level: TriageLevel; label: string; color: string }[] = [
    { level: 1, label: 'Resuscitation (แดง)', color: 'bg-[#B91C1C]' },
    { level: 2, label: 'Emergency (ส้ม)', color: 'bg-[#F97316]' },
    { level: 3, label: 'Urgency (เหลือง)', color: 'bg-[#FDE047] border border-yellow-600/60' },
    { level: 4, label: 'Semi-urgency (เขียว)', color: 'bg-[#15803D]' },
    { level: 5, label: 'Non-urgency (น้ำเงิน)', color: 'bg-[#1D4ED8]' },
  ];

  return (
    <div className="space-y-3">
      {levels.map((item) => {
        const count = summary.triageCounts[item.level];
        const pct = summary.totalVisits
          ? Number(((count / summary.totalVisits) * 100).toFixed(1))
          : 0;
        return (
          <div key={item.level} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 min-w-0 font-medium text-slate-800">
                <TriageBadge level={item.level} variant="compact" />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="font-mono-tabular text-slate-900 font-semibold whitespace-nowrap shrink-0">
                {count.toLocaleString()} ราย ({pct}%)
              </span>
            </div>
            <div className="h-3 sm:h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.max(pct, count > 0 ? 2 : 0)}%` }}
                className={`h-full rounded-full ${item.color}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Section5DoctorWait({
  summary,
  targets,
}: {
  summary: MonthlySummaryMetrics;
  targets: ErTargetConfig;
}) {
  const rows: { level: TriageLevel; name: string; target: number }[] = [
    { level: 1, name: 'Triage 1 (ทันที)', target: targets.triage1MaxWaitMin },
    { level: 2, name: 'Triage 2 (ฉุกเฉิน)', target: targets.triage2MaxWaitMin },
    { level: 3, name: 'Triage 3 (เร่งด่วน)', target: targets.triage3MaxWaitMin },
    { level: 4, name: 'Triage 4 (กึ่งเร่งด่วน)', target: targets.triage4MaxWaitMin },
    { level: 5, name: 'Triage 5 (ไม่เร่งด่วน)', target: targets.triage5MaxWaitMin },
  ];

  return (
    <div className="space-y-2.5">
      {rows.map((r) => {
        const actual = summary.avgWaitByTriage[r.level];
        const pass = actual <= r.target;
        const barPct = Math.min(100, Math.round((actual / Math.max(1, r.target, 30)) * 100));
        return (
          <div key={r.level} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-700 font-medium">{r.name}</span>
              <div className="flex items-center gap-2 font-mono-tabular">
                <span className="font-bold text-slate-900">{actual} น.</span>
                <span className="text-slate-400">/ เป้า ≤ {r.target} น.</span>
                <span className={pass ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                  {pass ? 'ผ่าน' : 'เกิน'}
                </span>
              </div>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.max(4, barPct)}%` }}
                className={`h-full rounded-full ${pass ? 'bg-blue-600' : 'bg-red-600'}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Section6Dispositions({
  summary,
  onJumpRefer,
}: {
  summary: MonthlySummaryMetrics;
  onJumpRefer?: () => void;
}) {
  const entries = Object.entries(summary.dispositions);
  return (
    <div className="space-y-2.5">
      {entries.map(([label, count]) => {
        const pct = summary.totalVisits
          ? Number(((count / summary.totalVisits) * 100).toFixed(1))
          : 0;
        const isDeath = label.includes('เสียชีวิต');
        const isAma = label.includes('หนีกลับ');
        const isRefer = label.includes('ส่งต่อ');

        if (isRefer && onJumpRefer) {
          return (
            <button
              key={label}
              type="button"
              onClick={onJumpRefer}
              title="ดูแผนภูมิวงกลมโรงพยาบาลปลายทางที่ส่งต่อ (Refer Out)"
              className="w-full flex items-center justify-between gap-2 text-xs py-1 px-1.5 -mx-1.5 rounded border-b border-slate-100 last:border-b-0 hover:bg-blue-50/70 transition-colors cursor-pointer text-left"
            >
              <span className="text-blue-700 font-semibold underline decoration-blue-300 underline-offset-2">
                {label}
              </span>
              <span className="font-mono-tabular font-semibold text-blue-800 whitespace-nowrap">
                {count.toLocaleString()} ({pct}%)
              </span>
            </button>
          );
        }

        return (
          <div key={label} className="flex items-center justify-between gap-3 text-xs py-1 border-b border-slate-100 last:border-b-0">
            <span className="text-slate-700 font-medium">{label}</span>
            <span
              className={`font-mono-tabular font-semibold whitespace-nowrap ${
                isDeath || isAma ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {count.toLocaleString()} ราย ({pct}%)
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function Section7DailyChart({
  summary,
  selectedDay,
  onSelectDay,
}: {
  summary: MonthlySummaryMetrics;
  selectedDay: number | null;
  onSelectDay: (day: number | null) => void;
}) {
  const maxCount = Math.max(...summary.dailyPoints.map((d) => d.count), 1);

  return (
    <div className="space-y-3">
      <div className="h-44 flex items-end gap-1 pt-4 overflow-x-auto">
        {summary.dailyPoints.map((d) => {
          const hPct = Math.max(8, Math.round((d.count / maxCount) * 100));
          const isSelected = selectedDay === d.day;
          const isHigh = d.count >= summary.maxDay.count * 0.94;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onSelectDay(isSelected ? null : d.day)}
              title={`วันที่ ${d.day} ${summary.thaiMonthShort}: ${d.count} ราย`}
              className="flex-1 min-w-[14px] flex flex-col items-center group cursor-pointer"
            >
              <div className="w-full h-32 flex items-end">
                <div
                  style={{ height: `${hPct}%` }}
                  className={`w-full rounded-t transition-colors ${
                    isSelected
                      ? 'bg-[#0F294A] ring-2 ring-blue-500'
                      : isHigh
                        ? 'bg-blue-700'
                        : 'bg-blue-500/85 group-hover:bg-blue-700'
                  }`}
                />
              </div>
              <span
                className={`text-[10px] font-mono-tabular mt-1 ${
                  isSelected ? 'font-bold text-[#0F294A]' : 'text-slate-500'
                }`}
              >
                {d.day}
              </span>
            </button>
          );
        })}
      </div>
      <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>
          เฉลี่ย <strong className="font-mono-tabular">{summary.avgPerDay}</strong> ราย/วัน
        </span>
        <span aria-hidden="true">·</span>
        <span>
          สูงสุดวันที่ <strong className="font-mono-tabular">{summary.maxDay.day}</strong> ({summary.maxDay.count} ราย)
        </span>
        <span aria-hidden="true">·</span>
        <span>
          ต่ำสุดวันที่ <strong className="font-mono-tabular">{summary.minDay.day}</strong> ({summary.minDay.count} ราย)
        </span>
        <span aria-hidden="true">·</span>
        <span className="text-blue-700 font-medium">
          {selectedDay ? `กำลังกรองวันที่ ${selectedDay} (คลิกซ้ำเพื่อดูทั้งเดือน)` : 'คลิกแท่งเพื่อดูรายวัน'}
        </span>
      </div>
    </div>
  );
}

export function Section8TimeInEr({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const buckets = [
    { label: '< 1 ชม.', count: summary.losBuckets.under1h, color: 'bg-blue-500' },
    { label: '1-2 ชม.', count: summary.losBuckets.h1to2, color: 'bg-blue-600' },
    { label: '2-4 ชม.', count: summary.losBuckets.h2to4, color: 'bg-amber-400' },
    { label: '4-6 ชม.', count: summary.losBuckets.h4to6, color: 'bg-orange-600' },
    { label: '> 6 ชม.', count: summary.losBuckets.over6h, color: 'bg-red-600' },
  ];
  const maxB = Math.max(...buckets.map((b) => b.count), 1);

  return (
    <div className="space-y-3">
      <div className="h-44 flex items-end gap-4 pt-4 px-2">
        {buckets.map((b) => {
          const hPct = Math.max(6, Math.round((b.count / maxB) * 100));
          return (
            <div key={b.label} className="flex-1 flex flex-col items-center min-w-0">
              <span className="text-xs font-mono-tabular font-semibold text-slate-700 mb-1">
                {b.count.toLocaleString()}
              </span>
              <div className="w-full h-28 flex items-end">
                <div
                  style={{ height: `${hPct}%` }}
                  className={`w-full rounded-t ${b.color}`}
                />
              </div>
              <span className="text-[11px] text-slate-600 mt-1.5 whitespace-nowrap">
                {b.label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-slate-700">
        มัธยฐาน <strong className="font-mono-tabular">{summary.medianLosMin} นาที</strong> · อยู่ใน ER &gt; 4 ชม.{' '}
        <strong className="font-mono-tabular">
          {summary.losOver4hCount.toLocaleString()} ราย ({summary.losOver4hPct}%)
        </strong>{' '}
        · &gt; 6 ชม. <strong className="font-mono-tabular text-red-700">{summary.losOver6hCount.toLocaleString()} ราย</strong>
      </div>
    </div>
  );
}

export function Section9And10RankedBars({
  items,
  barColor,
}: {
  items: { name: string; count: number; pct: number }[];
  barColor: string;
}) {
  const maxVal = Math.max(...items.map((i) => i.count), 1);
  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        const wPct = Math.max(4, Math.round((item.count / maxVal) * 100));
        return (
          <div key={item.name} className="grid grid-cols-12 items-center gap-2 text-xs">
            <div className="col-span-5 sm:col-span-4 truncate text-slate-700 font-medium" title={item.name}>
              <span className="font-mono-tabular text-slate-400 mr-1.5">{idx + 1}</span>
              {item.name}
            </div>
            <div className="col-span-4 sm:col-span-5">
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div style={{ width: `${wPct}%` }} className={`h-full rounded-full ${barColor}`} />
              </div>
            </div>
            <div className="col-span-3 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
              {item.count.toLocaleString()} ({item.pct}%)
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Section11Alerts({
  summary,
  onJumpSection,
}: {
  summary: MonthlySummaryMetrics;
  onJumpSection: (id: string) => void;
}) {
  return (
    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
      {summary.alerts.map((al) => {
        const isCrit = al.severity === 'critical';
        const isWarn = al.severity === 'warning';
        return (
          <button
            key={al.id}
            type="button"
            onClick={() => al.targetSectionId && onJumpSection(al.targetSectionId)}
            className={`w-full text-left p-2.5 rounded-lg border flex items-center justify-between gap-2.5 transition-colors hover:bg-slate-50 cursor-pointer ${
              isCrit
                ? 'border-red-200 bg-red-50/40'
                : isWarn
                  ? 'border-amber-200 bg-amber-50/30'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {isCrit ? (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : isWarn ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {al.title}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{al.detail}</div>
              </div>
            </div>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${
                isCrit
                  ? 'bg-red-100 text-red-800'
                  : isWarn
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {al.statusLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Section12Heatmap({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const days = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  const allVals = summary.heatmapMatrix.flat();
  const maxVal = Math.max(...allVals, 1);

  const cellStyle = (val: number) => {
    const ratio = val / maxVal;
    if (ratio >= 0.85) return 'bg-red-600 text-white font-bold';
    if (ratio >= 0.65) return 'bg-red-400 text-white font-semibold';
    if (ratio >= 0.45) return 'bg-rose-200 text-slate-900';
    if (ratio >= 0.25) return 'bg-rose-100 text-slate-800';
    return 'bg-slate-50 text-slate-600';
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[11px] font-mono-tabular">
        <thead>
          <tr>
            <th className="p-1.5 text-left text-slate-500 font-medium w-10">วัน</th>
            {Array.from({ length: 24 }, (_, h) => (
              <th key={h} className="p-1 text-center text-slate-500 font-medium min-w-[30px]">
                {String(h).padStart(2, '0')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {summary.heatmapMatrix.map((row, dIdx) => (
            <tr key={days[dIdx]} className="border-t border-white">
              <td className="p-1.5 font-sans font-semibold text-slate-700">{days[dIdx]}</td>
              {row.map((val, hIdx) => (
                <td key={hIdx} className="p-0.5">
                  <div
                    className={`py-1 px-1 rounded text-center ${cellStyle(val)}`}
                    title={`${days[dIdx]} ${String(hIdx).padStart(2, '0')}:00 น. · เฉลี่ย ${val} ราย/ชม.`}
                  >
                    {val.toFixed(1)}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Section13To15QualityGrid({
  summary,
  targets,
}: {
  summary: MonthlySummaryMetrics;
  targets: ErTargetConfig;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <SectionCard
        id="sec-13"
        number={13}
        title="ความแม่นยำการคัดกรอง (Triage Accuracy)"
      >
        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">คัดกรองตรงระดับ (Exact match)</span>
            <span className="font-bold font-mono-tabular text-emerald-700">
              {summary.exactTriagePct}%
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">
              Under-triage (เป้า ≤ {targets.underTriageMaxPct}%)
            </span>
            <span
              className={`font-bold font-mono-tabular ${
                summary.underTriagePct <= targets.underTriageMaxPct
                  ? 'text-emerald-700'
                  : 'text-red-700'
              }`}
            >
              {summary.underTriageCount} ราย ({summary.underTriagePct}%)
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5">
            <span className="text-slate-600">
              Over-triage (เป้า ≤ {targets.overTriageMaxPct}%)
            </span>
            <span
              className={`font-bold font-mono-tabular ${
                summary.overTriagePct <= targets.overTriageMaxPct
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {summary.overTriageCount} ราย ({summary.overTriagePct}%)
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        id="sec-14"
        number={14}
        title="กลับมาซ้ำภายใน 48 / 72 ชั่วโมง"
      >
        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">
              Revisit ≤ 48 ชม. (เป้า ≤ {targets.revisit48hMaxPct}%)
            </span>
            <span
              className={`font-bold font-mono-tabular ${
                summary.revisit48hPct <= targets.revisit48hMaxPct
                  ? 'text-emerald-700'
                  : 'text-red-700'
              }`}
            >
              {summary.revisit48hCount} ราย ({summary.revisit48hPct}%)
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">
              Revisit ≤ 72 ชม. (เป้า ≤ {targets.revisit72hMaxPct}%)
            </span>
            <span className="font-bold font-mono-tabular text-slate-900">
              {summary.revisit72hCount} ราย ({summary.revisit72hPct}%)
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5">
            <span className="text-slate-600">กลับมาซ้ำแล้วต้อง Admit</span>
            <span className="font-bold font-mono-tabular text-amber-700">
              {summary.revisit48hAdmittedCount} ราย
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        id="sec-15"
        number={15}
        title="เทียบระดับความแออัด (ER Overcrowding)"
      >
        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">อัตราครองเตียงเฉลี่ย</span>
            <span className="font-bold font-mono-tabular text-slate-900">
              {summary.avgOccupancyPct}% (ความจุ {targets.erBedCapacity} เตียง)
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
            <span className="text-slate-600">ผู้ป่วยพร้อมกันสูงสุดช่วง Peak</span>
            <span className="font-bold font-mono-tabular text-slate-900">
              {summary.peakConcurrentPatients} ราย
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5">
            <span className="text-slate-600">สถานะความแออัด</span>
            <span
              className={`font-bold ${
                summary.overcrowdingStatus.includes('แออัดสูง')
                  ? 'text-red-700'
                  : summary.overcrowdingStatus.includes('ปานกลาง')
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {summary.overcrowdingStatus}
            </span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

const INSURANCE_COLORS: Record<
  InsuranceRightType,
  { hex: string; barClass: string; swatchClass: string }
> = {
  'สิทธิบัตรทอง (UC)': {
    hex: '#1D4ED8',
    barClass: 'bg-blue-700',
    swatchClass: 'bg-blue-700',
  },
  'ประกันสังคม (SSS)': {
    hex: '#0D9488',
    barClass: 'bg-teal-600',
    swatchClass: 'bg-teal-600',
  },
  'ข้าราชการ / อปท.': {
    hex: '#4F46E5',
    barClass: 'bg-indigo-600',
    swatchClass: 'bg-indigo-600',
  },
  'พรบ. / กองทุนทดแทน': {
    hex: '#D97706',
    barClass: 'bg-amber-600',
    swatchClass: 'bg-amber-600',
  },
  'ชำระเงินเอง / อื่นๆ': {
    hex: '#64748B',
    barClass: 'bg-slate-500',
    swatchClass: 'bg-slate-500',
  },
};

function formatBahtCompact(val: number): string {
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(2)} ลบ.`;
  }
  return `${val.toLocaleString()} บ.`;
}

export function SectionInsuranceRights({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const [metricMode, setMetricMode] = useState<'visits' | 'cost'>('visits');
  const [hoveredRight, setHoveredRight] = useState<InsuranceRightType | null>(null);

  const items = summary.insuranceBreakdown;
  const totalValue =
    metricMode === 'visits' ? summary.totalVisits : summary.totalEstimatedCostThb;

  if (summary.totalVisits === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500">
        ยังไม่มีข้อมูลผู้ป่วยในเดือนหรือวันที่เลือก
      </div>
    );
  }

  // Donut geometry
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  const slices = items.map((item) => {
    const val = metricMode === 'visits' ? item.count : item.totalCostThb;
    const fraction = totalValue > 0 ? val / totalValue : 0;
    const strokeDasharray = `${fraction * circumference} ${circumference}`;
    const strokeDashoffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return {
      item,
      fraction,
      strokeDasharray,
      strokeDashoffset,
      color: INSURANCE_COLORS[item.name],
    };
  });

  const focusedItem = hoveredRight
    ? items.find((i) => i.name === hoveredRight) ?? items[0]
    : null;
  const topRight = items[0];

  return (
    <div className="space-y-4">
      {/* Top Toolbar & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setMetricMode('visits')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              metricMode === 'visits'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สัดส่วนจำนวนผู้ป่วย (ราย)
          </button>
          <button
            type="button"
            onClick={() => setMetricMode('cost')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              metricMode === 'cost'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ภาระค่าใช้จ่ายประมาณการ (บาท)
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">ค่าใช้จ่าย ER รวม</div>
            <div className="font-bold font-mono-tabular text-slate-900 text-sm">
              {formatBahtCompact(summary.totalEstimatedCostThb)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">เฉลี่ยต่อครั้ง</div>
            <div className="font-bold font-mono-tabular text-slate-900 text-sm">
              {summary.avgCostPerVisitThb.toLocaleString()} บ.
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">สิทธิ์หลักอันดับ 1</div>
            <div className="font-bold text-[#0F294A] truncate text-sm">
              {topRight.shortLabel} ({topRight.pct}%)
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: SVG Donut Chart + Detailed Comparative Cost Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* SVG Donut Chart */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center">
          <div className="relative w-52 h-52">
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="26"
              />
              {slices.map(({ item, strokeDasharray, strokeDashoffset, color }) => {
                const isDimmed = hoveredRight !== null && hoveredRight !== item.name;
                return (
                  <circle
                    key={item.name}
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke={color.hex}
                    strokeWidth={hoveredRight === item.name ? 30 : 26}
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    opacity={isDimmed ? 0.35 : 1}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredRight(item.name)}
                    onMouseLeave={() => setHoveredRight(null)}
                  >
                    <title>
                      {item.name}: {item.count.toLocaleString()} ราย ({item.pct}%) · ค่าใช้จ่าย{' '}
                      {item.totalCostThb.toLocaleString()} บาท ({item.costPct}%)
                    </title>
                  </circle>
                );
              })}
            </svg>

            {/* Center KPI */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
              <span className="text-[11px] text-slate-500 truncate max-w-[120px]">
                {focusedItem
                  ? focusedItem.shortLabel
                  : metricMode === 'visits'
                    ? 'ผู้ป่วยทั้งหมด'
                    : 'ภาระค่าใช้จ่ายรวม'}
              </span>
              <span className="text-lg font-bold font-mono-tabular text-slate-900 mt-0.5">
                {focusedItem
                  ? metricMode === 'visits'
                    ? `${focusedItem.pct}%`
                    : `${focusedItem.costPct}%`
                  : metricMode === 'visits'
                    ? `${summary.totalVisits.toLocaleString()}`
                    : formatBahtCompact(summary.totalEstimatedCostThb)}
              </span>
              <span className="text-[11px] font-mono-tabular text-slate-500">
                {focusedItem
                  ? metricMode === 'visits'
                    ? `${focusedItem.count.toLocaleString()} ราย`
                    : `${focusedItem.totalCostThb.toLocaleString()} บ.`
                  : metricMode === 'visits'
                    ? 'ราย'
                    : 'ประมาณการ'}
              </span>
            </div>
          </div>

          {/* Interactive 1-line Legend Summary */}
          <div className="text-[11px] text-slate-500 text-center mt-1">
            ชี้ที่กราฟหรือแถวตารางเพื่อเปรียบเทียบสัดส่วนรายสิทธิ์
          </div>
        </div>

        {/* Stacked Comparison & Cost Breakdown Table */}
        <div className="lg:col-span-8 space-y-3">
          {/* 100% Stacked Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>
                แถบสัดส่วนรวม (
                {metricMode === 'visits' ? 'จำแนกตามจำนวนผู้ป่วย' : 'จำแนกตามภาระค่าใช้จ่าย'})
              </span>
              <span className="font-mono-tabular">100.0%</span>
            </div>
            <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
              {items.map((item) => {
                const w = metricMode === 'visits' ? item.pct : item.costPct;
                if (w <= 0) return null;
                return (
                  <div
                    key={item.name}
                    style={{ width: `${w}%` }}
                    onMouseEnter={() => setHoveredRight(item.name)}
                    onMouseLeave={() => setHoveredRight(null)}
                    className={`h-full transition-opacity cursor-pointer ${INSURANCE_COLORS[item.name].barClass} ${
                      hoveredRight && hoveredRight !== item.name ? 'opacity-40' : 'opacity-100'
                    }`}
                    title={`${item.name}: ${w}%`}
                  />
                );
              })}
            </div>
          </div>

          {/* Crisp Tabular Breakdown Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 text-left font-semibold">ประเภทสิทธิ์การรักษา</th>
                  <th className="py-2 px-2.5 text-right font-semibold">จำนวน (ราย)</th>
                  <th className="py-2 px-2.5 text-right font-semibold">สัดส่วนผู้ป่วย</th>
                  <th className="py-2 px-2.5 text-right font-semibold">ค่าใช้จ่ายรวม (บาท)</th>
                  <th className="py-2 px-2.5 text-right font-semibold">สัดส่วนงบ</th>
                  <th className="py-2 px-3 text-right font-semibold">เฉลี่ย/ราย</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isActive = hoveredRight === item.name;
                  return (
                    <tr
                      key={item.name}
                      onMouseEnter={() => setHoveredRight(item.name)}
                      onMouseLeave={() => setHoveredRight(null)}
                      className={`transition-colors ${
                        isActive ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-sm shrink-0 ${INSURANCE_COLORS[item.name].swatchClass}`}
                          />
                          <span>{item.name}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-800 font-semibold">
                        {item.count.toLocaleString()}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                        {item.pct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                        {item.totalCostThb.toLocaleString()}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                        {item.costPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-slate-600">
                        {item.avgCostThb.toLocaleString()} บ.
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

const REFER_HOSPITAL_COLORS: Record<
  ReferDestinationHospital,
  { hex: string; swatchClass: string }
> = {
  'รพ.สระบุรี': { hex: '#0F294A', swatchClass: 'bg-[#0F294A]' },
  'รพ.พระพุทธบาท': { hex: '#2563EB', swatchClass: 'bg-blue-600' },
  'รพ.พระนารายณ์มหาราช': { hex: '#0D9488', swatchClass: 'bg-teal-600' },
  'รพ.พระนครศรีอยุธยา': { hex: '#D97706', swatchClass: 'bg-amber-600' },
  'รพ.ม.ธรรมศาสตร์/ศูนย์เฉพาะทาง': { hex: '#B91C1C', swatchClass: 'bg-red-700' },
  'รพ.เอกชน / ขอกลับภูมิลำเนา': { hex: '#64748B', swatchClass: 'bg-slate-500' },
};

function describePieSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngleRad: number,
  endAngleRad: number,
): string {
  const x1 = cx + r * Math.cos(startAngleRad);
  const y1 = cy + r * Math.sin(startAngleRad);
  const x2 = cx + r * Math.cos(endAngleRad);
  const y2 = cy + r * Math.sin(endAngleRad);
  const largeArcFlag = endAngleRad - startAngleRad > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
}

export function SectionReferDestinations({
  summary,
}: {
  summary: MonthlySummaryMetrics;
}) {
  const [chartType, setChartType] = useState<'pie' | 'donut'>('pie');
  const [hoveredHospital, setHoveredHospital] =
    useState<ReferDestinationHospital | null>(null);

  const items = summary.referDestinations;
  const totalRefer = summary.totalReferOutCount;

  if (totalRefer === 0 || items.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500">
        ไม่มีรายการส่งต่อผู้ป่วย (Refer Out) ในช่วงเวลาที่เลือก
      </div>
    );
  }

  const totalT12 = items.reduce((sum, item) => sum + item.triage12Count, 0);
  const t12Pct = Number(((totalT12 / totalRefer) * 100).toFixed(1));
  const topHospital = items[0];
  const focusedItem = hoveredHospital
    ? items.find((i) => i.name === hoveredHospital) ?? null
    : null;

  const cx = 110;
  const cy = 110;
  const outerR = 88;
  const donutR = 66;
  const donutCircumference = 2 * Math.PI * donutR;

  let currentAngle = -Math.PI / 2;
  let cumulativeFraction = 0;

  const slices = items.map((item) => {
    const fraction = item.count / totalRefer;
    const startAngle = currentAngle;
    const endAngle = currentAngle + fraction * Math.PI * 2;
    const midAngle = (startAngle + endAngle) / 2;
    currentAngle = endAngle;

    const strokeDasharray = `${fraction * donutCircumference} ${donutCircumference}`;
    const strokeDashoffset = -cumulativeFraction * donutCircumference;
    cumulativeFraction += fraction;

    const labelR = outerR * 0.62;
    const labelX = cx + labelR * Math.cos(midAngle);
    const labelY = cy + labelR * Math.sin(midAngle);

    const pathD =
      fraction >= 0.9999
        ? `M ${cx} ${cy - outerR} A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR} Z`
        : describePieSlicePath(cx, cy, outerR, startAngle, endAngle);

    return {
      item,
      fraction,
      pathD,
      midAngle,
      labelX,
      labelY,
      strokeDasharray,
      strokeDashoffset,
      color: REFER_HOSPITAL_COLORS[item.name] ?? { hex: '#64748B', swatchClass: 'bg-slate-500' },
    };
  });

  return (
    <div className="space-y-4">
      {/* Top Toolbar & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setChartType('pie')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartType === 'pie'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            แผนภูมิวงกลม (Pie)
          </button>
          <button
            type="button"
            onClick={() => setChartType('donut')}
            className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartType === 'donut'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            แผนภูมิโดนัท (Donut)
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">ส่งต่อรวม (Refer Out)</div>
            <div className="font-bold font-mono-tabular text-slate-900 text-sm">
              {totalRefer.toLocaleString()} ราย
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">ปลายทางหลักอันดับ 1</div>
            <div className="font-bold text-[#0F294A] truncate text-sm">
              {topHospital.shortLabel} ({topHospital.pct}%)
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">เคสวิกฤต T1–T2</div>
            <div className="font-bold font-mono-tabular text-red-700 text-sm">
              {totalT12.toLocaleString()} ราย ({t12Pct}%)
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: SVG Pie / Donut Chart + Destination Ranking Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 flex flex-col items-center justify-center">
          <div className="relative w-56 h-56">
            {chartType === 'pie' ? (
              <svg viewBox="0 0 220 220" className="w-full h-full" role="img" aria-label="แผนภูมิวงกลมโรงพยาบาลปลายทางที่ส่งต่อ">
                {slices.map(({ item, fraction, pathD, midAngle, labelX, labelY, color }) => {
                  const isActive = hoveredHospital === item.name;
                  const isDimmed = hoveredHospital !== null && !isActive;
                  const offsetDist = isActive ? 6 : 0;
                  const dx = Math.cos(midAngle) * offsetDist;
                  const dy = Math.sin(midAngle) * offsetDist;

                  return (
                    <g
                      key={item.name}
                      transform={`translate(${dx}, ${dy})`}
                      className="transition-transform duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredHospital(item.name)}
                      onMouseLeave={() => setHoveredHospital(null)}
                      onClick={() =>
                        setHoveredHospital((prev) => (prev === item.name ? null : item.name))
                      }
                    >
                      <path
                        d={pathD}
                        fill={color.hex}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        opacity={isDimmed ? 0.38 : 1}
                      >
                        <title>
                          {item.name}: {item.count.toLocaleString()} ราย ({item.pct}%) · T1-T2 {item.triage12Count} ราย · โรคหลัก: {item.topDiagnosis}
                        </title>
                      </path>
                      {fraction >= 0.08 && (
                        <text
                          x={labelX}
                          y={labelY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="fill-white text-[10px] font-bold font-mono-tabular pointer-events-none"
                        >
                          {item.pct.toFixed(0)}%
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="relative w-full h-full">
                <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90" role="img" aria-label="แผนภูมิโดนัทโรงพยาบาลปลายทางที่ส่งต่อ">
                  <circle
                    cx={cx}
                    cy={cy}
                    r={donutR}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="32"
                  />
                  {slices.map(({ item, strokeDasharray, strokeDashoffset, color }) => {
                    const isActive = hoveredHospital === item.name;
                    const isDimmed = hoveredHospital !== null && !isActive;
                    return (
                      <circle
                        key={item.name}
                        cx={cx}
                        cy={cy}
                        r={donutR}
                        fill="none"
                        stroke={color.hex}
                        strokeWidth={isActive ? 36 : 32}
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                        opacity={isDimmed ? 0.35 : 1}
                        className="transition-all duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredHospital(item.name)}
                        onMouseLeave={() => setHoveredHospital(null)}
                        onClick={() =>
                          setHoveredHospital((prev) => (prev === item.name ? null : item.name))
                        }
                      >
                        <title>
                          {item.name}: {item.count.toLocaleString()} ราย ({item.pct}%) · T1-T2 {item.triage12Count} ราย
                        </title>
                      </circle>
                    );
                  })}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                  <span className="text-[11px] text-slate-500 truncate max-w-[116px]">
                    {focusedItem ? focusedItem.shortLabel : 'ส่งต่อทั้งหมด'}
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-slate-900 mt-0.5">
                    {focusedItem ? `${focusedItem.pct}%` : totalRefer.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {focusedItem ? `${focusedItem.count.toLocaleString()} ราย` : 'ราย'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-500 text-center mt-1 min-h-[16px]">
            {focusedItem ? (
              <span>
                <strong className="text-slate-900">{focusedItem.name}</strong> ·{' '}
                <span className="font-mono-tabular">
                  {focusedItem.count.toLocaleString()} ราย ({focusedItem.pct}%)
                </span>{' '}
                · เฉลี่ย {focusedItem.avgLosMin} น.
              </span>
            ) : (
              'ชี้หรือแตะส่วนของกราฟเพื่อดูรายละเอียดโรงพยาบาลปลายทาง'
            )}
          </div>
        </div>

        <div className="lg:col-span-8 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3 text-left font-semibold">โรงพยาบาลปลายทาง</th>
                <th className="py-2 px-2.5 text-right font-semibold">จำนวน (ราย)</th>
                <th className="py-2 px-2.5 text-right font-semibold">สัดส่วน</th>
                <th className="py-2 px-2.5 text-right font-semibold">เคส T1–T2</th>
                <th className="py-2 px-2.5 text-right font-semibold">รอส่งต่อเฉลี่ย</th>
                <th className="py-2 px-3 text-left font-semibold">โรค/สาเหตุหลัก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const isActive = hoveredHospital === item.name;
                const swatch =
                  REFER_HOSPITAL_COLORS[item.name]?.swatchClass ?? 'bg-slate-500';
                return (
                  <tr
                    key={item.name}
                    onMouseEnter={() => setHoveredHospital(item.name)}
                    onMouseLeave={() => setHoveredHospital(null)}
                    onClick={() =>
                      setHoveredHospital((prev) => (prev === item.name ? null : item.name))
                    }
                    className={`transition-colors cursor-pointer ${
                      isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${swatch}`} />
                        <span>{item.name}</span>
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                      {item.count.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                      {item.pct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-red-700 font-medium">
                      {item.triage12Count.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                      {item.avgLosMin} น.
                    </td>
                    <td className="py-2 px-3 text-slate-600 max-w-[200px] truncate" title={item.topDiagnosis}>
                      {item.topDiagnosis}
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

const WORKLOAD_TRIAGE_STYLE: Record<
  TriageLevel,
  { label: string; bar: string; text: string; hex: string }
> = {
  1: { label: 'T1 วิกฤต', bar: 'bg-[#B91C1C]', text: 'text-white', hex: '#B91C1C' },
  2: { label: 'T2 ฉุกเฉิน', bar: 'bg-[#F97316]', text: 'text-slate-950', hex: '#F97316' },
  3: { label: 'T3 เร่งด่วน', bar: 'bg-[#FDE047]', text: 'text-slate-950', hex: '#FDE047' },
  4: { label: 'T4 กึ่งเร่งด่วน', bar: 'bg-[#15803D]', text: 'text-white', hex: '#15803D' },
  5: { label: 'T5 ไม่เร่งด่วน', bar: 'bg-[#1D4ED8]', text: 'text-white', hex: '#1D4ED8' },
};

const WORKLOAD_SHIFT_STYLE: Record<ShiftKey, { label: string; bar: string }> = {
  morning: { label: 'เวรเช้า (08–16 น.)', bar: 'bg-[#0F294A]' },
  afternoon: { label: 'เวรบ่าย (16–24 น.)', bar: 'bg-[#2563EB]' },
  night: { label: 'เวรดึก (00–08 น.)', bar: 'bg-[#64748B]' },
};

const STAFFING_STATUS_CLASS: Record<
  'เหมาะสม' | 'ภาระงานสูง' | 'ควรเสริมกำลัง',
  string
> = {
  เหมาะสม: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  ภาระงานสูง: 'text-amber-800 bg-amber-50 border-amber-200',
  ควรเสริมกำลัง: 'text-red-700 bg-red-50 border-red-200',
};

export function SectionNurseShiftWorkload({
  summary,
  monthVisits,
  rosters,
  selectedDay = null,
  onOpenRoster,
  compact = false,
}: {
  summary: MonthlySummaryMetrics;
  monthVisits?: ErVisitRecord[];
  rosters?: DailyDutyRoster[];
  selectedDay?: number | null;
  onOpenRoster?: () => void;
  compact?: boolean;
}) {
  const [viewMode, setViewMode] = useState<'shift' | 'individual'>('shift');
  const [individualStack, setIndividualStack] = useState<'shift' | 'triage'>('shift');
  const [focusedShift, setFocusedShift] = useState<ShiftKey | null>(null);
  const [focusedNurse, setFocusedNurse] = useState<string | null>(null);

  const shiftItems = useMemo(() => {
    if (monthVisits && rosters && rosters.length > 0) {
      return computeNurseShiftWorkload(
        monthVisits,
        summary.daysInMonth,
        selectedDay,
        rosters,
      );
    }
    return summary.nurseShiftWorkload;
  }, [monthVisits, rosters, selectedDay, summary.daysInMonth, summary.nurseShiftWorkload]);

  const individualItems = useMemo(() => {
    if (!monthVisits || !rosters || rosters.length === 0) return [];
    return computeIndividualNurseWorkload(monthVisits, rosters, selectedDay);
  }, [monthVisits, rosters, selectedDay]);

  const maxShiftPatients = useMemo(
    () => Math.max(1, ...shiftItems.map((s) => s.totalPatients)),
    [shiftItems],
  );

  const maxRatioValue = useMemo(
    () =>
      Math.max(
        14,
        ...shiftItems.map((s) => Math.max(s.patientsPerNursePerShift, s.targetMaxRatio * 1.25)),
      ),
    [shiftItems],
  );

  const maxIndividualPatients = useMemo(
    () => Math.max(1, ...individualItems.map((n) => n.estimatedPatientsTotal)),
    [individualItems],
  );

  const totalAllPatients = useMemo(
    () => shiftItems.reduce((sum, s) => sum + s.totalPatients, 0),
    [shiftItems],
  );

  const busiestShift = useMemo(
    () => [...shiftItems].sort((a, b) => b.totalPatients - a.totalPatients)[0],
    [shiftItems],
  );

  const highestRatioShift = useMemo(
    () =>
      [...shiftItems].sort(
        (a, b) => b.patientsPerNursePerShift - a.patientsPerNursePerShift,
      )[0],
    [shiftItems],
  );

  const shiftsNeedingStaff = useMemo(
    () => shiftItems.filter((s) => s.staffingStatus === 'ควรเสริมกำลัง'),
    [shiftItems],
  );

  const activeIndividual = individualItems.find((n) => n.name === focusedNurse) ?? null;

  return (
    <div className="space-y-4">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-600">
            ผลัดที่ผู้ป่วยสูงสุด
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-[#0F294A] whitespace-nowrap">
              {busiestShift?.label ?? '-'}
            </span>
            <span className="text-base font-bold font-mono-tabular text-slate-900">
              {busiestShift ? `${busiestShift.totalPatients.toLocaleString()} ราย (${busiestShift.pct.toFixed(1)}%)` : '-'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
            {busiestShift ? `เฉลี่ย ${busiestShift.avgPatientsPerDay} ราย/เวร · T1–T2 ${busiestShift.highAcuityCount} ราย` : ''}
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
          <div className="text-[11px] font-medium text-slate-600">
            ภาระงานเฉลี่ยสูงสุดต่อพยาบาล
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-[#0F294A] whitespace-nowrap">
              {highestRatioShift?.label ?? '-'}
            </span>
            <span className="text-base font-bold font-mono-tabular text-slate-900">
              {highestRatioShift
                ? `${highestRatioShift.patientsPerNursePerShift} ราย/คน`
                : '-'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
            {highestRatioShift
              ? `เกณฑ์เป้าหมาย ≤ ${highestRatioShift.targetMaxRatio} ราย/คน/เวร (ประจำ ${highestRatioShift.avgNursesOnDuty} คน)`
              : ''}
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-600">
              ข้อเสนอแนะอัตรากำลังพยาบาล
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {shiftsNeedingStaff.length > 0
                ? `ควรเสริมกำลัง ${shiftsNeedingStaff.map((s) => s.label).join(', ')}`
                : 'อัตรากำลังเพียงพอตามเกณฑ์ทุกผลัด'}
            </div>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {rosters && rosters.length > 0
              ? 'คำนวณเชื่อมโยงกับตารางเวรปัจจุบันแบบเรียลไทม์'
              : 'คำนวณจากเกณฑ์มาตรฐาน 3 / 3 / 2 คนต่อเวร'}
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="มุมมองภาระงานพยาบาล"
          className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'shift'}
            onClick={() => setViewMode('shift')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'shift'
                ? 'bg-[#0F294A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ภาระงานตามผลัดเวร
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'individual'}
            disabled={individualItems.length === 0}
            onClick={() => setViewMode('individual')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              viewMode === 'individual'
                ? 'bg-[#0F294A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สัดส่วนรายบุคคล (RN)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'individual' && (
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setIndividualStack('shift')}
                className={`min-h-[34px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  individualStack === 'shift'
                    ? 'bg-white text-[#0F294A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แยกตามผลัดเวร
              </button>
              <button
                type="button"
                onClick={() => setIndividualStack('triage')}
                className={`min-h-[34px] px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  individualStack === 'triage'
                    ? 'bg-white text-[#0F294A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แยกตาม Triage
              </button>
            </div>
          )}

          {onOpenRoster && (
            <button
              type="button"
              onClick={onOpenRoster}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#0F294A] hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              จัดตารางเวรแพทย์/พยาบาล
            </button>
          )}
        </div>
      </div>

      {viewMode === 'shift' ? (
        <div className="space-y-4">
          <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-2' : 'lg:grid-cols-12'} gap-4`}>
            {/* Chart 1: Stacked Bar Chart — Patients Triaged & Cared per Shift by Triage 1-5 */}
            <div className={`${compact ? '' : 'lg:col-span-7'} border border-slate-200 rounded-lg p-3.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-xs font-bold text-[#0F294A]">
                    จำนวนผู้ป่วยที่คัดกรอง (Triage) และดูแลแยกตามผลัดเวร
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    แสดงสัดส่วนระดับความรุนแรง Triage 1–5 ในแต่ละผลัด 8 ชั่วโมง
                  </p>
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-600">
                  รวม {totalAllPatients.toLocaleString()} ราย
                </div>
              </div>

              <div className="space-y-3.5">
                {shiftItems.map((item) => {
                  const isFocused = focusedShift === null || focusedShift === item.shiftKey;
                  const barScalePct = (item.totalPatients / maxShiftPatients) * 100;
                  return (
                    <div
                      key={item.shiftKey}
                      onMouseEnter={() => setFocusedShift(item.shiftKey)}
                      onMouseLeave={() => setFocusedShift(null)}
                      onClick={() =>
                        setFocusedShift((prev) =>
                          prev === item.shiftKey ? null : item.shiftKey,
                        )
                      }
                      className={`rounded-md p-2 -mx-2 transition-colors cursor-pointer ${
                        focusedShift === item.shiftKey ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      } ${isFocused ? 'opacity-100' : 'opacity-45'}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900">{item.label}</span>{' '}
                          <span className="text-[11px] text-slate-500 font-mono-tabular">
                            ({item.timeRange})
                          </span>
                        </div>
                        <div className="font-mono-tabular text-right whitespace-nowrap shrink-0">
                          <span className="font-bold text-slate-900">
                            {item.totalPatients.toLocaleString()}
                          </span>{' '}
                          <span className="text-slate-500">ราย ({item.pct.toFixed(1)}%)</span>
                        </div>
                      </div>

                      <div className="h-7 w-full bg-slate-100 rounded overflow-hidden flex items-center">
                        <div
                          className="h-full flex overflow-hidden rounded transition-all duration-300"
                          style={{ width: `${Math.max(barScalePct, item.totalPatients > 0 ? 4 : 0)}%` }}
                        >
                          {([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => {
                            const cnt = item.triageCounts[lvl];
                            if (cnt <= 0) return null;
                            const segPct =
                              item.totalPatients > 0 ? (cnt / item.totalPatients) * 100 : 0;
                            return (
                              <div
                                key={lvl}
                                title={`${item.label} · ${WORKLOAD_TRIAGE_STYLE[lvl].label}: ${cnt.toLocaleString()} ราย (${segPct.toFixed(1)}%)`}
                                className={`${WORKLOAD_TRIAGE_STYLE[lvl].bar} ${WORKLOAD_TRIAGE_STYLE[lvl].text} h-full border-r border-white/40 last:border-r-0 flex items-center justify-center text-[10px] font-mono-tabular font-bold overflow-hidden`}
                                style={{ width: `${segPct}%` }}
                              >
                                {segPct >= 14 ? cnt : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-600 font-mono-tabular">
                        <span>
                          T1: {item.triageCounts[1]} · T2: {item.triageCounts[2]} · T3:{' '}
                          {item.triageCounts[3]} · T4: {item.triageCounts[4]} · T5:{' '}
                          {item.triageCounts[5]}
                        </span>
                        <span className="text-red-700 font-medium">
                          วิกฤต T1–T2: {item.highAcuityCount} ราย ({item.highAcuityPct}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-slate-600">
                {([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => (
                  <span key={lvl} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className={`w-2.5 h-2.5 rounded-xs ${WORKLOAD_TRIAGE_STYLE[lvl].bar}`} />
                    <span>{WORKLOAD_TRIAGE_STYLE[lvl].label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Chart 2: Patients-per-Nurse Ratio vs Benchmark Bar Chart */}
            <div className={`${compact ? '' : 'lg:col-span-5'} border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between`}>
              <div>
                <h4 className="text-xs font-bold text-[#0F294A]">
                  อัตราส่วนผู้ป่วยต่อพยาบาล 1 คน/เวร เทียบเกณฑ์
                </h4>
                <p className="text-[11px] text-slate-500 mb-3">
                  เส้นประคือเกณฑ์ภาระงานเป้าหมาย (เช้า/บ่าย ≤ 12, ดึก ≤ 10 ราย/คน/เวร)
                </p>

                <div className="space-y-4">
                  {shiftItems.map((item) => {
                    const ratioWidth = Math.min(
                      100,
                      (item.patientsPerNursePerShift / maxRatioValue) * 100,
                    );
                    const targetLeft = Math.min(
                      98,
                      (item.targetMaxRatio / maxRatioValue) * 100,
                    );
                    const barColor =
                      item.staffingStatus === 'ควรเสริมกำลัง'
                        ? 'bg-red-600'
                        : item.staffingStatus === 'ภาระงานสูง'
                          ? 'bg-amber-500'
                          : 'bg-[#0F294A]';

                    return (
                      <div
                        key={item.shiftKey}
                        onMouseEnter={() => setFocusedShift(item.shiftKey)}
                        onMouseLeave={() => setFocusedShift(null)}
                        className={`rounded-md p-1.5 -mx-1.5 transition-colors ${
                          focusedShift === item.shiftKey ? 'bg-blue-50/70' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-semibold text-slate-800 whitespace-nowrap">
                            {item.label}{' '}
                            <span className="text-[11px] text-slate-500 font-normal font-mono-tabular">
                              ({item.avgNursesOnDuty} RN/เวร)
                            </span>
                          </span>
                          <span className="font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                            {item.patientsPerNursePerShift} ราย/คน
                          </span>
                        </div>
                        <div className="relative h-6 w-full bg-slate-100 rounded overflow-hidden">
                          <div
                            className={`h-full rounded transition-all duration-300 ${barColor}`}
                            style={{ width: `${Math.max(ratioWidth, item.patientsPerNursePerShift > 0 ? 3 : 0)}%` }}
                          />
                          <div
                            title={`เกณฑ์เป้าหมาย ≤ ${item.targetMaxRatio} ราย/คน/เวร`}
                            className="absolute top-0 bottom-0 border-l-2 border-dashed border-slate-700"
                            style={{ left: `${targetLeft}%` }}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-mono-tabular">
                            เป้า ≤ {item.targetMaxRatio} · แนะนำ {item.recommendedNurses} RN/เวร
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${STAFFING_STATUS_CLASS[item.staffingStatus]}`}
                          >
                            {item.staffingStatus}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
                ปรับจำนวนพยาบาลในหน้า &ldquo;ตารางเวรแพทย์/พยาบาล&rdquo; เพื่อจำลองและวางแผนอัตรากำลังได้ทันที
              </div>
            </div>
          </div>

          {/* 24-Hour Workload Distribution Comparison: Morning vs Afternoon vs Night */}
          {monthVisits && monthVisits.length > 0 && (
            <ShiftWorkloadComparison
              monthVisits={monthVisits}
              daysInMonth={summary.daysInMonth}
              selectedDay={selectedDay}
              shiftItems={shiftItems}
            />
          )}

          {/* Crisp Staffing Summary Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">ผลัดเวร</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">ผู้ป่วยรวม</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">สัดส่วน</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">เฉลี่ย/วัน</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">T1–T2</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">พยาบาล/เวร</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">ผู้ป่วย/RN/เวร</th>
                  <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">กำลังคนแนะนำ</th>
                  <th className="py-2 px-3 text-center font-semibold whitespace-nowrap">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shiftItems.map((item) => (
                  <tr
                    key={item.shiftKey}
                    onMouseEnter={() => setFocusedShift(item.shiftKey)}
                    onMouseLeave={() => setFocusedShift(null)}
                    className={`transition-colors ${
                      focusedShift === item.shiftKey ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {item.label}{' '}
                      <span className="text-[11px] text-slate-500 font-mono-tabular">
                        ({item.timeRange})
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                      {item.totalPatients.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                      {item.pct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                      {item.avgPatientsPerDay}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-red-700 font-medium">
                      {item.highAcuityCount.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-800">
                      {item.avgNursesOnDuty}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular font-bold text-[#0F294A]">
                      {item.patientsPerNursePerShift}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-tabular text-slate-700">
                      {item.recommendedNurses} RN
                    </td>
                    <td className="py-2 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${STAFFING_STATUS_CLASS[item.staffingStatus]}`}
                      >
                        {item.staffingStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Individual RN Horizontal Stacked Bar View */
        <div className="space-y-4">
          <div className="border border-slate-200 rounded-lg p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-xs font-bold text-[#0F294A]">
                  สัดส่วนจำนวนผู้ป่วยที่พยาบาลแต่ละท่านคัดกรองและดูแล (เฉลี่ยหารตามทีมเวร)
                </h4>
                <p className="text-[11px] text-slate-500">
                  {activeIndividual
                    ? `${activeIndividual.name}: ${activeIndividual.shiftCount} เวร · ดูแลประมาณ ${activeIndividual.estimatedPatientsTotal.toLocaleString()} ราย (${activeIndividual.patientSharePct.toFixed(1)}%) · เฉลี่ย ${activeIndividual.avgPatientsPerShift} ราย/เวร`
                    : 'ชี้หรือแตะแท่งกราฟเพื่อดูรายละเอียดภาระงานรายบุคคล'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                {individualStack === 'shift'
                  ? (['morning', 'afternoon', 'night'] as ShiftKey[]).map((sk) => (
                      <span key={sk} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span className={`w-2.5 h-2.5 rounded-xs ${WORKLOAD_SHIFT_STYLE[sk].bar}`} />
                        <span>{WORKLOAD_SHIFT_STYLE[sk].label}</span>
                      </span>
                    ))
                  : ([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => (
                      <span key={lvl} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span className={`w-2.5 h-2.5 rounded-xs ${WORKLOAD_TRIAGE_STYLE[lvl].bar}`} />
                        <span>{WORKLOAD_TRIAGE_STYLE[lvl].label}</span>
                      </span>
                    ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {individualItems.map((nurse) => {
                const isActive = focusedNurse === nurse.name;
                const widthPct =
                  (nurse.estimatedPatientsTotal / maxIndividualPatients) * 100;
                const shiftSum = Math.max(
                  1,
                  nurse.morningPatients + nurse.afternoonPatients + nurse.nightPatients,
                );
                const triageSum = Math.max(
                  1,
                  ([1, 2, 3, 4, 5] as TriageLevel[]).reduce(
                    (s, l) => s + nurse.triageCounts[l],
                    0,
                  ),
                );

                return (
                  <div
                    key={nurse.name}
                    onMouseEnter={() => setFocusedNurse(nurse.name)}
                    onMouseLeave={() => setFocusedNurse(null)}
                    onClick={() =>
                      setFocusedNurse((prev) =>
                        prev === nurse.name ? null : nurse.name,
                      )
                    }
                    className={`rounded-md p-1.5 -mx-1.5 transition-colors cursor-pointer ${
                      isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
                      <div className="sm:col-span-4 min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {nurse.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          {nurse.shiftCount} เวร (ช{nurse.morningShifts}/บ{nurse.afternoonShifts}/ด{nurse.nightShifts})
                        </div>
                      </div>
                      <div className="sm:col-span-6">
                        <div className="h-5 w-full bg-slate-100 rounded overflow-hidden">
                          <div
                            className="h-full flex overflow-hidden rounded transition-all duration-300"
                            style={{
                              width: `${Math.max(widthPct, nurse.estimatedPatientsTotal > 0 ? 3 : 0)}%`,
                            }}
                          >
                            {individualStack === 'shift'
                              ? (
                                  [
                                    ['morning', nurse.morningPatients],
                                    ['afternoon', nurse.afternoonPatients],
                                    ['night', nurse.nightPatients],
                                  ] as [ShiftKey, number][]
                                ).map(([sk, val]) => {
                                  if (val <= 0) return null;
                                  const p = (val / shiftSum) * 100;
                                  return (
                                    <div
                                      key={sk}
                                      title={`${nurse.name} · ${WORKLOAD_SHIFT_STYLE[sk].label}: ประมาณ ${val} ราย`}
                                      className={`${WORKLOAD_SHIFT_STYLE[sk].bar} h-full border-r border-white/40 last:border-r-0`}
                                      style={{ width: `${p}%` }}
                                    />
                                  );
                                })
                              : ([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => {
                                  const val = nurse.triageCounts[lvl];
                                  if (val <= 0) return null;
                                  const p = (val / triageSum) * 100;
                                  return (
                                    <div
                                      key={lvl}
                                      title={`${nurse.name} · ${WORKLOAD_TRIAGE_STYLE[lvl].label}: ประมาณ ${val} ราย`}
                                      className={`${WORKLOAD_TRIAGE_STYLE[lvl].bar} h-full border-r border-white/40 last:border-r-0`}
                                      style={{ width: `${p}%` }}
                                    />
                                  );
                                })}
                          </div>
                        </div>
                      </div>
                      <div className="sm:col-span-2 text-right font-mono-tabular whitespace-nowrap">
                        <span className="text-xs font-bold text-slate-900">
                          {nurse.estimatedPatientsTotal.toLocaleString()} ราย
                        </span>
                        <div className="text-[10px] text-slate-500">
                          {nurse.patientSharePct.toFixed(1)}% · {nurse.avgPatientsPerShift}/เวร
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-[11px] text-slate-500">
            หมายเหตุ: สัดส่วนรายบุคคลประมาณการจากการเฉลี่ยจำนวนผู้ป่วยที่มาถึงในแต่ละผลัดเวรให้แก่พยาบาล RN ที่ปฏิบัติหน้าที่ในผลัดนั้นตามตารางเวรจริง
          </div>
        </div>
      )}
    </div>
  );
}



