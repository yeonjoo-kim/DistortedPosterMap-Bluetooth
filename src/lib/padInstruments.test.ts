import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PAD_INSTRUMENTS, loadPadInstruments, PAD_INSTRUMENTS, savePadInstruments } from './padInstruments';

function useStorage(values?: unknown) {
  let saved = values === undefined ? null : JSON.stringify(values);
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_key: string, value: string) => { saved = value; },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('techno pad assignments', () => {
  it('supplies 21 instruments and a four-voice default kit', () => {
    useStorage();
    expect(Object.keys(PAD_INSTRUMENTS)).toHaveLength(21);
    expect(loadPadInstruments()).toEqual(DEFAULT_PAD_INSTRUMENTS);
  });

  it('keeps valid choices and maps replaced presets without clearing other pads', () => {
    useStorage(['kick', 'softPad', 'synthBass', 'invalid']);
    expect(loadPadInstruments()).toEqual(['kick', 'darkPad', 'kickBass', 'kickBass']);
    savePadInstruments(['rumbleKick', 'dustShaker', 'ride', 'dubChord']);
    expect(loadPadInstruments()).toEqual(['rumbleKick', 'dustShaker', 'ride', 'dubChord']);
  });

  it('migrates the six replaced sounds and flags the sustained voices', () => {
    useStorage(['noiseSweep', 'hoover', 'metalStab', 'acidBass']);
    expect(loadPadInstruments()).toEqual(['deepKick', 'shadowPad', 'minorStab', 'kickBass']);
    useStorage(['cowbell', 'clap', 'subBass', 'darkPad']);
    expect(loadPadInstruments()).toEqual(['lowPerc', 'dustShaker', 'subBass', 'darkPad']);
    useStorage(['raveStab', 'pluck', 'subBass', 'darkPad']);
    expect(loadPadInstruments()).toEqual(['lowDrum', 'minorStab', 'subBass', 'darkPad']);
    expect(Object.entries(PAD_INSTRUMENTS).filter(([, voice]) => 'sustain' in voice).map(([id]) => id))
      .toEqual(['subBass', 'shadowPad', 'darkPad', 'meadowFlute']);
  });
});
