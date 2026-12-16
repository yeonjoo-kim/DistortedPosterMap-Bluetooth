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
  retrigger?: readonly number[];
  tones?: readonly Tone[];
  noise?: PadToneFilter & { level: number };
};

const beat = 60 / 130;

export const PAD_INSTRUMENTS = {
  kick: {
    name: 'Techno Kick', family: 'Drums and percussion', interval: beat, decay: 0.32,
    tones: [
      { type: 'sine', start: 166, end: 48, level: 0.75 },
      { type: 'triangle', start: 101, end: 49, level: 0.13, filter: { type: 'lowpass', frequency: 400 } },
    ],
    noise: { type: 'highpass', frequency: 2800, end: 9500, level: 0.055 },
  },
  rumbleKick: {
    name: 'Rumble Kick', family: 'Drums and percussion', interval: beat, decay: 0.58,
    tones: [
      { type: 'sine', start: 138, end: 43, level: 0.59 },
      { type: 'triangle', start: 59, end: 47, level: 0.30, filter: { type: 'lowpass', frequency: 148, q: 1.6 } },
    ],
    noise: { type: 'bandpass', frequency: 220, end: 92, q: 1.4, level: 0.23 },
  },
  clap: {
    name: 'Machine Clap', family: 'Drums and percussion', interval: beat * 2, decay: 0.17,
    attack: 0.008, retrigger: [0.012, 0.024],
    noise: { type: 'bandpass', frequency: 1150, end: 1750, q: 0.9, level: 0.66 },
  },
  snare: {
    name: 'Machine Snare', family: 'Drums and percussion', interval: beat, decay: 0.14,
    tones: [{ type: 'triangle', start: 190, end: 138, level: 0.21 }],
    noise: { type: 'bandpass', frequency: 1650, end: 2370, q: 0.8, level: 0.61 },
  },
  hiHat: {
    name: 'Closed Hi-hat', family: 'Drums and percussion', interval: beat / 4, decay: 0.06,
    tones: [{ type: 'square', start: 5431, level: 0.05, filter: { type: 'highpass', frequency: 7500 } }],
    noise: { type: 'highpass', frequency: 7200, level: 0.37 },
  },
  openHat: {
    name: 'Open Hi-hat', family: 'Drums and percussion', interval: beat / 2, decay: 0.23,
    tones: [{ type: 'square', start: 3827, level: 0.08, filter: { type: 'highpass', frequency: 5600 } }],
    noise: { type: 'highpass', frequency: 6000, end: 3500, level: 0.46 },
  },
  ride: {
    name: 'Metal Ride', family: 'Drums and percussion', interval: beat / 2, decay: 0.51,
    tones: [
      { type: 'triangle', start: 3217, level: 0.12 },
      { type: 'triangle', start: 4729, level: 0.08 },
    ],
    noise: { type: 'highpass', frequency: 7600, end: 5300, level: 0.32 },
  },
  rimshot: {
    name: 'Rim Click', family: 'Drums and percussion', interval: beat / 2, decay: 0.065,
    tones: [
      { type: 'triangle', start: 823, end: 610, level: 0.3 },
      { type: 'sine', start: 1673, end: 1580, level: 0.14 },
    ],
    noise: { type: 'bandpass', frequency: 3400, q: 2.8, level: 0.25 },
  },
  tom: {
    name: 'Industrial Tom', family: 'Drums and percussion', interval: beat / 2, decay: 0.25,
    tones: [
      { type: 'triangle', start: 246, end: 94, level: 0.46 },
      { type: 'sine', start: 527, end: 284, level: 0.13 },
    ],
    noise: { type: 'bandpass', frequency: 480, end: 240, q: 2.7, level: 0.12 },
  },
  cowbell: {
    name: 'Machine Cowbell', family: 'Drums and percussion', interval: beat / 2, decay: 0.17,
    tones: [
      { type: 'square', start: 555, level: 0.24, filter: { type: 'bandpass', frequency: 1420, q: 1.1 } },
      { type: 'square', start: 845, level: 0.19, filter: { type: 'bandpass', frequency: 1420, q: 1.1 } },
    ],
  },
  acidBass: {
    name: 'Acid Bass', family: 'Synthesizers', interval: beat / 2, decay: 0.23,
    tones: [{ type: 'sawtooth', start: 82.41, end: 73.42, level: 0.38,
      filter: { type: 'lowpass', frequency: 1850, end: 260, q: 9 } }],
  },
  subBass: {
    name: 'Sub Bass', family: 'Synthesizers', interval: beat, decay: 0.40, attack: 0.022,
    tones: [{ type: 'sine', start: 55, level: 0.64 }, { type: 'triangle', start: 110, level: 0.13 }],
  },
  rollingBass: {
    name: 'Rolling Bass', family: 'Synthesizers', interval: beat / 4, decay: 0.12, attack: 0.006,
    tones: [
      { type: 'triangle', start: 73.42, level: 0.51 },
      { type: 'square', start: 146.83, level: 0.29, filter: { type: 'lowpass', frequency: 640, end: 210, q: 2.5 } },
    ],
  },
  dubChord: {
    name: 'Dub Chord', family: 'Synthesizers', interval: beat, decay: 0.63, attack: 0.012,
    tones: [
      { type: 'sawtooth', start: 146.83, level: 0.23, filter: { type: 'lowpass', frequency: 1050, end: 380, q: 1.4 } },
      { type: 'triangle', start: 174.61, level: 0.24 },
      { type: 'triangle', start: 220, level: 0.19 },
      { type: 'sine', start: 261.63, level: 0.10 },
    ],
  },
  raveStab: {
    name: 'Rave Stab', family: 'Synthesizers', interval: beat / 2, decay: 0.25,
    tones: [
      { type: 'sawtooth', start: 329.63, level: 0.27, filter: { type: 'lowpass', frequency: 3100, end: 760 } },
      { type: 'square', start: 392, level: 0.14, filter: { type: 'lowpass', frequency: 2600, end: 980 } },
      { type: 'sawtooth', start: 493.88, level: 0.19, filter: { type: 'lowpass', frequency: 2900, end: 650 } },
    ],
  },
  metalStab: {
    name: 'Metal Stab', family: 'Synthesizers', interval: beat / 2, decay: 0.28,
    tones: [
      { type: 'triangle', start: 523.25, level: 0.34 },
      { type: 'sine', start: 1247, end: 1031, level: 0.19 },
      { type: 'sine', start: 1921, level: 0.12 },
    ],
    noise: { type: 'bandpass', frequency: 2950, q: 3.5, level: 0.1 },
  },
  hoover: {
    name: 'Hoover', family: 'Synthesizers', interval: beat, decay: 0.46, attack: 0.035,
    tones: [
      { type: 'sawtooth', start: 154, end: 220, level: 0.22, filter: { type: 'lowpass', frequency: 1900, end: 3000 } },
      { type: 'sawtooth', start: 159, end: 224, level: 0.21, filter: { type: 'lowpass', frequency: 1800, end: 2700 } },
      { type: 'square', start: 80, end: 110, level: 0.13, filter: { type: 'lowpass', frequency: 1050 } },
    ],
  },
  organ: {
    name: 'Rave Organ', family: 'Synthesizers', interval: beat / 2, decay: 0.28, attack: 0.014,
    tones: [
      { type: 'sine', start: 220, level: 0.31 },
      { type: 'triangle', start: 330, level: 0.21 },
      { type: 'sine', start: 440, level: 0.18 },
      { type: 'sine', start: 660, level: 0.14 },
    ],
  },
  darkPad: {
    name: 'Dark Pad', family: 'Synthesizers', interval: beat * 2, decay: 1.2, attack: 0.18,
    tones: [
      { type: 'triangle', start: 146.83, level: 0.32, filter: { type: 'lowpass', frequency: 800, end: 410 } },
      { type: 'sine', start: 174.61, level: 0.28 },
      { type: 'triangle', start: 219, level: 0.17, filter: { type: 'lowpass', frequency: 850, end: 350 } },
    ],
  },
  noiseSweep: {
    name: 'Noise Sweep', family: 'Synthesizers', interval: beat * 2, decay: 0.86, attack: 0.28,
    noise: { type: 'bandpass', frequency: 520, end: 6800, q: 1.2, level: 0.63 },
  },
} satisfies Record<string, PadInstrument>;

export type PadInstrumentId = keyof typeof PAD_INSTRUMENTS;
export const DEFAULT_PAD_INSTRUMENTS = ['kick', 'clap', 'hiHat', 'acidBass'] as const;
const STORAGE_KEY = 'distortedpostermap.pad-instruments';

const previousSounds = new Map<string, PadInstrumentId>([
  ['crash', 'ride'],
  ['shaker', 'openHat'],
  ['woodblock', 'rimshot'],
  ['synthBass', 'acidBass'],
  ['pluck', 'raveStab'],
  ['chime', 'metalStab'],
  ['glassBell', 'metalStab'],
  ['marimba', 'dubChord'],
  ['lead', 'hoover'],
  ['pulse', 'rollingBass'],
  ['softPad', 'darkPad'],
]);

export function isPadInstrument(value: unknown): value is PadInstrumentId {
  return typeof value === 'string' && Object.hasOwn(PAD_INSTRUMENTS, value);
}

export function loadPadInstruments(): PadInstrumentId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved)) {
      return DEFAULT_PAD_INSTRUMENTS.map((fallback, pad) => {
        const value: unknown = saved[pad];
        if (isPadInstrument(value)) return value;
        return typeof value === 'string' ? (previousSounds.get(value) ?? fallback) : fallback;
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
