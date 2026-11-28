import { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Keyboard, ShieldAlert, TriangleAlert } from 'lucide-react';

import type { AlertRecord, GestureFrameResult } from '@/lib/types';
import { DISCLAIMER, VOCABULARY } from '@/lib/gesture';
import { Button, Chip, Meter, Panel, cn } from './ui';

export interface LogEntry {
  id: number;
  gesture: string;
  label: string;
  action: string;
  at: string;
  result: string;
  ok: boolean;
}

export interface GestureConsoleProps {
  result: GestureFrameResult | null;
  selectedAlertId: number | null;
  alerts: AlertRecord[];
  onAcknowledge: (id: number) => void;
  onDismiss: (id: number) => void;
  onEmergency: () => void;
  onAssistance: () => void;
  onPauseToggle: () => void;
  paused: boolean;
}

const IMPACT_TONE = { low: 'muted', medium: 'amber', high: 'alert' } as const;

export function GestureConsole({
  result,
  selectedAlertId,
  alerts,
  onAcknowledge,
  onDismiss,
  onEmergency,
  onAssistance,
  onPauseToggle,
  paused,
}: GestureConsoleProps) {
  const [log, setLog] = useState<LogEntry[]>([]);
  const counter = useRef(0);
  const lastFired = useRef<string>('');
  const lastFiredAt = useRef(0);

  const pushLog = useCallback((entry: Omit<LogEntry, 'id' | 'at'>) => {
    counter.current += 1;
    const row: LogEntry = {
      ...entry,
      id: counter.current,
      at: new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
    setLog((current) => [row, ...current].slice(0, 10));
  }, []);

  const execute = useCallback(
    (action: string, gesture: string, label: string) => {
      if (action === 'none' || action === 'hold_pause') return;

      // debounce: same gesture within 2.6s is dropped
      const now = performance.now();
      if (gesture === lastFired.current && now - lastFiredAt.current < 2600) return;

      if (action === 'operator_emergency') {
        if (!window.confirm('Raise the operator emergency signal? This creates a high-priority record.')) {
          pushLog({ gesture, label, action, result: 'cancelled by operator', ok: false });
          return;
        }
        lastFired.current = gesture;
        lastFiredAt.current = now;
        onEmergency();
        pushLog({ gesture, label, action, result: 'emergency recorded', ok: true });
        return;
      }

      if (action === 'request_assistance') {
        if (!window.confirm('Request assistance? Administrators will be notified.')) {
          pushLog({ gesture, label, action, result: 'cancelled', ok: false });
          return;
        }
        lastFired.current = gesture;
        lastFiredAt.current = now;
        onAssistance();
        pushLog({ gesture, label, action, result: 'attention requested', ok: true });
        return;
      }

      if (['acknowledge_alert', 'confirm_event', 'dismiss_alert'].includes(action)) {
        const target = alerts.find((a) => a.id === selectedAlertId && a.status === 'active');
        if (!target) {
          pushLog({ gesture, label, action, result: 'no active alert selected', ok: false });
          return;
        }
        if (action === 'dismiss_alert' && !window.confirm('Reject this alert? The record stays in history.')) {
          pushLog({ gesture, label, action, result: 'cancelled by operator', ok: false });
          return;
        }
        lastFired.current = gesture;
        lastFiredAt.current = now;
        if (action === 'dismiss_alert') onDismiss(target.id);
        else onAcknowledge(target.id);
        pushLog({
          gesture,
          label,
          action,
          result: `${action} · alert #${target.id}`,
          ok: true,
        });
        return;
      }

      // navigation-style actions — just log
      lastFired.current = gesture;
      lastFiredAt.current = now;
      pushLog({ gesture, label, action, result: 'console action', ok: true });
    },
    [alerts, selectedAlertId, onAcknowledge, onDismiss, onEmergency, onAssistance, pushLog],
  );

  // fire when a stable gesture arrives
  useEffect(() => {
    if (result?.stable && result.gesture !== 'unknown') {
      execute(result.action, result.gesture, result.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.stable, result?.gesture]);

  const hand = result?.hands[0];
  const stable = result?.stable ?? false;

  return (
    <div className="space-y-4">
      <Panel
        eyebrow="Gesture recognition"
        title="Local hand-shape classifier"
        subtitle="Frames are classified on this machine; nothing is uploaded to a cloud service."
        actions={
          <div className="flex items-center gap-1.5">
            <Chip tone={stable ? 'ok' : result ? 'muted' : 'muted'} dot>
              {result ? (stable ? 'tracking' : 'watching') : 'camera off'}
            </Chip>
            <Button size="sm" variant="ghost" onClick={onPauseToggle}>
              {paused ? 'Resume' : 'Pause'}
            </Button>
          </div>
        }
      >
        <div className="rounded-[4px] border border-line bg-black/25 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-full border',
                  stable ? 'border-gold-500/50 bg-gold-500/10 text-gold-400' : 'border-line text-mute',
                )}
              >
                <Hand size={16} />
              </span>
              <div>
                <p className="text-[15px] font-medium text-ink">{hand ? hand.label : 'No hand in frame'}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-mute">
                  {hand
                    ? `${hand.fingers} digits · ${hand.valleys} valleys · solidity ${hand.measurements.solidity.toFixed(2)} · reach ${hand.measurements.reach.toFixed(2)}`
                    : 'Show a hand clearly to the camera'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-mono text-[18px] leading-none text-gold-400">
                {hand ? `${Math.round(hand.confidence * 100)}%` : '—'}
              </p>
              <p className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.14em] text-mute">confidence</p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-mute">
              <span>temporal confirmation</span>
              <span>
                {result?.frames_seen ?? 0}/4 frames ·{' '}
                {stable ? 'stable' : result?.rejected ? 'unstable' : 'collecting'}
              </span>
            </div>
            <Meter value={(result?.progress ?? 0) * 100} tone={stable ? 'ok' : 'gold'} />
          </div>

          {hand ? (
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-mute">
              <span>direction · {hand.direction}</span>
              <span>impact · {hand.impact}</span>
              <span>action · {hand.action}</span>
              <span>latency · live</span>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={Keyboard} onClick={() => {
            const target = alerts.find((a) => a.id === selectedAlertId && a.status === 'active');
            if (target) { onAcknowledge(target.id); pushLog({ gesture: 'open_palm', label: 'Keyboard acknowledge', action: 'acknowledge_alert', result: `acknowledge_alert · alert #${target.id}`, ok: true }); }
            else pushLog({ gesture: 'open_palm', label: 'Keyboard acknowledge', action: 'acknowledge_alert', result: 'no active alert selected', ok: false });
          }}>
            Acknowledge selected
          </Button>
          <Button size="sm" variant="outline" icon={Keyboard} onClick={() => {
            const target = alerts.find((a) => a.id === selectedAlertId && a.status === 'active');
            if (target && window.confirm('Reject this alert?')) { onDismiss(target.id); pushLog({ gesture: 'thumbs_down', label: 'Keyboard dismiss', action: 'dismiss_alert', result: `dismiss_alert · alert #${target.id}`, ok: true }); }
            else pushLog({ gesture: 'thumbs_down', label: 'Keyboard dismiss', action: 'dismiss_alert', result: 'no active alert selected', ok: false });
          }}>
            Dismiss selected
          </Button>
          <Button size="sm" variant="outline" icon={ShieldAlert} onClick={() => { onAssistance(); pushLog({ gesture: 'both_hands_raised', label: 'Keyboard assist', action: 'request_assistance', result: 'attention requested', ok: true }); }}>
            Request assist
          </Button>
          <Button size="sm" variant="danger" icon={TriangleAlert} onClick={() => { if (window.confirm('Raise the operator emergency signal?')) { onEmergency(); pushLog({ gesture: 'emergency', label: 'Keyboard emergency', action: 'operator_emergency', result: 'emergency recorded', ok: true }); } }}>
            Emergency
          </Button>
        </div>

        <p className="mt-3 text-[10.5px] leading-relaxed text-mute">{DISCLAIMER}</p>
      </Panel>

      <Panel eyebrow="Action log" title="Recognised gestures" subtitle="Only stable, debounced gestures reach this list">
        {log.length ? (
          <ul>
            {log.map((entry) => (
              <li key={entry.id} className="slide-in border-b border-line/60 py-2 last:border-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={cn('text-[11.5px]', entry.ok ? 'text-ink' : 'text-amber-400')}>{entry.label}</p>
                  <p className="shrink-0 font-mono text-[9px] text-mute">{entry.at}</p>
                </div>
                <p className="mt-0.5 truncate font-mono text-[9px] uppercase tracking-[0.1em] text-mute">
                  {entry.action} · {entry.result}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-[11.5px] leading-relaxed text-mute">
            No gesture has been confirmed yet. Hold a pose for four consecutive frames; repeated triggers are
            debounced for 2.6 seconds.
          </p>
        )}
      </Panel>

      <Panel eyebrow="Vocabulary" title="Configured mappings" subtitle={`${VOCABULARY.length} gestures · validate with the intended operators`}>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {VOCABULARY.filter((v) => v.key !== 'unknown').map((item) => (
            <div key={item.key} className="flex items-center gap-2 rounded-[4px] border border-line px-2.5 py-1.5">
              <span className="text-[11px] text-ink">{item.label}</span>
              <Chip className="ml-auto" tone={IMPACT_TONE[item.impact]}>
                {item.impact}
              </Chip>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
