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

export async function startPressurePads(
  onMask: (mask: number) => void,
  onStatus: StatusCallback,
  signal: AbortSignal,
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
  let frame = 0, bits = 0, valid = true;

  function expectFrame() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      streaming = false;
      valid = valid && bits === 0;
      frame = bits = 0;
      onMask(0);
      onStatus({ state: 'stale', message: 'No pad readings. Check the micro:bit firmware and power.' });
    }, FRAME_TIMEOUT);
  }

  function notification() {
    if (closed || signal.aborted || !tx?.value) return;
    const bytes = tx.value;
    for (let index = 0; index < bytes.byteLength; index++) {
      const byte = bytes.getUint8(index);
      if (byte === 10) {
        if (valid && bits === PRESSURE_PAD_COUNT) {
          onMask(frame);
          expectFrame();
          if (!streaming) {
            clearTimeout(setupTimer);
            streaming = true;
            onStatus({ state: 'connected', message: 'micro:bit connected' });
          }
        }
        frame = bits = 0;
        valid = true;
      } else if ((byte === 48 || byte === 49) && bits < PRESSURE_PAD_COUNT) {
        frame |= (byte - 48) << bits++;
      } else {
        valid = false;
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
    onStatus({ state: 'stale', message: 'micro:bit disconnected.' });
  }

  onStatus({ state: 'requesting', message: 'Choose the micro:bit in Chrome. If it is missing, pair it in your computer’s Bluetooth settings first.' });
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
        message: 'Bluetooth connection timed out. Check that the board is paired, then reconnect.',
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
        message: 'No micro:bit selected. If it is missing, pair it in your computer’s Bluetooth settings.',
      });
    } else {
      onStatus({
        state: 'unavailable',
        message: 'Could not start the micro:bit Bluetooth UART. Check the pressure-pad firmware and pairing.',
      });
    }
  }
}
