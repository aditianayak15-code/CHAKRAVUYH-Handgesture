// Lightweight temporal motion analysis — frame differencing + optical flow proxy.
// Runs entirely in the browser on a downsampled grayscale buffer.

export interface MotionResult {
  motionScore: number; // 0..1 normalized motion energy
  frozen: boolean; // identical consecutive frames
  shift: boolean; // sudden global change
  blur: boolean; // low detail / blurry feed
  health: number; // 0..100 camera health score
  cells: number[]; // 6x4 grid of per-cell motion
  personTracks: number; // estimated moving regions count
}

const GRID_W = 6;
const GRID_H = 4;
const DOWN_W = 96;
const DOWN_H = 72;

let prevGray: Float32Array | null = null;
let prevPrevGray: Float32Array | null = null;
let frozenCount = 0;

function toGray(imageData: ImageData): Float32Array {
  const src = imageData.data;
  const out = new Float32Array(DOWN_W * DOWN_H);
  const sx = imageData.width / DOWN_W;
  const sy = imageData.height / DOWN_H;
  for (let y = 0; y < DOWN_H; y++) {
    for (let x = 0; x < DOWN_W; x++) {
      const sxi = Math.floor(x * sx);
      const syi = Math.floor(y * sy);
      const i = (syi * imageData.width + sxi) * 4;
      out[y * DOWN_W + x] = src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114;
    }
  }
  return out;
}

function variance(gray: Float32Array): number {
  let mean = 0;
  for (let i = 0; i < gray.length; i++) mean += gray[i];
  mean /= gray.length;
  let v = 0;
  for (let i = 0; i < gray.length; i++) v += (gray[i] - mean) ** 2;
  return v / gray.length;
}

export function analyzeMotion(imageData: ImageData | null): MotionResult {
  if (!imageData) {
    return { motionScore: 0, frozen: false, shift: false, blur: false, health: 0, cells: [], personTracks: 0 };
  }
  const gray = toGray(imageData);
  const motionScore = prevGray ? computeDiff(gray, prevGray) : 0;
  const blur = variance(gray) < 80;
  const frozen = prevGray ? computeDiff(gray, prevGray) < 0.002 : false;
  const shift = prevGray && prevPrevGray ? motionScore > 0.15 && computeDiff(prevGray, prevPrevGray) < 0.01 : false;

  if (frozen) frozenCount++;
  else frozenCount = 0;

  // per-cell motion
  const cells: number[] = new Array(GRID_W * GRID_H).fill(0);
  if (prevGray) {
    const cellW = DOWN_W / GRID_W;
    const cellH = DOWN_H / GRID_H;
    for (let cy = 0; cy < GRID_H; cy++) {
      for (let cx = 0; cx < GRID_W; cx++) {
        let sum = 0;
        let count = 0;
        for (let y = Math.floor(cy * cellH); y < Math.floor((cy + 1) * cellH); y++) {
          for (let x = Math.floor(cx * cellW); x < Math.floor((cx + 1) * cellW); x++) {
            const idx = y * DOWN_W + x;
            sum += Math.abs(gray[idx] - prevGray[idx]);
            count++;
          }
        }
        cells[cy * GRID_W + cx] = count ? sum / count / 255 : 0;
      }
    }
  }

  // estimate "tracks" = cells with significant motion above threshold
  const activeCells = cells.filter((c) => c > 0.04).length;
  const personTracks = Math.round(activeCells / 3);

  let health = 100;
  if (blur) health -= 25;
  if (frozen) health -= 40;
  if (shift) health -= 20;
  if (motionScore > 0.12) health -= 10;
  health = Math.max(0, health);

  prevPrevGray = prevGray;
  prevGray = gray;

  return {
    motionScore,
    frozen: frozenCount >= 3,
    shift,
    blur,
    health,
    cells,
    personTracks,
  };
}

function computeDiff(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length / 255;
}

export function resetMotion(): void {
  prevGray = null;
  prevPrevGray = null;
  frozenCount = 0;
}
