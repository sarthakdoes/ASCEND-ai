import { Trash2, Eye, Lock, History } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { AppRoute, SavedSessionMeta } from '../types/analysis';

interface HistoryViewProps {
  history: SavedSessionMeta[];
  historyOptIn: boolean;
  onEnableOptIn: () => void;
  onOpenSession: (session: SavedSessionMeta) => void;
  onDeleteSession: (id: string) => void;
  onClearAll: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function HistoryView({
  history,
  historyOptIn,
  onEnableOptIn,
  onOpenSession,
  onDeleteSession,
  onClearAll,
  onNavigate,
}: HistoryViewProps) {
  const chartData = [...history]
    .reverse()
    .filter((h) => h.ascendScore !== null)
    .map((h) => ({
      date: new Date(h.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      score: h.ascendScore,
      symmetry: h.symmetryScore,
    }));

  return (
    <div className="p-6 xl:p-8 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Local Analysis History</h1>
          <p className="text-xs text-silver-400 mt-1">
            Opt-in only, stored locally on this PC, and removable anytime.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="btn-secondary text-rose-300 hover:text-rose-200 border-rose-500/20"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear All History</span>
          </button>
        )}
      </div>

      {!historyOptIn ? (
        <div className="glass-panel p-10 text-center flex flex-col items-center justify-center max-w-xl mx-auto mt-8">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6 text-emerald-400" />
          </div>
          <h2 className="text-lg font-semibold text-white">History Saving Is Disabled</h2>
          <p className="text-xs text-silver-400 mt-2 leading-relaxed">
            For privacy, ASCEND does not retain past analysis sessions by default. You can opt in
            to saving numeric summaries locally inside your user profile directory.
          </p>
          <div className="flex items-center gap-3 mt-6">
            <button type="button" onClick={onEnableOptIn} className="btn-primary">
              Enable Local Opt-In History
            </button>
            <button type="button" onClick={() => onNavigate('settings')} className="btn-secondary">
              Open Privacy Settings
            </button>
          </div>
        </div>
      ) : history.length === 0 ? (
        <div className="glass-panel p-10 text-center flex flex-col items-center">
          <History className="w-8 h-8 text-silver-600 mb-3" />
          <h2 className="text-base font-semibold text-white">No Saved Sessions Yet</h2>
          <p className="text-xs text-silver-400 mt-1">
            Completed scans saved from the report view or live analyzer will appear here.
          </p>
        </div>
      ) : (
        <>
          {chartData.length >= 2 && (
            <div className="glass-panel p-5">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-white">Session Consistency Trend</h3>
                <p className="text-[11px] text-silver-500">
                  Variations often reflect camera lighting, distance, and pose rather than facial changes.
                </p>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" tick={{ fill: '#8b95a8', fontSize: 10 }} />
                    <YAxis domain={[0, 10]} tick={{ fill: '#8b95a8', fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f1218',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      name="Ascend Score"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#38bdf8' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="symmetry"
                      name="Symmetry"
                      stroke="#8b5cf6"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      dot={{ r: 2.5, fill: '#8b5cf6' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="glass-panel overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-obsidian/40 text-[10px] font-mono uppercase text-silver-500">
                  <th className="px-4 py-3">Session</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Ascend Score</th>
                  <th className="px-4 py-3">Symmetry</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {history.map((session) => (
                  <tr key={session.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-silver-100">{session.sourceLabel}</div>
                      <div className="text-[10px] font-mono text-silver-500">
                        {new Date(session.createdAt).toLocaleString()} • {session.framesAnalyzed} frames
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] uppercase text-silver-400">
                      {session.source.replace('-', ' ')}
                    </td>
                    <td className="px-4 py-3 font-mono text-accent-cyan font-semibold tabular-nums">
                      {session.ascendScore !== null ? `${session.ascendScore.toFixed(1)} / 10` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-silver-200 tabular-nums">
                      {session.symmetryScore !== null ? `${session.symmetryScore.toFixed(1)} / 10` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-silver-400 tabular-nums">
                      {session.confidenceScore}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenSession(session)}
                          className="btn-ghost py-1.5 px-2.5 text-xs text-accent-cyan"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(session.id)}
                          className="btn-ghost py-1.5 px-2 text-rose-400 hover:text-rose-300"
                          title="Delete session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
