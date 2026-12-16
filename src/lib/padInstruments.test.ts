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
  it('supplies 20 instruments and a four-voice default kit', () => {
    useStorage();
    expect(Object.keys(PAD_INSTRUMENTS)).toHaveLength(20);
    expect(loadPadInstruments()).toEqual(DEFAULT_PAD_INSTRUMENTS);
  });

  it('keeps valid choices and maps replaced presets without clearing other pads', () => {
    useStorage(['kick', 'softPad', 'synthBass', 'invalid']);
    expect(loadPadInstruments()).toEqual(['kick', 'darkPad', 'acidBass', 'acidBass']);
    savePadInstruments(['rumbleKick', 'clap', 'ride', 'dubChord']);
    expect(loadPadInstruments()).toEqual(['rumbleKick', 'clap', 'ride', 'dubChord']);
  });
});
