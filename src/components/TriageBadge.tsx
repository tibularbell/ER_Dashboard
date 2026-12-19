import React from 'react';
import {
  AlertTriangle,
  Clock,
  HeartPulse,
  Minus,
  Plus,
} from 'lucide-react';
import { TriageLevel } from '../types/er';

export interface TriageVisualSpec {
  level: TriageLevel;
  code: string;
  name: string;
  shortLabel: string;
  textClass: string;
  badgeClass: string;
  chipClass: string;
  swatchClass: string;
  borderAccentClass: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

/**
 * High-contrast, low-light ER-optimized Triage visual specification.
 * All foreground/background pairs exceed WCAG AA (5.1:1 to 12.1:1)
 * and pair color with distinct geometric icons + Thai short labels
 * for rapid peripheral recognition and color-vision accessibility.
 */
export const HIGH_CONTRAST_TRIAGE: Record<TriageLevel, TriageVisualSpec> = {
  1: {
    level: 1,
    code: 'T1',
    name: 'T1 วิกฤต',
    shortLabel: 'วิกฤต',
    textClass: 'text-red-800',
    badgeClass:
      'bg-[#B91C1C] text-white border-2 border-red-950 ring-2 ring-red-400/90 shadow-md shadow-red-900/35',
    chipClass:
      'bg-[#B91C1C] text-white border border-red-950 ring-1 ring-red-300 shadow-sm',
    swatchClass: 'bg-[#B91C1C] border border-red-950',
    borderAccentClass: 'ring-1 ring-red-300/70',
    Icon: HeartPulse,
  },
  2: {
    level: 2,
    code: 'T2',
    name: 'T2 ฉุกเฉิน',
    shortLabel: 'ฉุกเฉิน',
    textClass: 'text-orange-800',
    // Vivid bright orange + jet-black text (7.8:1 AAA) separates unmistakably from Red T1 & Yellow T3 on mobile
    badgeClass:
      'bg-[#F97316] text-slate-950 border-2 border-orange-900 ring-2 ring-orange-300/90 shadow-sm shadow-orange-900/25',
    chipClass:
      'bg-[#F97316] text-slate-950 border border-orange-900 ring-1 ring-orange-200 shadow-sm',
    swatchClass: 'bg-[#F97316] border border-orange-900',
    borderAccentClass: 'ring-1 ring-orange-300/60',
    Icon: AlertTriangle,
  },
  3: {
    level: 3,
    code: 'T3',
    name: 'T3 เร่งด่วน',
    shortLabel: 'เร่งด่วน',
    textClass: 'text-yellow-900',
    // Pure high-lum yellow + jet-black text (16.2:1 AAA) prevents confusion with Orange T2
    badgeClass:
      'bg-[#FDE047] text-slate-950 border-2 border-yellow-700 ring-1 ring-yellow-500/80 shadow-sm',
    chipClass:
      'bg-[#FDE047] text-slate-950 border border-yellow-700 shadow-2xs',
    swatchClass: 'bg-[#FDE047] border border-yellow-700',
    borderAccentClass: '',
    Icon: Clock,
  },
  4: {
    level: 4,
    code: 'T4',
    name: 'T4 กึ่งเร่งด่วน',
    shortLabel: 'กึ่งฯ',
    textClass: 'text-green-800',
    badgeClass:
      'bg-[#15803D] text-white border-2 border-green-950 ring-1 ring-green-400/75 shadow-2xs',
    chipClass:
      'bg-[#15803D] text-white border border-green-950 shadow-2xs',
    swatchClass: 'bg-[#15803D] border border-green-950',
    borderAccentClass: '',
    Icon: Plus,
  },
  5: {
    level: 5,
    code: 'T5',
    name: 'T5 ไม่เร่งด่วน',
    shortLabel: 'ทั่วไป',
    textClass: 'text-blue-800',
    // Crisp royal blue (6.7:1 AA+) stays unmistakable on mobile and avoids looking disabled/muted like gray
    badgeClass:
      'bg-[#1D4ED8] text-white border-2 border-blue-950 ring-1 ring-blue-300/80 shadow-2xs',
    chipClass:
      'bg-[#1D4ED8] text-white border border-blue-950 shadow-2xs',
    swatchClass: 'bg-[#1D4ED8] border border-blue-950',
    borderAccentClass: '',
    Icon: Minus,
  },
};

interface TriageBadgeProps {
  level: TriageLevel;
  /** 'stack' for prominent table/card rows, 'inline' for modals/headers, 'compact' for tight chips */
  variant?: 'stack' | 'inline' | 'compact';
  /** Optional emergency heartbeat pulse for live Triage 1 displays */
  flash?: 'none' | 'urgent' | 'calm';
  className?: string;
}

export function TriageBadge({
  level,
  variant = 'stack',
  flash = 'none',
  className = '',
}: TriageBadgeProps) {
  const spec = HIGH_CONTRAST_TRIAGE[level];
  const Icon = spec.Icon;
  const flashClass =
    level === 1
      ? flash === 'urgent'
        ? 't1-badge-pulse-urgent'
        : flash === 'calm'
          ? 't1-badge-pulse-calm'
          : ''
      : '';

  if (variant === 'compact') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 sm:gap-1 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md text-xs sm:text-[11px] font-extrabold font-mono-tabular whitespace-nowrap shrink-0 ${spec.chipClass} ${flashClass} ${className}`}
      >
        <Icon className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" strokeWidth={2.8} />
        <span>{spec.code}</span>
      </span>
    );
  }

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex items-center gap-2 sm:gap-1.5 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-sm sm:text-xs font-extrabold whitespace-nowrap shrink-0 ${spec.badgeClass} ${flashClass} ${className}`}
      >
        <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" strokeWidth={2.8} />
        <span className="font-mono-tabular">{spec.code}</span>
        <span className="font-bold">{spec.shortLabel}</span>
      </span>
    );
  }

  return (
    <div
      aria-label={spec.name}
      title={spec.name}
      className={`min-w-[80px] sm:min-w-[74px] min-h-[60px] sm:min-h-[54px] px-2.5 py-2 sm:px-2 sm:py-1.5 rounded-xl sm:rounded-lg flex flex-col items-center justify-center leading-tight shrink-0 ${spec.badgeClass} ${flashClass} ${className}`}
    >
      <div className="flex items-center gap-1">
        <Icon className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" strokeWidth={2.85} />
        <span className="text-base sm:text-sm font-black font-mono-tabular leading-none tracking-tight">
          {spec.code}
        </span>
      </div>
      <span className="text-[11px] sm:text-[10px] font-bold tracking-tight mt-1 sm:mt-0.5 whitespace-nowrap">
        {spec.shortLabel}
      </span>
    </div>
  );
}

export function TriageLegendBar({
  className = '',
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3.5 sm:gap-x-3 gap-y-2 sm:gap-y-1.5 text-xs sm:text-[11px] ${
        inverted ? 'text-slate-200' : 'text-slate-700'
      } ${className}`}
    >
      <span
        className={`font-bold whitespace-nowrap ${
          inverted ? 'text-white' : 'text-slate-800'
        }`}
      >
        สัญลักษณ์ระดับ Triage:
      </span>
      {([1, 2, 3, 4, 5] as TriageLevel[]).map((lvl) => {
        const spec = HIGH_CONTRAST_TRIAGE[lvl];
        const Icon = spec.Icon;
        return (
          <span key={lvl} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={`inline-flex items-center justify-center w-6 h-6 sm:w-5 sm:h-5 rounded-md sm:rounded ${spec.chipClass}`}
              aria-hidden="true"
            >
              <Icon className="w-3.5 h-3.5 sm:w-3 sm:h-3" strokeWidth={2.8} />
            </span>
            <span
              className={`font-extrabold font-mono-tabular ${
                inverted ? 'text-white' : 'text-slate-900'
              }`}
            >
              {spec.code}
            </span>
            <span className={inverted ? 'text-slate-200 font-medium' : 'text-slate-700 font-medium'}>
              {spec.shortLabel}
            </span>
          </span>
        );
      })}
    </div>
  );
}
