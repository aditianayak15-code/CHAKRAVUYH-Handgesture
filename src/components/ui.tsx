import type { ComponentType, ReactNode } from 'react';
import { cn } from './cn';

export { cn };

type IconType = ComponentType<{ size?: number | string; className?: string }>;

export function Panel({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-md border border-line bg-graphite-900/60 backdrop-blur', className)}>
      <header className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3">
        <div>
          {eyebrow && (
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-copper-400">{eyebrow}</p>
          )}
          <h3 className="mt-0.5 text-[15px] font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11.5px] leading-relaxed text-mute">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Chip({
  children,
  tone = 'muted',
  dot,
  className,
}: {
  children: ReactNode;
  tone?: 'ok' | 'muted' | 'amber' | 'alert' | 'gold';
  dot?: boolean;
  className?: string;
}) {
  const tones: Record<string, string> = {
    ok: 'border-ok-500/40 bg-ok-500/10 text-ok-400',
    muted: 'border-line bg-graphite-800 text-mute',
    amber: 'border-amber-500/40 bg-amber-500/10 text-amber-400',
    alert: 'border-alert-500/40 bg-alert-500/10 text-alert-400',
    gold: 'border-gold-500/40 bg-gold-500/10 text-gold-400',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]',
        tones[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Meter({ value, tone = 'gold' }: { value: number; tone?: 'ok' | 'gold' | 'alert' }) {
  const tones: Record<string, string> = {
    ok: 'bg-ok-400',
    gold: 'bg-gold-400',
    alert: 'bg-alert-400',
  };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-graphite-800">
      <div
        className={cn('h-full rounded-full transition-all duration-300', tones[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  icon: Icon,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md';
  icon?: IconType;
  className?: string;
}) {
  const variants: Record<string, string> = {
    default: 'border border-line bg-graphite-800 text-ink hover:bg-graphite-700',
    outline: 'border border-line bg-transparent text-mute hover:border-copper-400/50 hover:text-ink',
    ghost: 'border border-transparent bg-transparent text-mute hover:bg-graphite-800 hover:text-ink',
    danger: 'border border-alert-500/40 bg-alert-500/10 text-alert-400 hover:bg-alert-500/20',
    gold: 'border border-gold-500/40 bg-gold-500/10 text-gold-400 hover:bg-gold-500/20',
  };
  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-1 text-[11px]',
    md: 'px-3.5 py-1.5 text-[12.5px]',
  };
  return (
    <button
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] font-medium transition-colors',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {Icon && <Icon size={size === 'sm' ? 13 : 15} />}
      {children}
    </button>
  );
}
