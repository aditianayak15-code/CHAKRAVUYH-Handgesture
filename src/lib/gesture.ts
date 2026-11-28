import type { AlertLevel, GestureKey, GestureVocabEntry, HandMeasurement, HandResult } from './types';

export const VOCABULARY: GestureVocabEntry[] = [
  { key: 'open_palm', label: 'Open palm', action: 'acknowledge_alert', impact: 'low', confirmation: false, description: 'Acknowledge the selected alert' },
  { key: 'thumbs_up', label: 'Thumbs up', action: 'confirm_event', impact: 'low', confirmation: false, description: 'Confirm / review the event' },
  { key: 'thumbs_down', label: 'Thumbs down', action: 'dismiss_alert', impact: 'medium', confirmation: true, description: 'Dismiss the event' },
  { key: 'point_left', label: 'Point left', action: 'zone_previous', impact: 'low', confirmation: false, description: 'Previous zone' },
  { key: 'point_right', label: 'Point right', action: 'zone_next', impact: 'low', confirmation: false, description: 'Next zone' },
  { key: 'point_up', label: 'Point up', action: 'next_camera', impact: 'low', confirmation: false, description: 'Next camera / view' },
  { key: 'closed_fist', label: 'Closed fist', action: 'hold_pause', impact: 'low', confirmation: false, description: 'Hold / pause interaction' },
  { key: 'two_fingers', label: 'Two fingers', action: 'open_queue', impact: 'low', confirmation: false, description: 'Open the event queue' },
  { key: 'three_fingers', label: 'Three fingers', action: 'open_tests', impact: 'low', confirmation: false, description: 'Open the robustness tests' },
  { key: 'both_hands_raised', label: 'Both hands raised', action: 'request_assistance', impact: 'high', confirmation: true, description: 'Request assistance' },
  { key: 'emergency', label: 'Emergency signal', action: 'operator_emergency', impact: 'high', confirmation: true, description: 'High-priority operator alert' },
  { key: 'unknown', label: 'Unknown', action: 'none', impact: 'low', confirmation: false, description: 'No recognised gesture' },
];

export const VOCAB_MAP = new Map<GestureKey, GestureVocabEntry>(
  VOCABULARY.map((v) => [v.key, v]),
);

export const DISCLAIMER =
  'This is a prototype decision-support tool. Gesture labels are transparent geometric rule outputs, not validated probabilities of intent. Always confirm safety-critical actions manually.';

// MediaPipe Hand landmark indices:
// 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 pinky
// fingertip indices: 4(thumb),8(index),12(middle),16(ring),20(pinky)
// pip (middle joint): 3,6,10,14,18
// mcp (knuckle): 2,5,9,13,17

interface Landmark { x: number; y: number; z: number; }

function dist(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function isFingerExtended(tip: Landmark, pip: Landmark, mcp: Landmark, wrist: Landmark): boolean {
  return dist(tip, wrist) > dist(pip, wrist) && dist(tip, mcp) > dist(pip, mcp);
}

function isThumbExtended(tip: Landmark, ip: Landmark, mcp: Landmark, wrist: Landmark): boolean {
  return dist(tip, wrist) > dist(ip, wrist) && dist(tip, mcp) > dist(ip, mcp) * 0.9;
}

function fingerDirection(tip: Landmark, mcp: Landmark): { dx: number; dy: number } {
  const dx = tip.x - mcp.x;
  const dy = tip.y - mcp.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { dx: dx / len, dy: dy / len };
}

function classifyHand(landmarks: Landmark[], handedness: string): HandResult {
  const wrist = landmarks[0];
  const thumbExt = isThumbExtended(landmarks[4], landmarks[3], landmarks[2], wrist);
  const indexExt = isFingerExtended(landmarks[8], landmarks[6], landmarks[5], wrist);
  const middleExt = isFingerExtended(landmarks[12], landmarks[10], landmarks[9], wrist);
  const ringExt = isFingerExtended(landmarks[16], landmarks[14], landmarks[13], wrist);
  const pinkyExt = isFingerExtended(landmarks[20], landmarks[18], landmarks[17], wrist);

  const extended = [thumbExt, indexExt, middleExt, ringExt, pinkyExt];
  const fingerCount = extended.filter(Boolean).length;

  // solidity: ratio of convex hull area of fingertips vs bounding box
  const tips = [landmarks[4], landmarks[8], landmarks[12], landmarks[16], landmarks[20]];
  const xs = tips.map((t) => t.x);
  const ys = tips.map((t) => t.y);
  const boxW = Math.max(...xs) - Math.min(...xs);
  const boxH = Math.max(...ys) - Math.min(...ys);
  const boxArea = boxW * boxH || 0.001;
  // rough polygon area via shoelace of wrist + tips
  const poly = [wrist, landmarks[4], landmarks[8], landmarks[12], landmarks[16], landmarks[20]];
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    area += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  const solidity = Math.min(1, Math.abs(area / 2) / boxArea);
  const reach = Math.max(...tips.map((t) => dist(t, wrist))) / (dist(landmarks[5], wrist) || 1);

  const measurements: HandMeasurement = { solidity, reach };

  // count valleys (extended fingers adjacent to folded ones) — rough metric
  let valleys = 0;
  for (let i = 1; i < extended.length; i++) {
    if (extended[i] !== extended[i - 1]) valleys++;
  }

  let gesture: GestureKey = 'unknown';
  let confidence = 0.5;

  if (fingerCount === 0) {
    gesture = 'closed_fist';
    confidence = 0.92;
  } else if (fingerCount === 5) {
    gesture = 'open_palm';
    confidence = 0.9;
  } else if (thumbExt && !indexExt && !middleExt && !ringExt && !pinkyExt) {
    // thumbs up or down — relative to wrist
    const thumbDir = fingerDirection(landmarks[4], landmarks[2]);
    gesture = thumbDir.dy < -0.1 ? 'thumbs_up' : 'thumbs_down';
    confidence = 0.85;
  } else if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    const dir = fingerDirection(landmarks[8], landmarks[5]);
    if (dir.dy < -0.4) gesture = 'point_up';
    else if (dir.dx < -0.3) gesture = 'point_left';
    else if (dir.dx > 0.3) gesture = 'point_right';
    else gesture = 'point_up';
    confidence = 0.8;
  } else if (indexExt && middleExt && !ringExt && !pinkyExt) {
    gesture = 'two_fingers';
    confidence = 0.82;
  } else if (indexExt && middleExt && ringExt && !pinkyExt) {
    gesture = 'three_fingers';
    confidence = 0.8;
  }

  const meta = VOCAB_MAP.get(gesture)!;
  const direction = handedness === 'Left' ? 'left' : 'right';

  return {
    label: meta.label,
    gesture,
    action: meta.action,
    confidence,
    fingers: fingerCount,
    valleys,
    direction,
    impact: meta.impact,
    measurements,
  };
}

export function classifyGestures(
  handsData: { landmarks: Landmark[]; handedness: string }[],
): HandResult[] {
  if (!handsData.length) return [];
  if (handsData.length >= 2) {
    const bothExtended = handsData.every((h) => {
      const wrist = h.landmarks[0];
      const ext = [5, 9, 13, 17].map((mcp) => {
        const tip = h.landmarks[mcp + 3];
        return dist(tip, wrist) > dist(h.landmarks[mcp + 1], wrist);
      });
      return ext.filter(Boolean).length >= 3;
    });
    if (bothExtended) {
      const meta = VOCAB_MAP.get('both_hands_raised')!;
      return [
        {
          label: meta.label,
          gesture: 'both_hands_raised',
          action: meta.action,
          confidence: 0.88,
          fingers: 5,
          valleys: 0,
          direction: 'both',
          impact: meta.impact,
          measurements: { solidity: 0.7, reach: 1.4 },
        },
      ];
    }
  }
  return handsData.map((h) => classifyHand(h.landmarks, h.handedness));
}
