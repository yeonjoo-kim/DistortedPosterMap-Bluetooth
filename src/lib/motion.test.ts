import { describe, expect, it } from 'vitest';
import { soundProfile } from './instrument';
import { materialResponse } from './math';

describe('continuous material and instrument response', () => {
  it('makes a stronger measured input both more deformable and capable of fracturing', () => {
    const soft = materialResponse(0.15),
      hard = materialResponse(0.85);
    expect(hard.gravity).toBe(0);
    expect(soft.gravity).toBe(0);
    expect(hard.restitution).toBeGreaterThan(soft.restitution);
    expect(soft.canFracture).toBe(false);
    expect(hard.canFracture).toBe(true);
  });
  it('moves from soft low tones to brighter harmonics and noise, and is silent at rest', () => {
    const soft = soundProfile(0.1),
      hard = soundProfile(0.9);
    expect(hard.cutoff).toBeGreaterThan(soft.cutoff * 10);
    expect(hard.harmonics).toBeGreaterThan(soft.harmonics * 50);
    expect(hard.noise).toBeGreaterThan(soft.noise);
    expect(soundProfile(0).gain).toBe(0);
    expect(soundProfile(NaN).gain).toBe(0);
  });
});
