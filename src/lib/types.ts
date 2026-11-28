export type GestureKey =
  | 'open_palm'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'point_left'
  | 'point_right'
  | 'point_up'
  | 'closed_fist'
  | 'two_fingers'
  | 'three_fingers'
  | 'both_hands_raised'
  | 'emergency'
  | 'unknown';

export type AlertLevel = 'low' | 'medium' | 'high';

export interface GestureVocabEntry {
  key: GestureKey;
  label: string;
  action: string;
  impact: AlertLevel;
  confirmation: boolean;
  description: string;
}

export interface HandMeasurement {
  solidity: number;
  reach: number;
}

export interface HandResult {
  label: string;
  gesture: GestureKey;
  action: string;
  confidence: number;
  fingers: number;
  valleys: number;
  direction: string;
  impact: AlertLevel;
  measurements: HandMeasurement;
}

export interface GestureFrameResult {
  gesture: GestureKey;
  label: string;
  action: string;
  confidence: number;
  hands: HandResult[];
  frames_seen: number;
  stable: boolean;
  rejected: boolean;
  progress: number;
}

export type AlertStatus = 'active' | 'acknowledged' | 'dismissed';

export interface AlertRecord {
  id: number;
  rule: string;
  level: AlertLevel;
  reason: string;
  zone: string;
  camera: string;
  track_id: string | null;
  at: string;
  status: AlertStatus;
}
