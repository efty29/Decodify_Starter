/**
 * Decodify sound: every effect is synthesised with the Web Audio API, so the
 * game ships zero audio files and has no licensing questions.
 *
 * - Lazily creates the AudioContext on the first sound (after a key press),
 *   which keeps browsers' autoplay rules happy.
 * - `M` toggles mute; the choice is persisted in localStorage.
 * - Every call is wrapped so a missing/blocked AudioContext can never crash
 *   the game (headless browsers, privacy modes, old devices).
 */

export type SfxName =
  | 'jump'
  | 'coin'
  | 'shard'
  | 'key'
  | 'gate'
  | 'stomp'
  | 'hurt'
  | 'die'
  | 'spring'
  | 'dash'
  | 'orb'
  | 'checkpoint'
  | 'flip'
  | 'win'
  | 'select'
  | 'oracle';

const MUTE_KEY = 'decodify.mute.v1';

interface Tone {
  /** Oscillator wave. */
  wave: OscillatorType;
  /** Start and end frequency in Hz (exponential glide). */
  from: number;
  to: number;
  /** Seconds. */
  dur: number;
  /** Peak gain 0..1. */
  vol: number;
  /** Delay before this tone starts, seconds. */
  at?: number;
}

const BANK: Record<SfxName, Tone[]> = {
  jump: [{ wave: 'square', from: 320, to: 620, dur: 0.12, vol: 0.09 }],
  coin: [
    { wave: 'square', from: 990, to: 990, dur: 0.06, vol: 0.07 },
    { wave: 'square', from: 1320, to: 1320, dur: 0.1, vol: 0.07, at: 0.06 },
  ],
  shard: [
    { wave: 'triangle', from: 660, to: 660, dur: 0.08, vol: 0.12 },
    { wave: 'triangle', from: 880, to: 880, dur: 0.08, vol: 0.12, at: 0.08 },
    { wave: 'triangle', from: 1320, to: 1760, dur: 0.18, vol: 0.12, at: 0.16 },
  ],
  key: [
    { wave: 'sine', from: 523, to: 523, dur: 0.1, vol: 0.14 },
    { wave: 'sine', from: 784, to: 1046, dur: 0.2, vol: 0.14, at: 0.1 },
  ],
  gate: [
    { wave: 'sawtooth', from: 220, to: 70, dur: 0.35, vol: 0.08 },
    { wave: 'square', from: 880, to: 1760, dur: 0.15, vol: 0.05, at: 0.05 },
  ],
  stomp: [{ wave: 'square', from: 260, to: 70, dur: 0.12, vol: 0.12 }],
  hurt: [{ wave: 'sawtooth', from: 300, to: 110, dur: 0.22, vol: 0.1 }],
  die: [
    { wave: 'square', from: 440, to: 220, dur: 0.15, vol: 0.1 },
    { wave: 'square', from: 220, to: 55, dur: 0.4, vol: 0.1, at: 0.15 },
  ],
  spring: [{ wave: 'triangle', from: 180, to: 900, dur: 0.22, vol: 0.14 }],
  dash: [
    { wave: 'sawtooth', from: 900, to: 200, dur: 0.16, vol: 0.06 },
    { wave: 'square', from: 120, to: 60, dur: 0.12, vol: 0.05 },
  ],
  orb: [{ wave: 'sine', from: 600, to: 1500, dur: 0.15, vol: 0.12 }],
  checkpoint: [
    { wave: 'triangle', from: 392, to: 392, dur: 0.1, vol: 0.12 },
    { wave: 'triangle', from: 523, to: 523, dur: 0.1, vol: 0.12, at: 0.1 },
    { wave: 'triangle', from: 784, to: 784, dur: 0.2, vol: 0.12, at: 0.2 },
  ],
  flip: [{ wave: 'square', from: 140, to: 140, dur: 0.04, vol: 0.035 }],
  win: [
    { wave: 'square', from: 523, to: 523, dur: 0.12, vol: 0.08 },
    { wave: 'square', from: 659, to: 659, dur: 0.12, vol: 0.08, at: 0.12 },
    { wave: 'square', from: 784, to: 784, dur: 0.12, vol: 0.08, at: 0.24 },
    { wave: 'square', from: 1046, to: 1046, dur: 0.35, vol: 0.08, at: 0.36 },
  ],
  select: [{ wave: 'square', from: 700, to: 900, dur: 0.05, vol: 0.05 }],
  oracle: [
    { wave: 'sine', from: 1200, to: 900, dur: 0.06, vol: 0.05 },
    { wave: 'sine', from: 1400, to: 1100, dur: 0.06, vol: 0.05, at: 0.07 },
  ],
};

class SfxPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private broken = false;
  muted = false;

  constructor() {
    try {
      this.muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  private ensure(): AudioContext | null {
    if (this.broken) return null;
    if (this.ctx) return this.ctx;
    try {
      const Ctor =
        typeof window !== 'undefined'
          ? (window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
          : undefined;
      if (!Ctor) {
        this.broken = true;
        return null;
      }
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    } catch {
      this.broken = true;
      return null;
    }
  }

  play(name: SfxName): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      for (const tone of BANK[name]) {
        const start = now + (tone.at ?? 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tone.wave;
        osc.frequency.setValueAtTime(tone.from, start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, tone.to), start + tone.dur);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(tone.vol, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.dur);
        osc.connect(gain).connect(this.master);
        osc.start(start);
        osc.stop(start + tone.dur + 0.02);
      }
    } catch {
      // Audio is a nicety; never let it break gameplay.
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage failures
    }
    return this.muted;
  }
}

export const sfx = new SfxPlayer();
