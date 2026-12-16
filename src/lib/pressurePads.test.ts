import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPressurePads } from './pressurePads';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function withBluetooth(requestDevice: () => Promise<unknown>) {
  vi.stubGlobal('window', { isSecureContext: true });
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } });
}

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
