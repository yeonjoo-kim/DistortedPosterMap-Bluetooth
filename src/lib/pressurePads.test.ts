import { afterEach, describe, expect, it, vi } from 'vitest';
import { parsePressureFrame, parsePressureReadings, startPressurePads } from './pressurePads';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function withBluetooth(requestDevice: () => Promise<unknown>) {
  vi.stubGlobal('window', { isSecureContext: true });
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } });
}

describe('pressure pad frames', () => {
  it('recognizes diagnostic packets independently of pad states', () => {
    expect(parsePressureFrame('R:1023,1023,1023,1023')).toBeNull();
    expect(parsePressureReadings('R:1023,0,3,10')).toEqual({ values: [1023, 0, 3, 10], pad4Pin: 'P4' });
    expect(parsePressureReadings('R3:1023,1023,1023,1023')).toEqual({
      values: [1023, 1023, 1023, 1023],
      pad4Pin: 'P3',
    });
    expect(parsePressureReadings('R:0,0,0,1024')).toBeNull();
    expect(parsePressureReadings('R:0,0,0')).toBeNull();
  });

  it('keeps pads 3 and 4 independent with or without raw diagnostics', () => {
    expect(parsePressureFrame('0010')).toEqual({ mask: 4, levels: null });
    expect(parsePressureFrame('0001')).toEqual({ mask: 8, levels: null });
    expect(parsePressureFrame('0010:02006A01')).toEqual({ mask: 4, levels: [2, 0, 202, 1] });
    expect(parsePressureFrame('0001:000107VV')).toEqual({ mask: 8, levels: [0, 1, 7, 1023] });
    expect(parsePressureFrame('0011:0000A0B0')).toEqual({ mask: 12, levels: [0, 0, 320, 352] });
    expect(parsePressureFrame('0010:02006Z01')).toBeNull();
  });
});

describe('Bluetooth setup status', () => {
  it('lets the browser keep searching and shows setup guidance when the chooser is closed', async () => {
    vi.useFakeTimers();
    let cancel = () => {};
    withBluetooth(() => new Promise((_, reject) => {
      cancel = () => reject(new DOMException('No device', 'NotFoundError'));
    }));
    const status = vi.fn();
    const setup = startPressurePads(vi.fn(), status, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(status).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith({
      state: 'requesting',
      message: expect.stringContaining('Bluetooth setup'),
    });
    cancel();
    await setup;
    expect(status).toHaveBeenLastCalledWith({
      state: 'denied',
      message: expect.stringContaining('Bluetooth setup'),
    });
  });

  it('times out after device selection and disconnects a late connection', async () => {
    vi.useFakeTimers();
    let finishConnecting = () => {};
    const gatt = {
      connected: false,
      async connect() {
        await new Promise<void>((resolve) => { finishConnecting = resolve; });
        this.connected = true;
      },
      disconnect: vi.fn(() => { gatt.connected = false; }),
    };
    const device = Object.assign(new EventTarget(), { gatt });
    withBluetooth(async () => device);
    const status = vi.fn();
    const mask = vi.fn();
    const setup = startPressurePads(mask, status, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenLastCalledWith({
      state: 'requesting',
      message: expect.stringContaining('selected'),
    });
    await vi.advanceTimersByTimeAsync(12_000);
    expect(status).toHaveBeenLastCalledWith({
      state: 'unavailable',
      message: expect.stringContaining('timed out'),
    });
    expect(mask).toHaveBeenLastCalledWith(0);
    finishConnecting();
    await setup;
    expect(gatt.disconnect).toHaveBeenCalledOnce();
    expect(status).toHaveBeenCalledTimes(3);
  });
});
