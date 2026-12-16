import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { PosterInstrument } from './lib/instrument';
import { loadPadInstruments, savePadInstruments } from './lib/padInstruments';
import type { PadInstrumentId } from './lib/padInstruments';
import type { InputStatus } from './lib/motion';
import { PRESSURE_PAD_COUNT, PRESSURE_PLOT_WINDOW, startPressurePads } from './lib/pressurePads';
import type { PressurePad4Pin, PressureReading } from './lib/pressurePads';
import type { Settings } from './lib/types';

function recordPressure(previous: PressureReading[], reading: PressureReading) {
  const recent = previous.filter(({ at }) => reading.at - at <= PRESSURE_PLOT_WINDOW);
  return [...recent.slice(-299), reading];
}

export function usePressureInstrument(
  settings: RefObject<Settings>,
  notice: (message: string) => void,
) {
  const [status, setStatus] = useState<InputStatus>({
    state: 'idle',
    message: 'Connect pressure pads.',
  });
  const [padInstruments, setPadInstruments] = useState(loadPadInstruments);
  const instrumentChoices = useRef(padInstruments);
  const pressureMask = useRef(0);
  const pressureLevels = useRef<number[] | null>(null);
  const [pads, setPads] = useState(0);
  const [padStates, setPadStates] = useState<PressureReading[]>([]);
  const [padLevels, setPadLevels] = useState<PressureReading[]>([]);
  const [pad4Pin, setPad4Pin] = useState<PressurePad4Pin>('P3');
  const [sound, setSound] = useState<
    'locked' | 'running' | 'muted' | 'unavailable'
  >('locked');
  const audio = useRef(new PosterInstrument());
  const controller = useRef<AbortController | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const noticeRef = useRef(notice);
  noticeRef.current = notice;

  const unlockSound = useCallback(async () => {
    try {
      await audio.current.start();
      setSound('running');
    } catch {
      setSound('unavailable');
      noticeRef.current(
        'Sound could not start. Check your browser sound settings.',
      );
    }
  }, []);

  const playPads = useCallback((mask: number) => {
    if (document.hidden || settings.current.paused || settings.current.original)
      audio.current.silencePads();
    else
      audio.current.drivePads(mask, instrumentChoices.current);
  }, [settings]);

  const receivePads = useCallback((mask: number) => {
    if (pressureMask.current !== mask) {
      pressureMask.current = mask;
      setPads(mask);
    }
    playPads(mask);
  }, [playPads]);

  const clearReadings = useCallback(() => {
    receivePads(0);
    pressureLevels.current = null;
    setPadStates([]);
    setPadLevels([]);
    audio.current.silence();
  }, [receivePads]);

  const stopInput = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    clearReadings();
    setStatus({ state: 'idle', message: 'Connect pressure pads.' });
  }, [clearReadings]);

  const startInput = useCallback(() => {
    controller.current?.abort();
    clearReadings();
    setPad4Pin('P3');
    const control = new AbortController();
    controller.current = control;
    if (soundRef.current !== 'muted') void unlockSound();
    void startPressurePads((mask) => {
      if (control.signal.aborted) return;
      receivePads(mask);
      const values = Array.from({ length: PRESSURE_PAD_COUNT }, (_, pad) => (mask >> pad) & 1);
      const at = performance.now();
      setPadStates((previous) => recordPressure(previous, { at, values }));
    }, (value) => {
      if (control.signal.aborted) return;
      setStatus(value);
      if (['unavailable', 'denied', 'stale'].includes(value.state)) clearReadings();
    }, control.signal, (values, pin) => {
      if (control.signal.aborted) return;
      pressureLevels.current = values;
      const at = performance.now();
      setPadLevels((previous) => values ? recordPressure(previous, { at, values }) : []);
      if (pin) setPad4Pin(pin);
    });
  }, [clearReadings, receivePads, unlockSound]);

  const selectPadInstrument = useCallback((pad: number, instrument: PadInstrumentId) => {
    const next = instrumentChoices.current.map((current, index) => index === pad ? instrument : current);
    instrumentChoices.current = next;
    setPadInstruments(next);
    savePadInstruments(next);
  }, []);

  const toggleSound = useCallback(() => {
    if (soundRef.current === 'running') {
      audio.current.mute(true);
      setSound('muted');
    } else {
      void unlockSound();
    }
  }, [unlockSound]);

  const driveSound = useCallback(() => playPads(pressureMask.current), [playPads]);

  useEffect(() => {
    const visibility = () => {
      if (document.hidden) audio.current.silence();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', stopInput);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', stopInput);
      controller.current?.abort();
      audio.current.dispose();
    };
  }, [stopInput]);

  return {
    pads,
    padStates,
    padLevels,
    pad4Pin,
    padInstruments,
    selectPadInstrument,
    pressureMask,
    pressureLevels,
    status,
    sound,
    startInput,
    stopInput,
    toggleSound,
    driveSound,
  };
}
