import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ErActivePatient,
  ErTargetConfig,
  ErVisitRecord,
  ErZone,
  ReplayPatientSnapshot,
  TriageLevel,
} from '../types/er';
import { getReplaySnapshotAtMinute } from '../utils/erAnalytics';

interface ErFloorReplayProps {
  monthVisits: ErVisitRecord[];
  activePatients: ErActivePatient[];
  daysInMonth: number;
  selectedDay: number | null;
  thaiMonthShort: string;
  targets: ErTargetConfig;
}

const ZONES: { id: ErZone; title: string; capacity: number; tone: string }[] = [
  { id: 'Triage', title: 'จุดคัดกรอง (Triage)', capacity: 2, tone: 'bg-slate-50 border-slate-200' },
  { id: 'Resuscitation', title: 'ห้องกู้ชีพ (Resuscitation)', capacity: 2, tone: 'bg-red-50/50 border-red-200' },
  { id: 'Acute Care', title: 'เตียงฉุกเฉิน (Acute Care)', capacity: 4, tone: 'bg-orange-50/40 border-orange-200' },
  { id: 'Observation', title: 'เตียงสังเกตอาการ (Obs)', capacity: 4, tone: 'bg-amber-50/40 border-amber-200' },
  { id: 'Fast Track', title: 'ตรวจด่วน (Fast Track)', capacity: 4, tone: 'bg-emerald-50/40 border-emerald-200' },
  { id: 'Waiting', title: 'จุดรอตรวจ/รอญาติ (Waiting)', capacity: 10, tone: 'bg-slate-50 border-slate-200' },
];

const TRIAGE_CHIP: Record<TriageLevel, string> = {
  1: 'bg-red-600 text-white',
  2: 'bg-orange-500 text-white',
  3: 'bg-amber-400 text-slate-900',
  4: 'bg-emerald-600 text-white',
  5: 'bg-slate-300 text-slate-800',
};

function formatMinuteOfDay(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} น.`;
}

export function ErFloorReplay({
  monthVisits,
  activePatients,
  daysInMonth,
  selectedDay,
  thaiMonthShort,
  targets,
}: ErFloorReplayProps) {
  const [mode, setMode] = useState<'replay' | 'realtime'>('replay');
  const [replayDay, setReplayDay] = useState<number>(selectedDay ?? 7);
  const [minuteOfDay, setMinuteOfDay] = useState<number>(615); // 10:15 default peak
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 5 | 15 | 30>(5);

  useEffect(() => {
    if (selectedDay !== null) {
      setReplayDay(selectedDay);
    }
  }, [selectedDay]);

  useEffect(() => {
    if (!isPlaying || mode !== 'replay') return;
    const intervalMs = speed === 1 ? 650 : speed === 5 ? 260 : speed === 15 ? 140 : 80;
    const step = speed === 30 ? 3 : 1;
    const timer = setInterval(() => {
      setMinuteOfDay((prev) => {
        const next = prev + step;
        if (next >= 1439) {
          setIsPlaying(false);
          return 1439;
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, speed, mode]);

  const dayVisits = useMemo(
    () => monthVisits.filter((v) => v.day === replayDay),
    [monthVisits, replayDay],
  );

  const snapshots: ReplayPatientSnapshot[] = useMemo(() => {
    if (mode === 'realtime') {
      const now = Date.now();
      return activePatients
        .filter((p) => !p.isArchived)
        .map((p) => {
          const elapsedMin = Math.max(
            0,
            Math.round((now - new Date(p.arrivalIso).getTime()) / 60_000),
          );
          return {
            id: p.queueCode,
            triageLevel: p.triageLevel,
            zone: p.zone,
            clinic: p.clinic,
            diagnosis: p.chiefComplaint,
            elapsedMin,
            waitingDoctor: p.stage === 'รอคัดกรอง' || p.stage === 'รอพบแพทย์',
            progressPct: Math.min(100, Math.round((elapsedMin / 240) * 100)),
          };
        });
    }
    return getReplaySnapshotAtMinute(dayVisits, minuteOfDay);
  }, [mode, activePatients, dayVisits, minuteOfDay]);

  const byZone = useMemo(() => {
    const map = new Map<ErZone, ReplayPatientSnapshot[]>();
    for (const z of ZONES) map.set(z.id, []);
    for (const snap of snapshots) {
      const arr = map.get(snap.zone) ?? map.get('Waiting')!;
      arr.push(snap);
    }
    return map;
  }, [snapshots]);

  const occupancyRatio = Math.round(
    (snapshots.length / Math.max(1, targets.erBedCapacity)) * 100,
  );

  return (
    <div className="space-y-4">
      {/* Mode Switch + Replay Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setMode('replay');
            }}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'replay'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เล่นย้อนหลังทีละนาที
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setMode('realtime');
            }}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'realtime'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ภาพจำลองเรียลไทม์ตอนนี้
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-slate-600">
            ผู้ป่วยใน ER:{' '}
            <strong className="font-mono-tabular text-slate-900 text-sm">
              {snapshots.length} ราย
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">|</span>
          <span
            className={`font-semibold font-mono-tabular ${
              occupancyRatio >= 115
                ? 'text-red-700'
                : occupancyRatio >= 85
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            ความหนาแน่น {occupancyRatio}% (ความจุ {targets.erBedCapacity} เตียง)
          </span>
        </div>
      </div>

      {mode === 'replay' && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="replay-day-select">
                วันที่จำลอง ({thaiMonthShort}):
              </label>
              <select
                id="replay-day-select"
                value={replayDay}
                onChange={(e) => {
                  setIsPlaying(false);
                  setReplayDay(Number(e.target.value));
                }}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              >
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    วันที่ {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xl font-bold font-mono-tabular text-[#0F294A]">
              {formatMinuteOfDay(minuteOfDay)}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMinuteOfDay((m) => Math.max(0, m - 1))}
                aria-label="ย้อนหลัง 1 นาที"
                className="min-h-[40px] min-w-[40px] px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#0F294A] text-white text-xs font-medium hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'หยุด' : 'เล่น'}
              </button>
              <button
                type="button"
                onClick={() => setMinuteOfDay((m) => Math.min(1439, m + 1))}
                aria-label="เดินหน้า 1 นาที"
                className="min-h-[40px] min-w-[40px] px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setMinuteOfDay(480);
                }}
                aria-label="รีเซ็ต 08:00"
                className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                08:00
              </button>

              <div className="flex items-center gap-1 ml-1 bg-white border border-slate-200 rounded-lg p-0.5">
                {([1, 5, 15, 30] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`px-2 py-1 text-[11px] font-mono-tabular rounded cursor-pointer ${
                      speed === s
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={1439}
              step={1}
              value={minuteOfDay}
              onChange={(e) => {
                setIsPlaying(false);
                setMinuteOfDay(Number(e.target.value));
              }}
              aria-label="เลื่อนเวลาทีละนาที"
              className="w-full accent-[#0F294A] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:59</span>
            </div>
          </div>
        </div>
      )}

      {/* ER Floor Zone Map */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ZONES.map((z) => {
          const list = byZone.get(z.id) ?? [];
          const isOver = list.length > z.capacity;
          return (
            <div
              key={z.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between min-h-[155px] ${z.tone}`}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                <span className="text-xs font-bold text-slate-800">{z.title}</span>
                <span
                  className={`text-[11px] font-mono-tabular font-semibold ${
                    isOver ? 'text-red-700' : 'text-slate-600'
                  }`}
                >
                  {list.length} / {z.capacity} จุด
                </span>
              </div>

              <div className="pt-2.5 flex-1">
                {list.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 py-6">
                    ว่าง
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {list.map((p) => (
                      <div
                        key={p.id}
                        title={`${p.clinic} · ${p.diagnosis} · อยู่ใน ER ${p.elapsedMin} นาที${p.waitingDoctor ? ' (รอพบแพทย์)' : ''}`}
                        className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-semibold flex items-center gap-1.5 shadow-2xs ${
                          TRIAGE_CHIP[p.triageLevel]
                        } ${p.elapsedMin >= 240 ? 'ring-2 ring-red-700' : ''}`}
                      >
                        <span>T{p.triageLevel}</span>
                        <span>{p.elapsedMin}น.</span>
                        {p.waitingDoctor && (
                          <span className="text-[9px] opacity-85">รอแพทย์</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1">
        <span className="font-semibold text-slate-700">ระดับ Triage:</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-600" /> T1 วิกฤต</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-orange-500" /> T2 ฉุกเฉิน</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> T3 เร่งด่วน</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" /> T4 กึ่งเร่งด่วน</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> T5 ไม่เร่งด่วน</span>
        <span className="text-red-700 font-medium">· กรอบแดง = อยู่ใน ER ≥ 4 ชม.</span>
      </div>
    </div>
  );
}
