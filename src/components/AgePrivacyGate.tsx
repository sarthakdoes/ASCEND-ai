import { useState } from 'react';
import { ShieldCheck, AlertTriangle, Lock } from 'lucide-react';

interface AgePrivacyGateProps {
  onConfirm: () => void;
  onCancel?: () => void;
}

export function AgePrivacyGate({ onConfirm, onCancel }: AgePrivacyGateProps) {
  const [isAdult, setIsAdult] = useState(false);
  const [understandsLimits, setUnderstandsLimits] = useState(false);

  const ready = isAdult && understandsLimits;

  return (
    <div className="glass-panel max-w-xl w-full mx-auto p-6 md:p-7 border border-accent-blue/25">
      <div className="flex items-start gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-accent-blue/15 border border-accent-blue/30 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5 text-accent-cyan" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white tracking-tight">
            Adult Consent &amp; Responsible Analysis
          </h2>
          <p className="text-xs text-silver-400 mt-1 leading-relaxed">
            Before enabling live facial tracking or scoring, please review and confirm the local
            privacy and adult-use requirements below.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-2.5 text-xs text-silver-300 bg-obsidian/60 rounded-lg p-4 border border-white/[0.06]">
        <div className="flex items-start gap-2.5">
          <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-silver-100">100% Local Processing:</strong> Camera frames and
            uploaded media are processed directly on this computer via MediaPipe. Nothing is sent
            to external servers, and history saving is disabled unless you opt in.
          </span>
        </div>
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-silver-100">Heuristic Scope:</strong> ASCEND estimates visible
            2D geometric proportions only — never identity, race, ethnicity, gender, health,
            personality, skeletal bone structure, or human worth.
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <label className="flex items-start gap-3 cursor-pointer p-3 rounded-lg bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] transition-colors">
          <input
            type="checkbox"
            checked={isAdult}
            onChange={(e) => setIsAdult(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-blue-500"
          />
          <span className="text-xs text-silver-200 leading-relaxed">
            I confirm that I am <strong>at least 18 years old</strong> and will only analyze one
            consenting adult face at a time.
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer p-3 rounded-lg bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] transition-colors">
          <input
            type="checkbox"
            checked={understandsLimits}
            onChange={(e) => setUnderstandsLimits(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-blue-500"
          />
          <span className="text-xs text-silver-200 leading-relaxed">
            I understand that results are subjective visual-harmony estimates affected by lighting,
            lens distance, and pose — not objective judgments.
          </span>
        </label>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Go Back
          </button>
        )}
        <button type="button" disabled={!ready} onClick={onConfirm} className="btn-primary">
          Confirm &amp; Enable Analyzer
        </button>
      </div>
    </div>
  );
}
