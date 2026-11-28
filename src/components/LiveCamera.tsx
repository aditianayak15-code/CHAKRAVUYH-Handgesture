import { useCallback, useEffect, useRef, useState } from 'react';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { Camera, CameraOff, ScanLine, Video } from 'lucide-react';

import type { GestureFrameResult, HandResult } from '@/lib/types';
import { classifyGestures } from '@/lib/gesture';
import { analyzeMotion, resetMotion, type MotionResult } from '@/lib/motion';
import { Button, Chip, cn } from '@/components/ui';

// MediaPipe hand connections for drawing the skeleton
const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export interface LiveCameraProps {
  active: boolean;
  onGestureResult: (result: GestureFrameResult | null) => void;
  onMotion: (motion: MotionResult) => void;
  mirror?: boolean;
}

export function LiveCamera({ active, onGestureResult, onMotion, mirror = true }: LiveCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const lastVideoTime = useRef(-1);
  const framesSeen = useRef(0);
  const lastGesture = useRef<string>('unknown');
  const lastResult = useRef<GestureFrameResult | null>(null);
  const sampleCanvas = useRef<HTMLCanvasElement | null>(null);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [fps, setFps] = useState(0);
  const fpsCounter = useRef({ frames: 0, last: performance.now() });
  const streamRef = useRef<MediaStream | null>(null);

  // Load the Hand Landmarker model
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm',
        );
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
        });
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setStatus((prev) => (prev === 'loading' ? 'ready' : prev));
        }
      } catch (e) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(e instanceof Error ? e.message : 'Failed to load hand model');
        }
      }
    })();
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  // Start / stop camera
  useEffect(() => {
    if (!active) {
      stopCamera();
      return;
    }
    startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    resetMotion();
    cancelAnimationFrame(rafRef.current);
  }, []);

  const startCamera = useCallback(async () => {
    setStatus('loading');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStatus('ready');
      }
    } catch (e) {
      const err = e as DOMException;
      if (err.name === 'NotAllowedError') {
        setStatus('denied');
        setErrorMsg('Camera permission was denied. Allow access and reload.');
      } else {
        setStatus('error');
        setErrorMsg(err.message || 'Could not access camera.');
      }
    }
  }, []);

  // Main detection loop
  useEffect(() => {
    if (!active) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (video.readyState < 2 || !landmarkerRef.current) return;

      const now = performance.now();
      fpsCounter.current.frames++;
      if (now - fpsCounter.current.last >= 1000) {
        setFps(Math.round((fpsCounter.current.frames * 1000) / (now - fpsCounter.current.last)));
        fpsCounter.current = { frames: 0, last: now };
      }

      const videoTime = video.currentTime;
      if (videoTime === lastVideoTime.current) return;
      lastVideoTime.current = videoTime;

      // gesture detection
      let handsData: { landmarks: { x: number; y: number; z: number }[]; handedness: string }[] = [];
      try {
        const det = landmarkerRef.current.detectForVideo(video, now);
        handsData = (det.landmarks || []).map((lm, i) => ({
          landmarks: lm,
          handedness: det.handednesses?.[i]?.[0]?.categoryName ?? 'Right',
        }));
      } catch {
        // model not ready on this frame — skip
      }

      const hands: HandResult[] = classifyGestures(handsData);
      const primary = hands[0];

      // temporal confirmation — 4 consecutive matching frames
      if (primary && primary.gesture !== 'unknown') {
        if (primary.gesture === lastGesture.current) {
          framesSeen.current = Math.min(4, framesSeen.current + 1);
        } else {
          framesSeen.current = 1;
          lastGesture.current = primary.gesture;
        }
      } else {
        framesSeen.current = 0;
        lastGesture.current = 'unknown';
      }

      const stable = framesSeen.current >= 4;
      const frameResult: GestureFrameResult = {
        gesture: primary?.gesture ?? 'unknown',
        label: primary?.label ?? 'No hand in frame',
        action: primary?.action ?? 'none',
        confidence: primary?.confidence ?? 0,
        hands,
        frames_seen: framesSeen.current,
        stable,
        rejected: !primary,
        progress: framesSeen.current / 4,
      };
      lastResult.current = frameResult;
      onGestureResult(frameResult);

      // draw overlay
      drawOverlay(canvas, video, handsData, mirror, stable);

      // motion analysis on downsampled frame
      if (!sampleCanvas.current) {
        sampleCanvas.current = document.createElement('canvas');
        sampleCanvas.current.width = 96;
        sampleCanvas.current.height = 72;
      }
      const sctx = sampleCanvas.current.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(video, 0, 0, 96, 72);
        const imgData = sctx.getImageData(0, 0, 96, 72);
        const motion = analyzeMotion(imgData);
        onMotion(motion);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, mirror]);

  return (
    <div className="relative overflow-hidden rounded-md border border-line bg-black">
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn('h-full w-full object-cover', mirror && '-scale-x-100')}
        style={{ minHeight: 320 }}
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* HUD overlays */}
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        <Chip tone={status === 'ready' ? 'ok' : status === 'denied' ? 'alert' : 'muted'} dot>
          {status === 'ready' ? 'live' : status === 'loading' ? 'init' : status === 'denied' ? 'denied' : 'error'}
        </Chip>
        {status === 'ready' && <Chip tone="muted">{fps} fps</Chip>}
      </div>

      <div className="pointer-events-none absolute right-3 top-3">
        <div className="flex items-center gap-1.5 rounded border border-line/60 bg-graphite-950/70 px-2 py-1">
          <ScanLine size={13} className="text-copper-400" />
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-mute">CHAKRA · live</span>
        </div>
      </div>

      {status === 'ready' && (
        <div className="pointer-events-none absolute inset-0 scanline opacity-30" />
      )}

      {status === 'denied' || status === 'error' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-graphite-950/90 p-6 text-center">
          <CameraOff size={32} className="text-alert-400" />
          <p className="max-w-xs text-[13px] leading-relaxed text-mute">{errorMsg}</p>
          <Button size="sm" variant="outline" icon={Camera} onClick={startCamera}>
            Retry camera
          </Button>
        </div>
      ) : null}

      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-graphite-950/80">
          <Video size={28} className="animate-pulse text-copper-400" />
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-mute">Loading hand model…</p>
        </div>
      )}
    </div>
  );
}

function drawOverlay(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  handsData: { landmarks: { x: number; y: number; z: number }[] }[],
  mirror: boolean,
  stable: boolean,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = (canvas.width = video.videoWidth || 640);
  const h = (canvas.height = video.videoHeight || 480);
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  for (const hand of handsData) {
    const lm = hand.landmarks;
    const color = stable ? '#d4af6a' : '#8a8f5a';

    // connections
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
      ctx.stroke();
    }

    // landmarks
    ctx.fillStyle = stable ? '#fdfdfb' : '#c9cdd1';
    ctx.shadowBlur = 0;
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // bounding box for first hand
  if (handsData[0]) {
    const lm = handsData[0].landmarks;
    const xs = lm.map((p) => p.x);
    const ys = lm.map((p) => p.y);
    const minX = Math.min(...xs) * w - 12;
    const maxX = Math.max(...xs) * w + 12;
    const minY = Math.min(...ys) * h - 12;
    const maxY = Math.max(...ys) * h + 12;
    ctx.strokeStyle = stable ? 'rgba(212,175,106,0.6)' : 'rgba(138,143,90,0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
    ctx.setLineDash([]);
  }

  ctx.restore();
}
