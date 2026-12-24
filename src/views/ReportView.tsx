import { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Award,
  Sparkles,
  AlertTriangle,
  ScanFace,
  Film,
  Info,
  CheckCircle2,
  BookmarkCheck,
  Loader2,
  User,
  X,
} from 'lucide-react';
import type { AnalysisReport, AppRoute, RecommendationItem } from '../types/analysis';
import { COMMUNITY_TIER_SCALE, getCommunityTier } from '../engine/scoring';
import { buildPrintableReportHtml, renderReportImageDataUrl } from '../engine/reportExport';
import { ScoreRing } from '../components/ScoreRing';
import { InteractiveFaceDiagram } from '../components/InteractiveFaceDiagram';
import { FacialProportionCharts } from '../components/FacialProportionCharts';

interface ReportViewProps {
  report: AnalysisReport | null;
  historyOptIn: boolean;
  onNavigate: (route: AppRoute) => void;
  onSaveToHistory: (report: AnalysisReport) => Promise<boolean>;
}

const REC_LABELS: Record<RecommendationItem['category'], string> = {
  grooming: '1. Grooming',
  skincare: '2. Skincare',
  styling: '3. Styling',
  photography: '4. Photography & Presentation',
  professional: '5. Professional Advice',
};

export function ReportView({
  report,
  historyOptIn,
  onNavigate,
  onSaveToHistory,
}: ReportViewProps) {
  const [tab, setTab] = useState<'overview' | 'diagram' | 'metrics' | 'recommendations'>('overview');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'png' | 'jpeg' | null>(null);
  const [zoomSnapshot, setZoomSnapshot] = useState(false);

  if (!report) {
    return (
      <div className="p-8 h-full flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center mb-4">
          <Info className="w-7 h-7 text-silver-500" />
        </div>
        <h2 className="text-lg font-semibold text-white">No Analysis Report Yet</h2>
        <p className="text-xs text-silver-400 mt-1.5 max-w-md">
          Run a live webcam scan or import a video/photo to generate your geometric facial harmony
          breakdown, interactive diagram, and personalized presentation guide.
        </p>
        <div className="flex items-center gap-3 mt-5">
          <button type="button" onClick={() => onNavigate('scanner')} className="btn-primary">
            <ScanFace className="w-4 h-4" />
            <span>Start Live Scan</span>
          </button>
          <button type="button" onClick={() => onNavigate('video')} className="btn-secondary">
            <Film className="w-4 h-4" />
            <span>Import Media</span>
          </button>
        </div>
      </div>
    );
  }

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 4500);
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const html = buildPrintableReportHtml(report);
      const filename = `ascend-report-${report.id}.pdf`;
      if (window.ascendAPI) {
        const res = await window.ascendAPI.dialogs.savePdfExport(filename, html);
        if (res.saved) showNotice(`Exported PDF to ${res.path}`);
        else if (res.error) showNotice(`PDF export failed: ${res.error}`);
      } else {
        const w = window.open('', '_blank', 'width=900,height=1100');
        if (w) {
          w.document.open();
          w.document.write(html);
          w.document.close();
          w.focus();
          w.print();
          showNotice('Opened print preview for PDF export.');
        }
      }
    } catch (err) {
      showNotice(err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportImage = async (format: 'png' | 'jpeg') => {
    setExporting(format);
    try {
      const dataUrl = await renderReportImageDataUrl(report, format);
      const ext = format === 'png' ? 'png' : 'jpg';
      const filename = `ascend-report-${report.id}.${ext}`;
      if (window.ascendAPI) {
        const res = await window.ascendAPI.dialogs.saveImageExport(filename, dataUrl, format);
        if (res.saved) showNotice(`Exported ${ext.toUpperCase()} to ${res.path}`);
        else if (res.error) showNotice(`${ext.toUpperCase()} export failed: ${res.error}`);
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        a.click();
        showNotice(`Report downloaded as ${ext.toUpperCase()}.`);
      }
    } catch (err) {
      showNotice(
        err instanceof Error ? `Image export failed: ${err.message}` : 'Image export failed.'
      );
    } finally {
      setExporting(null);
    }
  };

  const handleSave = async () => {
    const ok = await onSaveToHistory(report);
    showNotice(
      ok
        ? 'Saved locally to your opt-in History.'
        : 'Enable opt-in history in Settings to save sessions locally.'
    );
  };

  const groupedRecs = (
    ['grooming', 'skincare', 'styling', 'photography', 'professional'] as RecommendationItem['category'][]
  ).map((cat) => ({
    cat,
    label: REC_LABELS[cat],
    items: report.recommendations.filter((r) => r.category === cat),
  }));

  const activeTier = report.scores.communityTier ?? getCommunityTier(report.scores.ascendScore);

  return (
    <div className="p-6 xl:p-8 max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono tracking-[0.16em] text-accent-cyan uppercase">
            Analysis Report • {report.source.replace('-', ' ')}
          </div>
          <h1 className="text-2xl font-semibold text-white tracking-tight mt-0.5">
            {report.sourceLabel}
          </h1>
          <p className="text-[11px] font-mono text-silver-500 mt-1">
            {new Date(report.createdAt).toLocaleString()} • {report.framesAnalyzed} valid frame(s) •{' '}
            {report.framesRejected} excluded • Engine: {report.delegateUsed}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleSave} className="btn-secondary">
            <BookmarkCheck className={`w-4 h-4 ${historyOptIn ? 'text-emerald-400' : 'text-silver-500'}`} />
            <span>Save to History</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting !== null}
            className="btn-primary py-2.5"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportImage('png')}
            disabled={exporting !== null}
            className="btn-secondary"
          >
            {exporting === 'png' ? (
              <Loader2 className="w-4 h-4 animate-spin text-accent-cyan" />
            ) : (
              <ImageIcon className="w-4 h-4 text-accent-cyan" />
            )}
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportImage('jpeg')}
            disabled={exporting !== null}
            className="btn-secondary"
          >
            {exporting === 'jpeg' ? (
              <Loader2 className="w-4 h-4 animate-spin text-accent-violet" />
            ) : (
              <ImageIcon className="w-4 h-4 text-accent-violet" />
            )}
            <span>JPG</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Overall Score Strip */}
      <section className="glass-panel p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 flex flex-wrap sm:flex-nowrap items-center gap-5">
          {report.snapshotDataUrl ? (
            <button
              type="button"
              onClick={() => setZoomSnapshot(true)}
              className="group relative w-[116px] h-[142px] shrink-0 rounded-xl overflow-hidden border border-accent-blue/35 bg-obsidian shadow-glowBlue focus:outline-none"
              title="Click to inspect snapshot"
            >
              <img
                src={report.snapshotDataUrl}
                alt="Analyzed face snapshot"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-obsidian/90 via-obsidian/50 to-transparent py-1.5 text-[9px] font-mono tracking-[0.14em] text-silver-200 text-center uppercase">
                Snapshot
              </span>
            </button>
          ) : (
            <div className="w-[116px] h-[142px] shrink-0 rounded-xl border border-dashed border-white/[0.12] bg-obsidian/60 flex flex-col items-center justify-center gap-1.5 text-center px-2">
              <User className="w-6 h-6 text-silver-600" />
              <span className="text-[9px] font-mono uppercase text-silver-500 leading-tight">
                No Snapshot
              </span>
            </div>
          )}

          <ScoreRing
            score={report.scores.ascendScore}
            size={152}
            label="ASCEND SCORE"
            sublabel={
              report.scores.ascendPercent !== null ? `${report.scores.ascendPercent}% HARMONY` : undefined
            }
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-card p-3">
              <div className="text-[10px] font-mono text-silver-500 uppercase">Harmony</div>
              <div className="text-xl font-semibold text-white tabular-nums mt-0.5">
                {report.scores.harmonyScore?.toFixed(1) ?? '—'}
                <span className="text-[11px] font-mono text-silver-500"> /10</span>
              </div>
            </div>
            <div className="glass-card p-3">
              <div className="text-[10px] font-mono text-silver-500 uppercase">Symmetry</div>
              <div className="text-xl font-semibold text-white tabular-nums mt-0.5">
                {report.scores.symmetryScore?.toFixed(1) ?? '—'}
                <span className="text-[11px] font-mono text-silver-500"> /10</span>
              </div>
            </div>
            <div className="glass-card p-3">
              <div className="text-[10px] font-mono text-silver-500 uppercase">Confidence</div>
              <div className="text-xl font-semibold text-accent-cyan tabular-nums mt-0.5">
                {report.scores.confidenceScore}%
              </div>
              <div className="text-[9px] font-mono uppercase text-silver-500">{report.scores.confidenceLevel}</div>
            </div>
            <div className="glass-card p-3">
              <div className="text-[10px] font-mono text-silver-500 uppercase">Coverage</div>
              <div className="text-xl font-semibold text-silver-100 tabular-nums mt-0.5">
                {report.scores.effectiveWeightCoverage}%
              </div>
              <div className="text-[9px] font-mono text-silver-500">weights active</div>
            </div>
          </div>

          <p className="text-[11px] text-silver-400 leading-relaxed border-l-2 border-accent-blue/50 pl-3">
            {report.scores.disclaimer}
          </p>
        </div>

        {/* Informal Community Rating Scale (PSL / Slang Equivalents) */}
        {activeTier && (
          <div className="md:col-span-12 pt-4 border-t border-white/[0.06] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[10px] font-mono tracking-[0.14em] text-silver-500 uppercase">
                  Community Tier (PSL Slang Equivalent)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-accent-blue/20 to-accent-violet/20 border border-accent-blue/40 text-xs font-semibold text-white">
                  <span>{activeTier.label}</span>
                  <span className="text-[10px] font-mono text-accent-cyan font-normal">
                    {activeTier.pslApprox}
                  </span>
                </span>
              </div>
              <span className="text-[10px] text-silver-500">
                Informal internet jargon — not a validated scientific standard
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {COMMUNITY_TIER_SCALE.map((tier) => {
                const isCurrent = tier.code === activeTier.code;
                return (
                  <div
                    key={tier.code}
                    title={`${tier.label} (${tier.minScore.toFixed(1)}–${tier.maxScore.toFixed(1)} /10 • ${tier.pslApprox})`}
                    className={`rounded-lg px-2 py-2 border text-center transition-all ${
                      isCurrent
                        ? 'bg-gradient-to-b from-accent-blue/25 to-accent-violet/20 border-accent-cyan/60 shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                        : 'bg-obsidian/50 border-white/[0.06] opacity-65'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold truncate ${
                        isCurrent ? 'text-white' : 'text-silver-400'
                      }`}
                    >
                      {tier.shortLabel}
                    </div>
                    <div className="text-[9px] font-mono text-silver-500 mt-0.5 truncate">
                      {tier.minScore.toFixed(1)}–{tier.maxScore === 10 ? '10' : tier.maxScore.toFixed(1)}
                    </div>
                    <div
                      className={`text-[9px] font-mono mt-0.5 truncate ${
                        isCurrent ? 'text-accent-cyan' : 'text-silver-600'
                      }`}
                    >
                      {tier.pslApprox.replace(' PSL', '')}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-silver-400">{activeTier.description}</p>
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-2">
        {(
          [
            ['overview', 'Overview & Charts'],
            ['diagram', 'Interactive Diagram'],
            ['metrics', 'Exact Weight Breakdown'],
            ['recommendations', 'Recommendations'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors border ${
              tab === id
                ? 'bg-accent-blue/20 border-accent-blue/40 text-white'
                : 'border-transparent text-silver-400 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Strengths & Areas to Refine */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-panel p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Award className="w-4 h-4 text-emerald-400" />
                <span>Your Strongest Features</span>
              </div>
              {report.strengths.length > 0 ? (
                <div className="space-y-2.5">
                  {report.strengths.map((s) => (
                    <div key={s.categoryId} className="glass-card p-3 border-emerald-500/20">
                      <div className="text-xs font-semibold text-emerald-300">{s.title}</div>
                      <p className="text-[11px] text-silver-400 mt-1 leading-relaxed">{s.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-silver-500">
                  No standout categories crossed the high-balance threshold in this lighting/pose.
                </p>
              )}
            </div>

            <div className="glass-panel p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="w-4 h-4 text-accent-violet" />
                <span>Areas to Refine (Presentation &amp; Styling)</span>
              </div>
              <div className="space-y-2.5">
                {report.refinementAreas.map((a) => (
                  <div key={a.categoryId} className="glass-card p-3 border-accent-violet/20">
                    <div className="text-xs font-semibold text-silver-100">{a.title}</div>
                    <p className="text-[11px] text-silver-400 mt-1 leading-relaxed">{a.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <FacialProportionCharts geometry={report.geometry} scores={report.scores} />
        </div>
      )}

      {tab === 'diagram' && (
        <InteractiveFaceDiagram geometry={report.geometry} scores={report.scores} />
      )}

      {tab === 'metrics' && (
        <div className="glass-panel p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Transparent Weighted Formula</h3>
            <p className="text-xs text-silver-400 mt-0.5">
              ASCEND Score = Σ(category_score × weight) ÷ Σ(active_weights). Missing or profile-only
              measurements are excluded rather than replaced with arbitrary numbers.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] font-mono uppercase text-silver-500">
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Weight</th>
                  <th className="py-2.5 pr-4">Score</th>
                  <th className="py-2.5 pr-4">Weighted</th>
                  <th className="py-2.5 pr-4">Confidence</th>
                  <th className="py-2.5">Methodology</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {report.scores.categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-medium text-silver-100">{cat.label}</td>
                    <td className="py-3 pr-4 font-mono text-silver-400">{cat.weightPercent}%</td>
                    <td className="py-3 pr-4 font-mono text-white tabular-nums">
                      {cat.score !== null ? `${cat.score.toFixed(1)} / 10` : 'N/A'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-accent-cyan tabular-nums">
                      +{cat.weightedContribution.toFixed(2)}
                    </td>
                    <td className="py-3 pr-4 font-mono uppercase text-[10px] text-silver-400">
                      {cat.confidence}
                    </td>
                    <td className="py-3 text-[11px] text-silver-400 max-w-md">{cat.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-3.5 rounded-lg bg-amber-500/5 border border-amber-500/20 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Measurement Caveats &amp; Honest Limitations</span>
            </div>
            <ul className="list-disc pl-5 text-[11px] text-silver-400 space-y-1">
              {report.limitations.map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'recommendations' && (
        <div className="space-y-4">
          {groupedRecs.map((group) => (
            <section key={group.cat} className="glass-panel p-5">
              <h3 className="text-sm font-semibold text-white mb-3">{group.label}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.items.map((item) => (
                  <div key={item.id} className="glass-card p-3.5 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-silver-100">{item.title}</span>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                          item.priority === 'recommended'
                            ? 'bg-accent-blue/20 text-accent-cyan'
                            : item.priority === 'optional'
                              ? 'bg-white/[0.06] text-silver-400'
                              : 'bg-accent-violet/15 text-violet-300'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-silver-300 leading-relaxed">{item.description}</p>
                    <p className="text-[10px] text-silver-500 mt-auto pt-1 border-t border-white/[0.04]">
                      {item.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {zoomSnapshot && report.snapshotDataUrl && (
        <div
          onClick={() => setZoomSnapshot(false)}
          className="fixed inset-0 z-50 bg-obsidian/85 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel p-3 max-w-md w-full space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono tracking-[0.14em] text-silver-400 uppercase">
                Analyzed Session Snapshot
              </span>
              <button
                type="button"
                onClick={() => setZoomSnapshot(false)}
                className="p-1 rounded hover:bg-white/[0.08] text-silver-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={report.snapshotDataUrl}
              alt="Analyzed face snapshot enlarged"
              className="w-full max-h-[70vh] object-contain rounded-lg bg-obsidian"
            />
            <p className="text-[10px] text-silver-500 px-1">
              Kept in memory for this report &amp; exports. Only stored to disk if snapshot history opt-in is enabled in Settings.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
