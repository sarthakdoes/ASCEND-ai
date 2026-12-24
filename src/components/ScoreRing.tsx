interface ScoreRingProps {
  score: number | null;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  suppressed?: boolean;
}

export function ScoreRing({
  score,
  size = 168,
  strokeWidth = 10,
  label = 'ASCEND SCORE',
  sublabel,
  suppressed = false,
}: ScoreRingProps) {
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = score !== null && !suppressed ? Math.max(0, Math.min(10, score)) : 0;
  const progress = clamped / 10;
  const dashOffset = circumference * (1 - progress);
  const gradId = `ascend-ring-${size}`;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={score !== null && !suppressed ? `url(#${gradId})` : 'rgba(148,163,184,0.18)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-[9px] font-mono tracking-[0.18em] text-silver-500 uppercase">
          {label}
        </span>
        <div className="flex items-baseline gap-1 mt-1 leading-none">
          <span
            className={`font-semibold tracking-tight tabular-nums ${
              score !== null && !suppressed
                ? size >= 150
                  ? 'text-4xl text-white'
                  : 'text-2xl text-white'
                : size >= 150
                  ? 'text-2xl text-silver-500 font-mono'
                  : 'text-xl text-silver-500 font-mono'
            }`}
          >
            {score !== null && !suppressed ? score.toFixed(1) : '--'}
          </span>
          <span className="text-xs font-mono text-silver-500">/10</span>
        </div>
        {sublabel && (
          <span className="text-[10px] font-mono text-accent-cyan mt-0.5">{sublabel}</span>
        )}
      </div>
    </div>
  );
}
