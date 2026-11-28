import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Activity, Camera, Cpu, Gauge, Radio, ShieldCheck, Siren } from 'lucide-react';

import type { AlertRecord, AlertLevel, GestureFrameResult } from '@/lib/types';
import type { MotionResult } from '@/lib/motion';
import { LiveCamera } from '@/components/LiveCamera';
import { GestureConsole } from '@/components/GestureConsole';
import { AlertFeed } from '@/components/AlertFeed';
import { Chip, Panel, cn } from '@/components/ui';

const ZONES = ['ALPHA', 'BRAVO', 'CHARLIE'];

function timeNow(): string {
  return new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [active, setActive] = useState(true);
  const [paused, setPaused] = useState(false);
  const [gestureResult, setGestureResult] = useState<GestureFrameResult | null>(null);
  const [motion, setMotion] = useState<MotionResult | null>(null);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<number | null>(null);
  const [zone, setZone] = useState(0);
  const alertIdRef = useRef(1);
  const lastAlertRule = useRef<string>('');
  const lastAlertAt = useRef(0);
  const dwellStart = useRef<number | null>(null);
  const lastPersonCount = useRef(0);

  const zoneName = ZONES[zone];

  const addAlert = useCallback(
    (rule: string, level: AlertLevel, reason: string, trackId: string | null) => {
      // de-duplicate: same rule within 12s
      const now = performance.now();
      if (rule === lastAlertRule.current && now - lastAlertAt.current < 12000) return;
      lastAlertRule.current = rule;
      lastAlertAt.current = now;

      const id = alertIdRef.current++;
      const record: AlertRecord = {
        id,
        rule,
        level,
        reason,
        zone: zoneName,
        camera: 'CAM-01',
        track_id: trackId,
        at: timeNow(),
        status: 'active',
      };
      setAlerts((prev) => [record, ...prev].slice(0, 40));
      if (selectedAlertId === null) setSelectedAlertId(id);
    },
    [zoneName, selectedAlertId],
  );

  // alert engine driven by motion results
  const handleMotion = useCallback(
    (m: MotionResult) => {
      setMotion(m);

      if (m.frozen) {
        addAlert('camera_frozen', 'high', 'Identical consecutive frames — feed stalled or covered.', null);
        return;
      }
      if (m.shift) {
        addAlert('camera_shift', 'high', 'Sudden global change consistent with the camera being moved.', null);
        return;
      }
      if (m.health < 45) {
        addAlert('camera_health', 'medium', `Feed health fell to ${m.health}/100 — visibility degraded.`, null);
      }

      if (m.personTracks >= 3) {
        addAlert('group_activity', 'high', `${m.personTracks} concurrent moving regions detected.`, `T${m.personTracks}`);
        dwellStart.current = null;
        return;
      }

      if (m.personTracks >= 1 && m.motionScore > 0.04) {
        if (dwellStart.current === null) dwellStart.current = performance.now();
        const dwell = performance.now() - dwellStart.current;
        if (dwell > 3000) {
          addAlert('human_track', 'medium', `A confirmed moving region persists past the dwell time in ${zoneName}.`, 'T01');
        }
        if (m.motionScore > 0.1 && dwell > 1500) {
          addAlert('slow_approach', 'high', 'A moving region is closing on the camera below the slow-speed ceiling.', 'T01');
        }
        lastPersonCount.current = m.personTracks;
      } else {
        dwellStart.current = null;
        if (m.motionScore > 0.06) {
          addAlert('background_motion', 'low', 'Sustained motion energy with no person evidence.', null);
        }
      }
    },
    [addAlert, zoneName],
  );

  const acknowledge = useCallback((id: number) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'acknowledged' } : a)));
  }, []);

  const dismiss = useCallback((id: number) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'dismissed' } : a)));
  }, []);

  const emergency = useCallback(() => {
    addAlert('operator_emergency', 'high', 'Operator raised the emergency signal.', 'OP');
  }, [addAlert]);

  const assistance = useCallback(() => {
    addAlert('request_assistance', 'low', 'Operator requested assistance.', 'OP');
  }, [addAlert]);

  const activeCount = useMemo(() => alerts.filter((a) => a.status === 'active').length, [alerts]);
  const highCount = useMemo(
    () => alerts.filter((a) => a.status === 'active' && a.level === 'high').length,
    [alerts],
  );

  // gesture navigation: point left/right changes zone
  useEffect(() => {
    if (!gestureResult?.stable) return;
    if (gestureResult.gesture === 'point_left') setZone((z) => (z + ZONES.length - 1) % ZONES.length);
    if (gestureResult.gesture === 'point_right') setZone((z) => (z + 1) % ZONES.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gestureResult?.stable, gestureResult?.gesture]);

  return (
    <div className="min-h-screen bg-graphite-950 text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-line bg-graphite-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded border border-copper-400/40 bg-copper-400/10 text-copper-400">
              <ShieldCheck size={16} />
            </span>
            <div>
              <h1 className="text-[15px] font-semibold tracking-tight text-ink">CHAKRAVYUH</h1>
              <p className="font-mono text-[8.5px] uppercase tracking-[0.18em] text-mute">
                live · gesture · alert
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <Chip tone={active ? 'ok' : 'muted'} dot>
              {active ? 'system online' : 'standby'}
            </Chip>
            <Chip tone={highCount > 0 ? 'alert' : activeCount > 0 ? 'amber' : 'ok'}>
              {activeCount} active
            </Chip>
            <Chip tone="muted">zone · {zoneName}</Chip>
          </div>

          <button
            onClick={() => setActive((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[12px] font-medium transition-colors',
              active
                ? 'border-alert-500/40 bg-alert-500/10 text-alert-400 hover:bg-alert-500/20'
                : 'border-ok-500/40 bg-ok-500/10 text-ok-400 hover:bg-ok-500/20',
            )}
          >
            <Camera size={14} />
            {active ? 'Stop camera' : 'Start camera'}
          </button>
        </div>
      </header>

      {/* Status strip */}
      <div className="mx-auto max-w-7xl px-4 pt-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatusCard icon={Radio} label="Camera" value={active ? 'streaming' : 'off'} tone={active ? 'ok' : 'muted'} />
          <StatusCard icon={Cpu} label="Engine" value="MediaPipe · local" tone="gold" />
          <StatusCard icon={Gauge} label="Feed health" value={motion ? `${motion.health}/100` : '—'} tone={motion && motion.health >= 70 ? 'ok' : motion && motion.health >= 40 ? 'amber' : 'alert'} />
          <StatusCard icon={Activity} label="Motion" value={motion ? `${Math.round(motion.motionScore * 1000)}‰` : '—'} tone={motion && motion.motionScore > 0.08 ? 'amber' : 'muted'} />
        </div>
      </div>

      {/* Main grid */}
      <main className="mx-auto max-w-7xl px-4 py-4">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr]">
          {/* Camera — spans 2 rows on large screens */}
          <div className="lg:row-span-2">
            <Panel
              eyebrow="Live camera"
              title="Real-time feed"
              subtitle="Webcam frames analysed on-device for motion and hand gestures"
              actions={<Chip tone="gold" dot>zone {zoneName}</Chip>}
            >
              <LiveCamera
                active={active && !paused}
                onGestureResult={setGestureResult}
                onMotion={handleMotion}
              />

              {/* Zone nav */}
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {ZONES.map((z, i) => (
                    <button
                      key={z}
                      onClick={() => setZone(i)}
                      className={cn(
                        'rounded-[4px] border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors',
                        i === zone
                          ? 'border-copper-400/50 bg-copper-400/10 text-copper-400'
                          : 'border-line text-mute hover:text-ink',
                      )}
                    >
                      {z}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-mute">
                  point left / right to switch
                </span>
              </div>
            </Panel>
          </div>

          {/* Gesture console */}
          <GestureConsole
            result={gestureResult}
            selectedAlertId={selectedAlertId}
            alerts={alerts}
            onAcknowledge={acknowledge}
            onDismiss={dismiss}
            onEmergency={emergency}
            onAssistance={assistance}
            onPauseToggle={() => setPaused((p) => !p)}
            paused={paused}
          />

          {/* Alert feed */}
          <AlertFeed
            alerts={alerts}
            selectedId={selectedAlertId}
            onSelect={setSelectedAlertId}
            onAcknowledge={acknowledge}
            onDismiss={dismiss}
          />
        </div>

        {/* Emergency banner when high alert active */}
        {highCount > 0 && (
          <div className="mt-4 flex items-center gap-3 rounded-md border border-alert-500/40 bg-alert-500/10 px-4 py-3">
            <Siren size={20} className="blink text-alert-400" />
            <div>
              <p className="text-[13px] font-semibold text-alert-400">{highCount} high-priority alert{highCount > 1 ? 's' : ''} active</p>
              <p className="text-[11px] text-mute">Acknowledge or dismiss from the event queue, or raise an emergency signal with a gesture.</p>
            </div>
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-6 pt-2">
        <p className="text-center font-mono text-[9px] uppercase tracking-[0.14em] text-mute">
          Chakravyuh · prototype decision-support · all processing on-device · no cloud upload
        </p>
      </footer>
    </div>
  );
}

function StatusCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: ComponentType<{ size?: number | string; className?: string }>;
  label: string;
  value: string;
  tone: 'ok' | 'muted' | 'amber' | 'alert' | 'gold';
}) {
  const tones: Record<string, string> = {
    ok: 'text-ok-400',
    muted: 'text-mute',
    amber: 'text-amber-400',
    alert: 'text-alert-400',
    gold: 'text-gold-400',
  };
  return (
    <div className="flex items-center gap-2.5 rounded-md border border-line bg-graphite-900/60 px-3 py-2.5">
      <Icon size={16} className={tones[tone]} />
      <div>
        <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-mute">{label}</p>
        <p className={cn('text-[13px] font-medium', tones[tone])}>{value}</p>
      </div>
    </div>
  );
}
