export type PadToneFilter = { type: BiquadFilterType; frequency: number; end?: number; q?: number };
type Tone = {
  type: OscillatorType;
  start: number;
  end?: number;
  level: number;
  filter?: PadToneFilter;
};

export type PadInstrument = {
  name: string;
  family: 'Drums and percussion' | 'Synthesizers';
  interval: number;
  decay: number;
  attack?: number;
  tones?: readonly Tone[];
  noise?: PadToneFilter & { level: number };
};

export const PAD_INSTRUMENTS = {
  kick: {
    name: 'Kick', family: 'Drums and percussion', interval: 0.25, decay: 0.20,
    tones: [{ type: 'sine', start: 158, end: 47, level: 0.65 }],
  },
  snare: {
    name: 'Snare', family: 'Drums and percussion', interval: 0.25, decay: 0.15,
    tones: [{ type: 'triangle', start: 190, end: 134, level: 0.2 }],
    noise: { type: 'bandpass', frequency: 1850, level: 0.62 },
  },
  hiHat: {
    name: 'Hi-hat', family: 'Drums and percussion', interval: 0.125, decay: 0.06,
    noise: { type: 'highpass', frequency: 7200, level: 0.38 },
  },
  tom: {
    name: 'Tom', family: 'Drums and percussion', interval: 0.25, decay: 0.23,
    tones: [{ type: 'triangle', start: 246, end: 108, level: 0.49 }],
  },
  rimshot: {
    name: 'Rimshot', family: 'Drums and percussion', interval: 0.25, decay: 0.055,
    tones: [{ type: 'triangle', start: 823, end: 600, level: 0.32 }],
    noise: { type: 'bandpass', frequency: 3300, q: 2.5, level: 0.33 },
  },
  clap: {
    name: 'Clap', family: 'Drums and percussion', interval: 0.25, decay: 0.14, attack: 0.009,
    noise: { type: 'bandpass', frequency: 1170, end: 2000, q: 0.75, level: 0.65 },
  },
  crash: {
    name: 'Crash', family: 'Drums and percussion', interval: 0.5, decay: 0.75,
    tones: [{ type: 'square', start: 3585, level: 0.035 }],
    noise: { type: 'highpass', frequency: 6800, end: 2800, level: 0.43 },
  },
  shaker: {
    name: 'Shaker', family: 'Drums and percussion', interval: 0.125, decay: 0.10, attack: 0.025,
    noise: { type: 'bandpass', frequency: 4700, end: 6000, q: 0.95, level: 0.55 },
  },
  cowbell: {
    name: 'Cowbell', family: 'Drums and percussion', interval: 0.25, decay: 0.19,
    tones: [
      { type: 'square', start: 540, level: 0.24, filter: { type: 'bandpass', frequency: 1200, q: 0.8 } },
      { type: 'square', start: 845, level: 0.19, filter: { type: 'bandpass', frequency: 1200, q: 0.8 } },
    ],
  },
  woodblock: {
    name: 'Woodblock', family: 'Drums and percussion', interval: 0.25, decay: 0.085,
    tones: [
      { type: 'sine', start: 760, end: 730, level: 0.48 },
      { type: 'sine', start: 1420, level: 0.13 },
    ],
  },
  subBass: {
    name: 'Sub Bass', family: 'Synthesizers', interval: 0.25, decay: 0.32, attack: 0.015,
    tones: [{ type: 'sine', start: 55, level: 0.67 }, { type: 'triangle', start: 110, level: 0.15 }],
  },
  synthBass: {
    name: 'Synth Bass', family: 'Synthesizers', interval: 0.25, decay: 0.24,
    tones: [{ type: 'sawtooth', start: 82.41, level: 0.65, filter: { type: 'lowpass', frequency: 1500, end: 220, q: 2 } }],
  },
  pluck: {
    name: 'Pluck', family: 'Synthesizers', interval: 0.25, decay: 0.22,
    tones: [{ type: 'triangle', start: 329.63, level: 0.47, filter: { type: 'lowpass', frequency: 2400, end: 580, q: 1 } }],
  },
  chime: {
    name: 'Chime', family: 'Synthesizers', interval: 0.375, decay: 0.58,
    tones: [{ type: 'sine', start: 659.25, level: 0.39 }, { type: 'sine', start: 1322, level: 0.14 }],
  },
  glassBell: {
    name: 'Glass Bell', family: 'Synthesizers', interval: 0.5, decay: 0.8,
    tones: [
      { type: 'sine', start: 523.25, level: 0.34 },
      { type: 'sine', start: 1212, level: 0.18 },
      { type: 'sine', start: 1874, level: 0.10 },
    ],
  },
  marimba: {
    name: 'Marimba', family: 'Synthesizers', interval: 0.25, decay: 0.18,
    tones: [{ type: 'sine', start: 392, level: 0.49 }, { type: 'triangle', start: 1568, level: 0.07 }],
  },
  lead: {
    name: 'Lead', family: 'Synthesizers', interval: 0.25, decay: 0.3, attack: 0.008,
    tones: [{ type: 'sawtooth', start: 440, end: 392, level: 0.38, filter: { type: 'lowpass', frequency: 2700, end: 1200, q: 2 } }],
  },
  organ: {
    name: 'Organ', family: 'Synthesizers', interval: 0.375, decay: 0.38, attack: 0.028,
    tones: [
      { type: 'sine', start: 220, level: 0.31 },
      { type: 'sine', start: 440, level: 0.23 },
      { type: 'sine', start: 660, level: 0.12 },
    ],
  },
  pulse: {
    name: 'Pulse', family: 'Synthesizers', interval: 0.125, decay: 0.12,
    tones: [{ type: 'square', start: 294, level: 0.28, filter: { type: 'lowpass', frequency: 1400 } }],
  },
  softPad: {
    name: 'Soft Pad', family: 'Synthesizers', interval: 0.65, decay: 0.85, attack: 0.14,
    tones: [
      { type: 'sine', start: 261.63, level: 0.34 },
      { type: 'triangle', start: 263, level: 0.21, filter: { type: 'lowpass', frequency: 1100 } },
    ],
  },
} satisfies Record<string, PadInstrument>;

export type PadInstrumentId = keyof typeof PAD_INSTRUMENTS;
export const DEFAULT_PAD_INSTRUMENTS = ['kick', 'snare', 'hiHat', 'tom'] as const;
const STORAGE_KEY = 'distortedpostermap.pad-instruments';

export function isPadInstrument(value: unknown): value is PadInstrumentId {
  return typeof value === 'string' && Object.hasOwn(PAD_INSTRUMENTS, value);
}

export function loadPadInstruments(): PadInstrumentId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved)) {
      return DEFAULT_PAD_INSTRUMENTS.map((fallback, pad) => {
        const value: unknown = saved[pad];
        return isPadInstrument(value) ? value : fallback;
      });
    }
  } catch { /* Storage is optional for a private session. */ }
  return [...DEFAULT_PAD_INSTRUMENTS];
}

export function savePadInstruments(instruments: PadInstrumentId[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(instruments));
  } catch { /* Keep the current session playable if storage is unavailable. */ }
}
