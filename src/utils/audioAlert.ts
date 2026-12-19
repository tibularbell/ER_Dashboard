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

function getMasterOutput(ctx: AudioContext): AudioNode {
  if (typeof ctx.createDynamicsCompressor === 'function') {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-12, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(6, ctx.currentTime);
    comp.attack.setValueAtTime(0.005, ctx.currentTime);
    comp.release.setValueAtTime(0.12, ctx.currentTime);
    comp.connect(ctx.destination);
    return comp;
  }
  return ctx.destination;
}

function scheduleTone(
  ctx: AudioContext,
  output: AudioNode,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number,
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.014);
  gain.gain.setValueAtTime(peakGain * 0.92, now + Math.max(0.02, durationSec * 0.72));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(output);

  osc.start(now);
  osc.stop(now + durationSec + 0.03);
}

/**
 * High-priority clinical Triage 1 (Resuscitation) dual-harmonic pulse:
 * Filtered sawtooth body + crisp triangle upper harmonic cuts cleanly
 * through noisy ER environments without harsh digital clipping.
 */
function scheduleEmergencyPulse(
  ctx: AudioContext,
  output: AudioNode,
  baseFreq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
) {
  const now = ctx.currentTime + startOffsetSec;
  const oscBody = ctx.createOscillator();
  const oscHarm = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  oscBody.type = 'sawtooth';
  oscBody.frequency.setValueAtTime(baseFreq, now);

  oscHarm.type = 'triangle';
  oscHarm.frequency.setValueAtTime(baseFreq * 1.5, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2900, now);
  filter.Q.setValueAtTime(2.2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.setValueAtTime(peakGain * 0.9, now + Math.max(0.02, durationSec * 0.75));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  oscBody.connect(filter);
  oscHarm.connect(filter);
  filter.connect(gain);
  gain.connect(output);

  oscBody.start(now);
  oscHarm.start(now);
  oscBody.stop(now + durationSec + 0.03);
  oscHarm.stop(now + durationSec + 0.03);
}

export function triggerEmergencyVibration(): void {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  ) {
    try {
      navigator.vibrate([260, 100, 260, 100, 420]);
    } catch {
      // Ignore permission or platform vibration failures
    }
  }
}

export async function playErAlertTone(kind: AudioAlertKind): Promise<boolean> {
  const unlocked = await unlockAudioContext();
  const ctx = getAudioContext();
  if (!unlocked || !ctx) return false;

  const output = getMasterOutput(ctx);

  if (kind === 'triage1') {
    // Distinct IEC 60601-1-8 inspired Code-Red emergency burst:
    // 3 rapid urgent rising pulses + brief pause + 2 penetrating high pulses, repeated twice
    const playBurst = (offset: number) => {
      scheduleEmergencyPulse(ctx, output, 880.0, offset + 0.0, 0.13, 0.36); // A5
      scheduleEmergencyPulse(ctx, output, 1174.66, offset + 0.16, 0.13, 0.4); // D6
      scheduleEmergencyPulse(ctx, output, 1479.98, offset + 0.32, 0.18, 0.44); // F#6

      scheduleEmergencyPulse(ctx, output, 1174.66, offset + 0.62, 0.13, 0.4); // D6
      scheduleEmergencyPulse(ctx, output, 1567.98, offset + 0.78, 0.24, 0.46); // G6
    };

    playBurst(0.0);
    playBurst(1.22);
  } else {
    // Distinct gentle 2-note clinical warning chime (D5 -> G5) for wait-exceeded
    scheduleTone(ctx, output, 587.33, 0.0, 0.18, 'sine', 0.24);
    scheduleTone(ctx, output, 783.99, 0.2, 0.28, 'sine', 0.26);
  }
  return true;
}

