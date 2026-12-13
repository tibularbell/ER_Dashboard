export type AudioAlertKind = 'triage1' | 'wait_exceeded';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

export function getAudioContextState(): 'running' | 'suspended' | 'unsupported' {
  const ctx = getAudioContext();
  if (!ctx) return 'unsupported';
  return ctx.state === 'running' ? 'running' : 'suspended';
}

export async function unlockAudioContext(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number,
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export async function playErAlertTone(kind: AudioAlertKind): Promise<boolean> {
  const unlocked = await unlockAudioContext();
  const ctx = getAudioContext();
  if (!unlocked || !ctx) return false;

  if (kind === 'triage1') {
    // Urgent 4-pulse clinical emergency tone (B5 -> E6 x2)
    scheduleTone(ctx, 987.77, 0.0, 0.14, 'triangle', 0.28);
    scheduleTone(ctx, 1318.51, 0.16, 0.18, 'triangle', 0.32);
    scheduleTone(ctx, 987.77, 0.42, 0.14, 'triangle', 0.28);
    scheduleTone(ctx, 1318.51, 0.58, 0.24, 'triangle', 0.34);
  } else {
    // Distinct 2-note clinical warning chime (D5 -> G5)
    scheduleTone(ctx, 587.33, 0.0, 0.18, 'sine', 0.24);
    scheduleTone(ctx, 783.99, 0.2, 0.28, 'sine', 0.26);
  }
  return true;
}
