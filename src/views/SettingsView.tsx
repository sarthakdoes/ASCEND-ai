import { ShieldCheck, Cpu, Trash2, Info } from 'lucide-react';
import type { AppSettings } from '../types/analysis';

interface SettingsViewProps {
  settings: AppSettings;
  historyCount: number;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  onClearHistory: () => void;
}

export function SettingsView({
  settings,
  historyCount,
  onUpdateSettings,
  onClearHistory,
}: SettingsViewProps) {
  return (
    <div className="p-6 xl:p-8 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-white tracking-tight">Settings &amp; Privacy</h1>
        <p className="text-xs text-silver-400 mt-1">
          All settings and opt-in history stay strictly on this computer.
        </p>
      </div>

      {/* Privacy & Data Consent */}
      <section className="glass-panel p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Privacy &amp; Data Controls</span>
        </div>

        <label className="flex items-start justify-between gap-4 p-3 rounded-lg bg-obsidian/50 border border-white/[0.06] cursor-pointer">
          <div>
            <div className="text-xs font-medium text-silver-100">Save Analysis History Locally (Opt-In)</div>
            <p className="text-[11px] text-silver-500 mt-0.5">
              When enabled, geometric scores and reports are written to your local Windows AppData folder.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.saveHistoryOptIn}
            onChange={(e) => onUpdateSettings({ saveHistoryOptIn: e.target.checked })}
            className="mt-1 w-4 h-4 accent-blue-500"
          />
        </label>

        <label className="flex items-start justify-between gap-4 p-3 rounded-lg bg-obsidian/50 border border-white/[0.06] cursor-pointer">
          <div>
            <div className="text-xs font-medium text-silver-100">Save Thumbnail Snapshot With History</div>
            <p className="text-[11px] text-silver-500 mt-0.5">
              Active reports always display a temporary in-memory snapshot for review and export. Enable this only if you want snapshots saved to disk inside History.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.saveSnapshotOptIn}
            disabled={!settings.saveHistoryOptIn}
            onChange={(e) => onUpdateSettings({ saveSnapshotOptIn: e.target.checked })}
            className="mt-1 w-4 h-4 accent-blue-500 disabled:opacity-40"
          />
        </label>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.06]">
          <div className="text-xs text-silver-400">
            Stored local sessions: <span className="font-mono text-white">{historyCount}</span>
          </div>
          <button
            type="button"
            onClick={onClearHistory}
            disabled={historyCount === 0}
            className="btn-secondary text-rose-300 border-rose-500/20 py-1.5 text-xs"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Saved History</span>
          </button>
        </div>
      </section>

      {/* Computer Vision Engine */}
      <section className="glass-panel p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Cpu className="w-4 h-4 text-accent-cyan" />
          <span>Vision &amp; Measurement Preferences</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-silver-200">Hardware Acceleration</label>
            <select
              value={settings.preferredDelegate}
              onChange={(e) =>
                onUpdateSettings({ preferredDelegate: e.target.value as 'GPU' | 'CPU' })
              }
              className="w-full bg-charcoal-850 border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-silver-100 focus:outline-none focus:border-accent-blue/50"
            >
              <option value="GPU">GPU (WebGL) with automatic CPU fallback</option>
              <option value="CPU">CPU Only (compatibility mode)</option>
            </select>
            <p className="text-[10px] text-silver-500">
              GPU acceleration keeps live tracking smooth; CPU fallback ensures universal hardware support.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-silver-200">Hairline Visibility (Upper Third)</label>
            <select
              value={settings.hairlineVisibleOverride}
              onChange={(e) =>
                onUpdateSettings({
                  hairlineVisibleOverride: e.target.value as 'auto' | 'visible' | 'covered',
                })
              }
              className="w-full bg-charcoal-850 border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-silver-100 focus:outline-none focus:border-accent-blue/50"
            >
              <option value="auto">Auto (mark upper third low-confidence proxy)</option>
              <option value="visible">Hairline clearly visible (medium confidence)</option>
              <option value="covered">Hairline covered / fringe (exclude upper third)</option>
            </select>
            <p className="text-[10px] text-silver-500">
              Prevents misleading upper-third scores when bangs, caps, or lighting obscure the hairline.
            </p>
          </div>
        </div>
      </section>

      {/* Keyboard Shortcuts & Responsible Disclaimer */}
      <section className="glass-panel p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Info className="w-4 h-4 text-accent-violet" />
          <span>Desktop Shortcuts &amp; Methodology Summary</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
          {[
            ['Ctrl+1', 'Dashboard'],
            ['Ctrl+2', 'Live Scanner'],
            ['Ctrl+3', 'Video & Photo'],
            ['Ctrl+4', 'Report'],
            ['Ctrl+5', 'Terminology'],
            ['Ctrl+6', 'History'],
            ['Ctrl+7', 'Settings'],
          ].map(([k, label]) => (
            <div key={k} className="p-2 rounded bg-obsidian/50 border border-white/[0.06] flex items-center justify-between gap-2">
              <span className="text-accent-cyan">{k}</span>
              <span className="text-silver-400 font-sans">{label}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-silver-500 leading-relaxed pt-2">
          ASCEND does not perform identity matching, facial recognition, demographic inference, or
          medical diagnosis. Confirmations of 18+ status can be reset anytime below.
        </p>
        <div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ ageConfirmed18Plus: false, privacyAcknowledged: false })
            }
            className="btn-secondary text-xs py-1.5"
          >
            Reset 18+ Consent Gate
          </button>
        </div>
      </section>
    </div>
  );
}
