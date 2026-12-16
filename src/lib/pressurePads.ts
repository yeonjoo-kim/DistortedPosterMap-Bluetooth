import type { StatusCallback } from './motion';

const UART_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const FRAME_TIMEOUT = 750;
const SETUP_TIMEOUT = 12_000;

interface UartCharacteristic extends EventTarget {
  properties: { notify: boolean; indicate: boolean };
  value?: DataView;
  startNotifications(): Promise<UartCharacteristic>;
}

interface BluetoothDevice extends EventTarget {
  gatt?: {
    connected: boolean;
    connect(): Promise<NonNullable<BluetoothDevice['gatt']>>;
    disconnect(): void;
    getPrimaryService(uuid: string): Promise<{
      getCharacteristics(): Promise<UartCharacteristic[]>;
    }>;
  };
}

type Bluetooth = {
  requestDevice(options: {
    filters: ({ services: string[] } | { namePrefix: string })[];
    optionalServices: string[];
  }): Promise<BluetoothDevice>;
};

type Gatt = NonNullable<BluetoothDevice['gatt']>;
const connectionOwners = new WeakMap<Gatt, AbortSignal>();

export const PRESSURE_PAD_COUNT = 4;
export const PRESSURE_PLOT_WINDOW = 5_000;
export type PressurePad4Pin = 'P3' | 'P4';
export type PressureReading = { at: number; values: number[] };
const MAX_FRAME_LENGTH = 22;

export function parsePressureFrame(line: string) {
  const frame = /^([01]{4})(?::([0-9A-V]{8}))?$/.exec(line);
  if (!frame) return null;
  const [, states, readings] = frame;
  let mask = 0;
  const levels: number[] | null = readings ? [] : null;
  for (let pad = 0; pad < PRESSURE_PAD_COUNT; pad++) {
    if (states[pad] === '1') mask |= 1 << pad;
    if (readings) levels?.push(Number.parseInt(readings.slice(pad * 2, pad * 2 + 2), 32));
  }
  return { mask, levels };
}

export function parsePressureReadings(line: string) {
  const frame = /^R(3?):(\d{1,4}),(\d{1,4}),(\d{1,4}),(\d{1,4})$/.exec(line);
  if (!frame) return null;
  const pad4Pin: PressurePad4Pin = frame[1] ? 'P3' : 'P4';
  const values = frame.slice(2).map(Number);
  return values.every((value) => value <= 1023) ? { values, pad4Pin } : null;
}

export async function startPressurePads(
  onMask: (mask: number) => void,
  onStatus: StatusCallback,
  signal: AbortSignal,
  onLevels?: (levels: number[] | null, pad4Pin?: PressurePad4Pin) => void,
) {
  const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;
  if (signal.aborted) return;
  if (!window.isSecureContext || !bluetooth) {
    onStatus({
      state: 'unavailable',
      message: 'Bluetooth pads require Chrome or Edge with Web Bluetooth over HTTPS.',
    });
    return;
  }

  let device: BluetoothDevice | undefined;
  let tx: UartCharacteristic | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let setupTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let streaming = false;
  let line = '';
  let discard = false;

  function expectFrame() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      streaming = false;
      discard = discard || line.length > 0;
      line = '';
      onMask(0);
      onLevels?.(null);
      onStatus({ state: 'stale', message: 'No pad readings. Check the micro:bit firmware and power.' });
    }, FRAME_TIMEOUT);
  }

  function notification() {
    if (closed || signal.aborted || !tx?.value) return;
    const bytes = tx.value;
    for (let index = 0; index < bytes.byteLength; index++) {
      const byte = bytes.getUint8(index);
      if (byte === 10) {
        const received = discard ? '' : line;
        line = '';
        discard = false;
        const sample = parsePressureFrame(received);
        if (!sample) {
          const readings = parsePressureReadings(received);
          if (readings) onLevels?.(readings.values, readings.pad4Pin);
          continue;
        }
        onMask(sample.mask);
        if (sample.levels) onLevels?.(sample.levels);
        expectFrame();
        if (!streaming) {
          clearTimeout(setupTimer);
          streaming = true;
          onStatus({ state: 'connected', message: 'micro:bit connected' });
        }
      } else if (line.length < MAX_FRAME_LENGTH && !discard) {
        line += String.fromCharCode(byte);
      } else {
        discard = true;
      }
    }
  }

  function disconnectOwned(gatt: Gatt) {
    if (connectionOwners.get(gatt) !== signal || !gatt.connected) return;
    connectionOwners.delete(gatt);
    gatt.disconnect();
  }

  function cleanup() {
    closed = true;
    clearTimeout(timer);
    clearTimeout(setupTimer);
    tx?.removeEventListener('characteristicvaluechanged', notification);
    device?.removeEventListener('gattserverdisconnected', disconnected);
    signal.removeEventListener('abort', cleanup);
    if (device?.gatt) disconnectOwned(device.gatt);
  }

  function disconnected() {
    cleanup();
    if (signal.aborted) return;
    onMask(0);
    onLevels?.(null);
    onStatus({ state: 'stale', message: 'micro:bit disconnected.' });
  }

  onStatus({ state: 'requesting', message: 'Choose the micro:bit in Chrome. If it is missing, see Bluetooth setup.' });
  try {
    // Invoke the browser chooser while the click still grants user activation.
    device = await bluetooth.requestDevice({
      filters: [{ namePrefix: 'BBC micro:bit' }, { services: [UART_SERVICE] }],
      optionalServices: [UART_SERVICE],
    });
    if (signal.aborted) return;
    const gatt = device.gatt;
    if (!gatt) throw new Error('Bluetooth GATT is unavailable.');
    onStatus({ state: 'requesting', message: 'micro:bit selected. Connecting…' });
    connectionOwners.set(gatt, signal);
    signal.addEventListener('abort', cleanup, { once: true });
    device.addEventListener('gattserverdisconnected', disconnected);
    setupTimer = setTimeout(() => {
      cleanup();
      onMask(0);
      onStatus({
        state: 'unavailable',
        message: 'Bluetooth connection timed out. Check the board and try reconnecting.',
      });
    }, SETUP_TIMEOUT);
    await gatt.connect();
    if (closed) {
      disconnectOwned(gatt);
      return;
    }
    const service = await gatt.getPrimaryService(UART_SERVICE);
    if (closed) return;
    const characteristics = await service.getCharacteristics();
    if (closed || !gatt.connected) return;
    tx = characteristics.find(({ properties }) => properties.indicate || properties.notify);
    if (!tx) throw new Error('Bluetooth UART notifications are unavailable.');
    tx.addEventListener('characteristicvaluechanged', notification);
    await tx.startNotifications();
    if (closed) return;
    clearTimeout(setupTimer);
    if (gatt.connected && !streaming) {
      onStatus({ state: 'requesting', message: 'Bluetooth connected. Waiting for pad readings…' });
      expectFrame();
    }
  } catch (error) {
    if (closed || signal.aborted) return;
    cleanup();
    onMask(0);
    const missing = error instanceof DOMException && error.name === 'NotFoundError';
    if (!device && missing) {
      onStatus({
        state: 'denied',
        message: 'No micro:bit selected. If it is missing, see Bluetooth setup.',
      });
    } else {
      onStatus({
        state: 'unavailable',
        message: 'Could not start the micro:bit Bluetooth UART. Check the pressure-pad firmware.',
      });
    }
  }
}
