interface StatusPillProps {
  label: string;
  value: string;
  tone?: 'good' | 'warn' | 'bad' | 'neutral' | 'info';
}

const TONE_MAP: Record<NonNullable<StatusPillProps['tone']>, string> = {
  good: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  bad: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  info: 'border-accent-blue/30 bg-accent-blue/10 text-accent-cyan',
  neutral: 'border-white/[0.08] bg-white/[0.03] text-silver-300',
};

const DOT_MAP: Record<NonNullable<StatusPillProps['tone']>, string> = {
  good: 'bg-emerald-400',
  warn: 'bg-amber-400',
  bad: 'bg-rose-400',
  info: 'bg-accent-cyan',
  neutral: 'bg-silver-500',
};

export function StatusPill({ label, value, tone = 'neutral' }: StatusPillProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-[11px] ${TONE_MAP[tone]}`}
    >
      <span className="flex items-center gap-1.5 text-silver-400">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_MAP[tone]}`} />
        <span>{label}</span>
      </span>
      <span className="font-mono font-medium uppercase tracking-wide">{value}</span>
    </div>
  );
}
