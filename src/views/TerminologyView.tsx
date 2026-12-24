import { useMemo, useState } from 'react';
import { Search, BookOpen, AlertTriangle } from 'lucide-react';
import { TERMINOLOGY_DATABASE, TERM_CATEGORY_LABELS } from '../data/terminology';
import type { TermCategory, TerminologyEntry } from '../types/analysis';

const STATUS_STYLE: Record<TerminologyEntry['scientificStatus'], { label: string; cls: string }> = {
  anatomical: {
    label: 'Anatomical',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  'geometric-heuristic': {
    label: 'Geometric Heuristic',
    cls: 'bg-accent-blue/15 text-accent-cyan border-accent-blue/30',
  },
  'informal-slang': {
    label: 'Internet Slang',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  'unvalidated-convention': {
    label: 'Unvalidated Convention',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

export function TerminologyView() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | TermCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(TERMINOLOGY_DATABASE[0].id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TERMINOLOGY_DATABASE.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.shortDefinition.toLowerCase().includes(q) ||
        entry.detailedExplanation.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  const active =
    filtered.find((t) => t.id === selectedId) ??
    filtered[0] ??
    TERMINOLOGY_DATABASE[0];

  return (
    <div className="p-6 xl:p-8 max-w-6xl mx-auto h-full flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono tracking-[0.16em] text-accent-cyan uppercase">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Integrated Glossary</span>
          </div>
          <h1 className="text-2xl font-semibold text-white tracking-tight mt-0.5">
            Anatomy &amp; Looksmaxxing Terminology
          </h1>
          <p className="text-xs text-silver-400 mt-1">
            Distinguishing established anatomical terms from geometric heuristics, internet slang, and unvalidated rating scales.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-silver-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search terms (e.g. canthal, gonial)…"
            className="w-full bg-charcoal-900 border border-white/[0.1] rounded-lg pl-9 pr-3 py-2 text-xs text-silver-100 placeholder:text-silver-500 focus:outline-none focus:border-accent-blue/50"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['all', `All (${TERMINOLOGY_DATABASE.length})`],
            ['anatomy', TERM_CATEGORY_LABELS.anatomy],
            ['proportion', TERM_CATEGORY_LABELS.proportion],
            ['internet-slang', TERM_CATEGORY_LABELS['internet-slang']],
            ['rating-convention', TERM_CATEGORY_LABELS['rating-convention']],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCategory(id)}
            className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              category === id
                ? 'bg-accent-blue/20 border-accent-blue/40 text-white'
                : 'bg-white/[0.02] border-white/[0.07] text-silver-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-[420px] grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-panel p-2.5 overflow-y-auto max-h-[600px] space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-silver-500">
              No terminology entries match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = active.id === item.id;
              const style = STATUS_STYLE[item.scientificStatus];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-accent-blue/15 border-accent-blue/40'
                      : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-silver-100">{item.term}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase shrink-0 ${style.cls}`}>
                      {style.label.split(' ')[0]}
                    </span>
                  </div>
                  <p className="text-[11px] text-silver-500 mt-1 line-clamp-2">
                    {item.shortDefinition}
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 glass-panel p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-silver-500">
                {TERM_CATEGORY_LABELS[active.category]}
              </div>
              <h2 className="text-2xl font-semibold text-white mt-0.5">{active.term}</h2>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full border text-[10px] font-mono uppercase ${
                STATUS_STYLE[active.scientificStatus].cls
              }`}
            >
              {STATUS_STYLE[active.scientificStatus].label}
            </span>
          </div>

          <div className="p-4 rounded-lg bg-obsidian/60 border border-white/[0.06] text-sm text-silver-100 leading-relaxed">
            {active.shortDefinition}
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-silver-500">
              Detailed Explanation
            </div>
            <p className="text-sm text-silver-300 leading-relaxed">{active.detailedExplanation}</p>
          </div>

          {active.relatedMetrics && active.relatedMetrics.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-silver-500">
                Related ASCEND Metrics
              </div>
              <div className="flex flex-wrap gap-1.5">
                {active.relatedMetrics.map((m) => (
                  <span
                    key={m}
                    className="px-2.5 py-1 rounded-md bg-accent-blue/10 border border-accent-blue/25 text-[11px] font-mono text-accent-cyan"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}

          {active.caveat && (
            <div className="mt-auto p-3.5 rounded-lg bg-amber-500/8 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-100/90">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{active.caveat}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
