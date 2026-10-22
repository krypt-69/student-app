import { BleManager, State, BleError } from 'react-native-ble-plx';
import { DetectedSession } from '../types';

const manager = new BleManager();

export const SERVICE_UUID = '12345678-1234-1234-1234-123456789012';

export const generateId = (length = 16): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const checkBluetoothState = (): Promise<State> => {
  return manager.state();
};

export const onBluetoothStateChange = (
  callback: (state: State) => void
): { remove: () => void } => {
  return manager.onStateChange(callback, true);
};

// Decode base64 service data to string
const decodeServiceData = (encoded: string): string | null => {
  try {
    // react-native-ble-plx returns base64
    const decoded = atob(encoded);
    return decoded;
  } catch {
    return null;
  }
};

export const startScanning = (
  onSession: (session: DetectedSession) => void,
  onError: (error: BleError) => void
): void => {
  manager.startDeviceScan(
    null,
    { allowDuplicates: false },
    (error, device) => {
      if (error) { onError(error); return; }
      if (!device) return;

      // Check service data for our UUID
      const serviceData = device.serviceData;
      if (!serviceData) return;

      // Look for our service UUID in the service data
      const ourData = serviceData[SERVICE_UUID] ||
        serviceData[SERVICE_UUID.toLowerCase()] ||
        serviceData[SERVICE_UUID.toUpperCase()];

      if (!ourData) return;

      // Decode the short session ID
      const shortId = decodeServiceData(ourData);
      if (!shortId || shortId.length < 2) return;

      onSession({
        sessionId: shortId,
        courseCode: 'DETECTED',
        lecturerId: 'DETECTED',
        timestamp: new Date().toISOString(),
        rssi: device.rssi ?? -100,
      });
    }
  );
};

export const stopScanning = (): void => {
  manager.stopDeviceScan();
};

export const destroyBLEManager = (): void => {
  manager.destroy();
};

export { manager };
