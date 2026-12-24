import { ScanFace, Film, BookOpen, ArrowRight, ShieldCheck, Layers, Sparkles, Clock } from 'lucide-react';
import { motion } from 'framer-motion';
import type { AnalysisReport, AppRoute, SavedSessionMeta } from '../types/analysis';
import { getCommunityTier } from '../engine/scoring';
import { ScoreRing } from '../components/ScoreRing';

interface DashboardViewProps {
  latestReport: AnalysisReport | null;
  history: SavedSessionMeta[];
  historyOptIn: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenSession: (session: SavedSessionMeta) => void;
}

const FEATURES = [
  { label: 'Symmetry', weight: '15%', desc: '14 bilateral midline pairs' },
  { label: 'Eye Area', weight: '15%', desc: 'Tilt, W:H, ICD, IPD, brow gap' },
  { label: 'Jawline & Chin', weight: '15%', desc: 'Lower third & contour balance' },
  { label: 'Facial Thirds', weight: '10%', desc: 'Vertical harmony ratios' },
  { label: 'Facial Fifths', weight: '10%', desc: 'Horizontal eye-width spacing' },
  { label: 'Midface', weight: '10%', desc: 'Midface ratio & fWHR' },
  { label: 'Cheekbones', weight: '10%', desc: 'Bizygomatic taper balance' },
  { label: 'Nose', weight: '10%', desc: 'Alar width & lip balance' },
  { label: 'Harmony', weight: '5%', desc: 'Lip-philtrum & cohesion' },
];

export function DashboardView({
  latestReport,
  history,
  historyOptIn,
  onNavigate,
  onOpenSession,
}: DashboardViewProps) {
  return (
    <div className="p-6 xl:p-8 max-w-6xl mx-auto space-y-6">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass-panel p-6 xl:p-8 relative overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 bg-grid-subtle bg-grid opacity-60" />
        <div className="pointer-events-none absolute -top-24 -right-16 w-80 h-80 rounded-full bg-accent-blue/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-accent-violet/12 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10px] font-mono tracking-[0.14em] text-accent-cyan uppercase">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>Offline Biometric Geometry Engine</span>
            </div>
            <h1 className="text-3xl xl:text-4xl font-semibold text-white tracking-tight mt-3">
              Understand Your Features.{' '}
              <span className="bg-gradient-to-r from-accent-cyan via-accent-blue to-accent-violet bg-clip-text text-transparent">
                Refine Your Potential.
              </span>
            </h1>
            <p className="text-sm text-silver-400 mt-3 leading-relaxed max-w-xl">
              ASCEND runs MediaPipe 478-point facial landmark tracking entirely locally on your PC to
              measure symmetry, facial proportions, eye-area geometry, and visual harmony — paired
              with practical grooming, styling, and photography guidance.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-6">
              <button type="button" onClick={() => onNavigate('scanner')} className="btn-primary px-5">
                <ScanFace className="w-4 h-4" />
                <span>Start Live Analysis</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => onNavigate('video')} className="btn-secondary">
                <Film className="w-4 h-4 text-accent-cyan" />
                <span>Import Video / Photo</span>
              </button>
              <button type="button" onClick={() => onNavigate('terminology')} className="btn-ghost">
                <BookOpen className="w-4 h-4" />
                <span>Terminology Library</span>
              </button>
            </div>
          </div>

          <div className="glass-card p-5 flex flex-col items-center justify-center min-w-[230px] border border-white/[0.08]">
            <ScoreRing
              score={latestReport?.scores.ascendScore ?? null}
              size={156}
              label="LATEST ASCEND"
              sublabel={
                latestReport
                  ? `${latestReport.scores.confidenceScore}% conf. • ${latestReport.framesAnalyzed}f`
                  : 'NO SCAN YET'
              }
            />
            {latestReport && (() => {
              const tier = latestReport.scores.communityTier ?? getCommunityTier(latestReport.scores.ascendScore);
              return tier ? (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent-blue/15 border border-accent-blue/35 text-[10px]">
                  <span className="font-semibold text-white">{tier.shortLabel}</span>
                  <span className="font-mono text-accent-cyan">{tier.pslApprox}</span>
                </div>
              ) : null;
            })()}
            <div className="mt-3 flex items-center gap-2">
              {latestReport ? (
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="text-xs font-medium text-accent-cyan hover:text-white transition-colors inline-flex items-center gap-1"
                >
                  <span>Open Full Report</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="text-[11px] text-silver-500">Complete a scan to populate</span>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Feature Weight Overview + Opt-In Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 glass-panel p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-accent-cyan" />
              <h2 className="text-sm font-semibold text-white">Scoring Architecture (9 Heuristic Zones)</h2>
            </div>
            <span className="text-[10px] font-mono text-silver-500 uppercase">Total = 100%</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {FEATURES.map((f) => (
              <div
                key={f.label}
                className="glass-card p-3 hover:border-white/[0.12] transition-colors flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-silver-100">{f.label}</span>
                  <span className="text-[11px] font-mono text-accent-cyan">{f.weight}</span>
                </div>
                <p className="text-[11px] text-silver-500 mt-1.5">{f.desc}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-silver-500 mt-3">
            Heuristic rubric weights are transparent starting estimates — not scientifically validated
            attractiveness formulas or measures of human worth.
          </p>
        </section>

        <section className="lg:col-span-4 glass-panel p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-accent-violet" />
                <h2 className="text-sm font-semibold text-white">Recent Sessions</h2>
              </div>
              {historyOptIn && history.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-[11px] text-accent-cyan hover:underline"
                >
                  View all
                </button>
              )}
            </div>

            {!historyOptIn ? (
              <div className="p-4 rounded-lg bg-obsidian/50 border border-white/[0.06] text-xs text-silver-400 space-y-2">
                <p className="font-medium text-silver-200">Local history is off by default.</p>
                <p className="leading-relaxed text-silver-500">
                  ASCEND never stores scan results without explicit opt-in consent. You can enable
                  local-only history anytime in Settings.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-accent-cyan hover:text-white text-[11px] font-medium"
                >
                  Configure privacy controls →
                </button>
              </div>
            ) : history.length === 0 ? (
              <div className="p-4 rounded-lg bg-obsidian/50 border border-white/[0.06] text-xs text-silver-500">
                No saved analyses yet. Completed live or video scans will appear here locally.
              </div>
            ) : (
              <div className="space-y-2">
                {history.slice(0, 4).map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onOpenSession(session)}
                    className="w-full text-left p-2.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-silver-100 truncate">
                        {session.sourceLabel}
                      </div>
                      <div className="text-[10px] font-mono text-silver-500 mt-0.5">
                        {new Date(session.createdAt).toLocaleDateString()} • {session.framesAnalyzed} frames
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-semibold font-mono text-accent-cyan tabular-nums">
                        {session.ascendScore !== null ? session.ascendScore.toFixed(1) : '—'}
                      </div>
                      <div className="text-[9px] text-silver-500">/10</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-silver-400">
              <Sparkles className="w-3.5 h-3.5 text-accent-violet" />
              <span>30+ anatomy &amp; slang entries</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('terminology')}
              className="text-accent-cyan hover:text-white font-medium"
            >
              Browse
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
