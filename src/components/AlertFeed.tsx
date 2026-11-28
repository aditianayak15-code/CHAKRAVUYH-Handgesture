import { Activity, CheckCircle2, XCircle } from 'lucide-react';
import type { AlertRecord, AlertStatus } from '@/lib/types';
import { Button, Chip, Panel, cn } from './ui';

const LEVEL_TONE: Record<string, 'amber' | 'alert' | 'muted'> = {
  low: 'muted',
  medium: 'amber',
  high: 'alert',
};

const LEVEL_DOT: Record<string, string> = {
  low: 'bg-mute',
  medium: 'bg-amber-400',
  high: 'bg-alert-400',
};

const STATUS_LABEL: Record<AlertStatus, string> = {
  active: 'active',
  acknowledged: 'acknowledged',
  dismissed: 'dismissed',
};

export interface AlertFeedProps {
  alerts: AlertRecord[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onAcknowledge: (id: number) => void;
  onDismiss: (id: number) => void;
}

export function AlertFeed({ alerts, selectedId, onSelect, onAcknowledge, onDismiss }: AlertFeedProps) {
  const active = alerts.filter((a) => a.status === 'active');
  const resolved = alerts.filter((a) => a.status !== 'active');

  return (
    <Panel
      eyebrow="Alert engine"
      title="Event queue"
      subtitle="Explainable rule outputs with Low / Medium / High levels"
      actions={<Chip tone={active.length ? 'alert' : 'ok'} dot>{active.length} active</Chip>}
    >
      {alerts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Activity size={28} className="text-ok-400" />
          <p className="text-[12px] text-mute">No alerts. The feed is being monitored.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {active.length > 0 && (
            <div className="space-y-2">
              {active.map((alert) => (
                <AlertRow
                  key={alert.id}
                  alert={alert}
                  selected={alert.id === selectedId}
                  onSelect={onSelect}
                  onAcknowledge={onAcknowledge}
                  onDismiss={onDismiss}
                />
              ))}
            </div>
          )}

          {resolved.length > 0 && (
            <div>
              <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.14em] text-mute">
                resolved · {resolved.length}
              </p>
              <div className="space-y-2">
                {resolved.slice(0, 6).map((alert) => (
                  <AlertRow
                    key={alert.id}
                    alert={alert}
                    selected={false}
                    onSelect={onSelect}
                    onAcknowledge={onAcknowledge}
                    onDismiss={onDismiss}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function AlertRow({
  alert,
  selected,
  onSelect,
  onAcknowledge,
  onDismiss,
}: {
  alert: AlertRecord;
  selected: boolean;
  onSelect: (id: number) => void;
  onAcknowledge: (id: number) => void;
  onDismiss: (id: number) => void;
}) {
  const isActive = alert.status === 'active';
  return (
    <div
      onClick={() => onSelect(alert.id)}
      className={cn(
        'slide-in cursor-pointer rounded-[4px] border px-3 py-2.5 transition-colors',
        isActive
          ? selected
            ? 'border-copper-400/50 bg-copper-400/5'
            : 'border-line bg-graphite-800/40 hover:border-line/80'
          : 'border-line/40 bg-graphite-900/30 opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={cn('mt-1 h-2 w-2 shrink-0 rounded-full', LEVEL_DOT[alert.level], isActive && alert.level === 'high' && 'blink')} />
          <div>
            <p className={cn('text-[12.5px] font-medium', isActive ? 'text-ink' : 'text-mute')}>
              {alert.level === 'high' ? 'High' : alert.level === 'medium' ? 'Medium' : 'Low'} · {alert.rule}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-mute">{alert.reason}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Chip tone={LEVEL_TONE[alert.level]}>{alert.level}</Chip>
          <span className="font-mono text-[8.5px] text-mute">{alert.at}</span>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-mute">
          <span>{alert.zone}</span>
          <span className="text-line">·</span>
          <span>{alert.camera}</span>
          {alert.track_id && (
            <>
              <span className="text-line">·</span>
              <span>{alert.track_id}</span>
            </>
          )}
          <span className="text-line">·</span>
          <span>{STATUS_LABEL[alert.status]}</span>
        </div>
        {isActive && (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              icon={CheckCircle2}
              onClick={() => onAcknowledge(alert.id)}
            >
              Ack
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={XCircle}
              onClick={() => onDismiss(alert.id)}
            >
              Dismiss
            </Button>
          </div>
        )}
        {!isActive && (
          <span className="flex items-center gap-1 font-mono text-[9px] text-mute">
            {alert.status === 'acknowledged' ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
            {STATUS_LABEL[alert.status]}
          </span>
        )}
      </div>
    </div>
  );
}

