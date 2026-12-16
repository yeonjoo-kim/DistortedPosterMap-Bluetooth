import { clamp, shakeImpulse } from './math';

import { DEFAULT_PAD_INSTRUMENTS, PAD_INSTRUMENTS } from './padInstruments';
import type { PadInstrument, PadInstrumentId, PadToneFilter } from './padInstruments';

export function soundProfile(amplitude: number) {
  const strength = shakeImpulse(amplitude);
  return {
    strength,
    frequency: 105 + Math.sqrt(strength) * 195,
    cutoff: 290 + strength ** 2 * 7100,
    harmonics: strength ** 2.5 * 0.42,
    noise: strength ** 3 * 0.1,
    gain: strength ** 0.8 * 0.3,
  };
}

/** A local synthesizer. No audio files, microphone, or network requests. */
export class PosterInstrument {
  context: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  enabled = true;
  private master: GainNode | null = null;
  private padBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private padBusOpen = false;
  private readonly nextPadHit = DEFAULT_PAD_INSTRUMENTS.map(() => 0);
  private readonly heldPadNotes: Array<(() => void) | undefined> = DEFAULT_PAD_INSTRUMENTS.map(() => undefined);
  private readonly lastPadInstrument: PadInstrumentId[] = [...DEFAULT_PAD_INSTRUMENTS];
  private filter: BiquadFilterNode | null = null;
  private sine: OscillatorNode | null = null;
  private overtone: OscillatorNode | null = null;
  private overtoneGain: GainNode | null = null;
  private noiseGain: GainNode | null = null;
  private lastImpact = -1;

  async start() {
    if (!this.context || this.context.state === 'closed') {
      const context = new AudioContext({ latencyHint: 'interactive' });
      this.context = context;
      const master = context.createGain();
      master.gain.value = 0;
      this.master = master;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.knee.value = 15;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.18;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      this.analyser = analyser;
      master.connect(limiter);
      const padBus = context.createGain();
      padBus.gain.value = 0;
      padBus.connect(limiter);
      this.padBus = padBus;
      limiter.connect(analyser);
      analyser.connect(context.destination);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 300;
      filter.Q.value = 0.65;
      filter.connect(master);
      this.filter = filter;
      const sine = context.createOscillator();
      sine.type = 'sine';
      sine.frequency.value = 105;
      sine.connect(filter);
      sine.start();
      this.sine = sine;
      const overtone = context.createOscillator();
      overtone.type = 'sawtooth';
      overtone.frequency.value = 210;
      const overtoneGain = context.createGain();
      overtoneGain.gain.value = 0;
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      overtone.start();
      this.overtone = overtone;
      this.overtoneGain = overtoneGain;
      const buffer = context.createBuffer(
        1,
        context.sampleRate * 2,
        context.sampleRate,
      );
      this.noiseBuffer = buffer;
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const noiseGain = context.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseGain);
      noiseGain.connect(filter);
      noise.start();
      this.noiseGain = noiseGain;
    }
    if (this.context.state !== 'running') await this.context.resume();
    if (this.context.state !== 'running')
      throw new Error('Press the sound button to enable audio.');
    this.enabled = true;
  }

  drive(amplitude: number) {
    if (
      !this.context ||
      this.context.state !== 'running' ||
      !this.master ||
      !this.filter
    )
      return;
    const profile = soundProfile(this.enabled ? amplitude : 0),
      now = this.context.currentTime;
    this.master.gain.setTargetAtTime(profile.gain, now, 0.045);
    this.filter.frequency.setTargetAtTime(profile.cutoff, now, 0.04);
    this.sine?.frequency.setTargetAtTime(profile.frequency, now, 0.06);
    this.overtone?.frequency.setTargetAtTime(
      profile.frequency * (2 + profile.strength * 1.5),
      now,
      0.035,
    );
    this.overtoneGain?.gain.setTargetAtTime(profile.harmonics, now, 0.04);
    this.noiseGain?.gain.setTargetAtTime(profile.noise, now, 0.04);
  }

  impact(amplitude: number) {
    const ctx = this.context;
    if (
      !this.enabled ||
      !ctx ||
      ctx.state !== 'running' ||
      !this.master ||
      amplitude < 0.07 ||
      ctx.currentTime - this.lastImpact < 0.065
    )
      return;
    const strength = clamp(amplitude, 0, 1),
      now = ctx.currentTime;
    this.lastImpact = now;
    const voice = ctx.createOscillator(),
      envelope = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    voice.type = strength > 0.6 ? 'sawtooth' : 'sine';
    voice.frequency.setValueAtTime(130 + strength ** 2 * 2500, now);
    voice.frequency.exponentialRampToValueAtTime(
      90 + strength * 480,
      now + 0.12,
    );
    filter.type = 'lowpass';
    filter.frequency.value = 400 + strength ** 2 * 6500;
    const duration = 0.4 - strength * 0.22;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.09 + strength * 0.18, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    voice.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    voice.start(now);
    voice.stop(now + duration + 0.02);
    voice.onended = () => {
      voice.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }

  drivePads(mask: number, instruments: readonly PadInstrumentId[]) {
    const ctx = this.context;
    const bus = this.padBus;
    if (!this.enabled || ctx?.state !== 'running' || !bus) return;
    const now = ctx.currentTime;
    if (mask && !this.padBusOpen) {
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(1, now, 0.002);
      this.padBusOpen = true;
    }
    for (const [pad, preset] of instruments.entries()) {
      const pressed = Boolean(mask & (1 << pad));
      if (!pressed || preset !== this.lastPadInstrument[pad]) this.releasePad(pad);
      if (!pressed || this.heldPadNotes[pad] || now < this.nextPadHit[pad]) continue;
      const instrument: PadInstrument = PAD_INSTRUMENTS[preset];
      this.heldPadNotes[pad] = this.playPadNote(ctx, bus, instrument);
      this.lastPadInstrument[pad] = preset;
      this.nextPadHit[pad] = now + (instrument.interval ?? 0);
    }
  }

  private releasePad(pad: number) {
    this.heldPadNotes[pad]?.();
    this.heldPadNotes[pad] = undefined;
    this.nextPadHit[pad] = 0;
  }

  private playPadNote(ctx: AudioContext, bus: GainNode, instrument: PadInstrument) {
    const now = ctx.currentTime;
    const end = now + instrument.decay;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    const sustain = instrument.sustain;
    const peak = sustain === undefined ? 1 : Math.min(1, sustain * 1.6);
    envelope.gain.linearRampToValueAtTime(peak, now + (instrument.attack ?? 0.003));
    envelope.gain.exponentialRampToValueAtTime(sustain ?? 0.0001, end);
    envelope.connect(bus);
    const sources: AudioScheduledSourceNode[] = [];
    let layers = 0;
    const connect = (source: AudioScheduledSourceNode, level: number, filter?: BiquadFilterNode) => {
      const gain = ctx.createGain();
      gain.gain.value = level;
      if (filter) {
        source.connect(filter);
        filter.connect(gain);
      } else {
        source.connect(gain);
      }
      gain.connect(envelope);
      sources.push(source);
      layers++;
      source.onended = () => {
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
        if (--layers === 0) envelope.disconnect();
      };
      source.start(now);
      if (sustain === undefined) source.stop(end + 0.005);
    };
    const makeFilter = (definition: PadToneFilter) => {
      const filter = ctx.createBiquadFilter();
      filter.type = definition.type;
      filter.frequency.setValueAtTime(definition.frequency, now);
      if (definition.end) filter.frequency.exponentialRampToValueAtTime(definition.end, end);
      if (definition.q !== undefined) filter.Q.value = definition.q;
      return filter;
    };
    for (const voice of instrument.tones ?? []) {
      const tone = ctx.createOscillator();
      tone.type = voice.type;
      tone.frequency.setValueAtTime(voice.start, now);
      if (voice.end) tone.frequency.exponentialRampToValueAtTime(voice.end, now + instrument.decay * 0.45);
      if (instrument.vibrato && voice === instrument.tones?.[0]) {
        const vibrato = ctx.createOscillator();
        vibrato.frequency.setValueAtTime(instrument.vibrato.rate, now);
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, now + 0.14);
        depth.gain.linearRampToValueAtTime(instrument.vibrato.depth, now + 0.38);
        vibrato.connect(depth);
        depth.connect(tone.frequency);
        vibrato.start(now);
        tone.addEventListener('ended', () => {
          vibrato.stop();
          vibrato.disconnect();
          depth.disconnect();
        }, { once: true });
      }
      connect(tone, voice.level, voice.filter && makeFilter(voice.filter));
    }
    if (instrument.noise && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = sustain !== undefined;
      connect(noise, instrument.noise.level, makeFilter(instrument.noise));
    }
    if (sustain === undefined) return;
    return () => {
      const release = ctx.currentTime;
      envelope.gain.cancelAndHoldAtTime(release);
      envelope.gain.setTargetAtTime(0.0001, release, 0.032);
      for (const source of sources) source.stop(release + 0.22);
    };
  }

  silencePads() {
    if (!this.padBusOpen || !this.context || !this.padBus) return;
    const now = this.context.currentTime;
    this.padBus.gain.cancelScheduledValues(now);
    this.padBus.gain.setTargetAtTime(0, now, 0.006);
    this.padBusOpen = false;
    for (const pad of this.heldPadNotes.keys()) this.releasePad(pad);
  }

  mute(value: boolean) {
    this.enabled = !value;
    if (value) this.silence();
  }
  silence() {
    this.silencePads();
    if (this.context && this.master) {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0, now, 0.012);
    }
  }
  dispose() {
    this.silence();
    void this.context?.close();
    this.context = null;
    this.analyser = null;
  }
}
