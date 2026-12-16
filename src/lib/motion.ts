import type { Point } from './types';
import type { BodyObservation } from './body';

// Normalized landmark speed (body) or measured acceleration (device sensor).
export const FRACTURE_SPEED_THRESHOLD = 0.8;

export type MotionSource = 'sensor' | 'camera' | 'body' | 'test';
export interface MotionSample {
  strength: number;
  fractureStrength?: number;
  direction: Point;
  source: MotionSource;
  magnitude: number;
  confidence: number;
  body?: BodyObservation;
}
export type InputStatus = {
  state:
    | 'idle'
    | 'requesting'
    | 'connected'
    | 'unavailable'
    | 'denied'
    | 'stale';
  message: string;
};
export type StatusCallback = (status: InputStatus) => void;
