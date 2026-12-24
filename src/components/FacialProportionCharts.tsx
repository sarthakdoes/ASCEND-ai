import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import type { GeometricAnalysis, ScoreResult } from '../types/analysis';

interface FacialProportionChartsProps {
  geometry: GeometricAnalysis;
  scores: ScoreResult;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0f1218',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#f3f5f8',
};

export function FacialProportionCharts({ geometry, scores }: FacialProportionChartsProps) {
  const radarData = scores.categories
    .filter((c) => c.score !== null)
    .map((c) => ({
      category: c.label.replace(' proportions', '').replace(' Proportions', '').replace(' Balance', '').replace('Overall Feature ', ''),
      score: c.score ?? 0,
      weight: c.weightPercent,
    }));

  const symData = geometry.symmetry.areas.map((a) => ({
    area: a.label,
    offset: a.deviationPercent,
    status: a.status,
  }));

  const fifths = geometry.fifths.segments;
  const thirds = geometry.thirds;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* Category Harmony Radar */}
      <div className="glass-card p-4">
        <div className="mb-2">
          <h4 className="text-sm font-semibold text-white">Category Balance Radar</h4>
          <p className="text-[11px] text-silver-500">Visual-harmony profile across weighted rubric zones (0–10).</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} outerRadius="72%">
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="category"
                tick={{ fill: '#9aa5b8', fontSize: 10 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 10]}
                tick={{ fill: '#646e82', fontSize: 9 }}
                stroke="rgba(255,255,255,0.05)"
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Radar
                name="Score /10"
                dataKey="score"
                stroke="#38bdf8"
                fill="url(#radarFill)"
                fillOpacity={0.35}
                strokeWidth={2}
              />
              <defs>
                <linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#8b5cf6" />
                </linearGradient>
              </defs>
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Symmetry Offset Bar Chart */}
      <div className="glass-card p-4">
        <div className="mb-2">
          <h4 className="text-sm font-semibold text-white">Midline Symmetry Offsets</h4>
          <p className="text-[11px] text-silver-500">Normalized % offset across midline (lower is more symmetrical).</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={symData} layout="vertical" margin={{ left: 12, right: 16, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
              <XAxis type="number" unit="%" tick={{ fill: '#8b95a8', fontSize: 10 }} domain={[0, 'dataMax + 1']} />
              <YAxis type="category" dataKey="area" width={76} tick={{ fill: '#cbd5e1', fontSize: 11 }} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(val: number) => [`${val.toFixed(2)}%`, 'Midline offset']}
              />
              <Bar dataKey="offset" radius={[0, 4, 4, 0]} maxBarSize={18}>
                {symData.map((entry) => (
                  <Cell
                    key={entry.area}
                    fill={
                      entry.status === 'balanced'
                        ? '#38bdf8'
                        : entry.status === 'slight'
                          ? '#8b5cf6'
                          : '#f59e0b'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Facial Thirds Visual Bar */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h4 className="text-sm font-semibold text-white">Facial Thirds Proportion</h4>
            <p className="text-[11px] text-silver-500">Classical reference ~33.3% per vertical segment.</p>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-silver-400">
            {thirds.confidence} conf.
          </span>
        </div>
        {thirds.upperRatio !== null && thirds.middleRatio !== null && thirds.lowerRatio !== null ? (
          <div className="space-y-3">
            <div className="flex h-10 w-full rounded-lg overflow-hidden border border-white/[0.08]">
              <div
                style={{ width: `${thirds.upperRatio * 100}%` }}
                className="bg-slate-600/70 flex flex-col items-center justify-center text-[10px] font-mono text-white border-r border-obsidian/80"
              >
                <span>U* {(thirds.upperRatio * 100).toFixed(0)}%</span>
              </div>
              <div
                style={{ width: `${thirds.middleRatio * 100}%` }}
                className="bg-accent-blue/70 flex flex-col items-center justify-center text-[10px] font-mono text-white border-r border-obsidian/80"
              >
                <span>M {(thirds.middleRatio * 100).toFixed(0)}%</span>
              </div>
              <div
                style={{ width: `${thirds.lowerRatio * 100}%` }}
                className="bg-accent-violet/70 flex flex-col items-center justify-center text-[10px] font-mono text-white"
              >
                <span>L {(thirds.lowerRatio * 100).toFixed(0)}%</span>
              </div>
            </div>
            <div className="grid grid-cols-3 text-[10px] font-mono text-silver-500 text-center">
              <span>Upper (Hairline proxy)</span>
              <span>Middle (Glabella–Nose)</span>
              <span>Lower (Nose–Chin)</span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex h-10 w-full rounded-lg overflow-hidden border border-white/[0.08]">
              <div
                style={{ width: `${(thirds.middleRatio ?? 0.5) * 100}%` }}
                className="bg-accent-blue/70 flex items-center justify-center text-[11px] font-mono text-white border-r border-obsidian/80"
              >
                Middle {((thirds.middleRatio ?? 0.5) * 100).toFixed(0)}%
              </div>
              <div
                style={{ width: `${(thirds.lowerRatio ?? 0.5) * 100}%` }}
                className="bg-accent-violet/70 flex items-center justify-center text-[11px] font-mono text-white"
              >
                Lower {((thirds.lowerRatio ?? 0.5) * 100).toFixed(0)}%
              </div>
            </div>
            <p className="text-[11px] text-amber-300/80">Upper third excluded because hairline is marked unavailable/covered.</p>
          </div>
        )}
        <p className="text-[11px] text-silver-400 mt-3 leading-relaxed">{thirds.note}</p>
      </div>

      {/* Facial Fifths Diagram */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h4 className="text-sm font-semibold text-white">Facial Fifths Proportion</h4>
            <p className="text-[11px] text-silver-500">Horizontal bizygomatic division (reference ~20% each).</p>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-silver-400">
            {geometry.fifths.confidence} conf.
          </span>
        </div>
        {fifths ? (
          <div className="space-y-3">
            <div className="grid grid-cols-5 gap-1.5 items-end h-24 pt-2">
              {[
                { label: 'R Outer', val: fifths.rightOuter, color: 'bg-slate-600/80' },
                { label: 'R Eye', val: fifths.rightEye, color: 'bg-accent-cyan/75' },
                { label: 'Center', val: fifths.intercanthal, color: 'bg-accent-blue/85' },
                { label: 'L Eye', val: fifths.leftEye, color: 'bg-accent-cyan/75' },
                { label: 'L Outer', val: fifths.leftOuter, color: 'bg-slate-600/80' },
              ].map((seg) => (
                <div key={seg.label} className="flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-mono text-silver-200 tabular-nums">
                    {seg.val.toFixed(1)}%
                  </span>
                  <div
                    className={`w-full rounded-t ${seg.color} border border-white/[0.08]`}
                    style={{ height: `${Math.min(100, Math.max(18, (seg.val / 30) * 100))}%` }}
                  />
                  <span className="text-[10px] text-silver-500 truncate w-full text-center">
                    {seg.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-silver-400">
              Mean deviation from 20%: <strong className="text-white font-mono">{geometry.fifths.averageDeviationPercent?.toFixed(2)}%</strong>
            </div>
          </div>
        ) : (
          <div className="text-xs text-silver-500">Horizontal fifths data unavailable.</div>
        )}
      </div>
    </div>
  );
}
