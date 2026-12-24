import { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, ShieldCheck } from 'lucide-react';

interface TitleBarProps {
  delegateLabel?: string;
}

export function TitleBar({ delegateLabel }: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);
  const isDesktop = Boolean(window.ascendAPI?.isDesktop);

  useEffect(() => {
    if (!window.ascendAPI) return;
    window.ascendAPI.windowControls.isMaximized().then(setMaximized).catch(() => {});
    return window.ascendAPI.windowControls.onMaximizedChange(setMaximized);
  }, []);

  return (
    <header className="h-10 shrink-0 flex items-center justify-between bg-obsidian/95 border-b border-white/[0.06] drag-region px-3 select-none z-40">
      <div className="flex items-center gap-2.5 no-drag">
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-accent-cyan via-accent-blue to-accent-violet flex items-center justify-center shadow-glowBlue">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none">
            <path d="M5 18L12 4L19 18" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8.5 14L12 11.4L15.5 14" stroke="#e0f2fe" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <span className="text-[12px] font-semibold tracking-[0.22em] text-silver-100">ASCEND</span>
        <span className="text-[10px] tracking-[0.14em] text-silver-500 uppercase hidden sm:inline">
          Biometric Harmony Studio
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-1.5 text-[10px] font-mono text-silver-400 bg-white/[0.03] border border-white/[0.06] rounded-full px-2.5 py-0.5">
          <ShieldCheck className="w-3 h-3 text-emerald-400" />
          <span>LOCAL PROCESSING</span>
          {delegateLabel && delegateLabel !== 'unknown' && (
            <>
              <span className="text-silver-600">•</span>
              <span className="text-accent-cyan">{delegateLabel}</span>
            </>
          )}
        </div>

        {isDesktop && (
          <div className="flex items-center no-drag -mr-1">
            <button
              type="button"
              onClick={() => window.ascendAPI?.windowControls.minimize()}
              className="w-10 h-10 flex items-center justify-center text-silver-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title="Minimize"
              aria-label="Minimize window"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.ascendAPI?.windowControls.toggleMaximize()}
              className="w-10 h-10 flex items-center justify-center text-silver-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title={maximized ? 'Restore' : 'Maximize'}
              aria-label={maximized ? 'Restore window' : 'Maximize window'}
            >
              {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => window.ascendAPI?.windowControls.close()}
              className="w-10 h-10 flex items-center justify-center text-silver-400 hover:text-white hover:bg-rose-600/80 transition-colors"
              title="Close"
              aria-label="Close window"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
