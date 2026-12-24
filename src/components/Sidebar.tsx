import {
  LayoutDashboard,
  ScanFace,
  Film,
  FileBarChart2,
  BookOpen,
  History,
  Settings,
  Lock,
} from 'lucide-react';
import type { AppRoute } from '../types/analysis';

interface SidebarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  hasReport: boolean;
  historyCount: number;
  historyOptIn: boolean;
  ageConfirmed: boolean;
}

const NAV_ITEMS: Array<{
  id: AppRoute;
  label: string;
  shortcut: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortcut: '1', icon: LayoutDashboard },
  { id: 'scanner', label: 'Live Scanner', shortcut: '2', icon: ScanFace },
  { id: 'video', label: 'Video & Photo', shortcut: '3', icon: Film },
  { id: 'report', label: 'Analysis Report', shortcut: '4', icon: FileBarChart2 },
  { id: 'terminology', label: 'Terminology', shortcut: '5', icon: BookOpen },
  { id: 'history', label: 'History', shortcut: '6', icon: History },
  { id: 'settings', label: 'Settings', shortcut: '7', icon: Settings },
];

export function Sidebar({
  route,
  onNavigate,
  hasReport,
  historyCount,
  historyOptIn,
  ageConfirmed,
}: SidebarProps) {
  return (
    <aside className="w-56 shrink-0 bg-charcoal-950/90 border-r border-white/[0.06] flex flex-col justify-between py-4 px-3 select-none">
      <div className="space-y-1">
        <div className="px-2.5 pb-2 text-[10px] font-mono tracking-[0.16em] text-silver-500 uppercase">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[13px] transition-all border ${
                active
                  ? 'bg-gradient-to-r from-accent-blue/18 to-accent-violet/12 text-white border-accent-blue/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-silver-400 border-transparent hover:text-silver-100 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-accent-cyan' : 'text-silver-500'}`} />
                <span className="truncate font-medium">{item.label}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {item.id === 'report' && hasReport && (
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-cyan" />
                )}
                {item.id === 'history' && historyOptIn && historyCount > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/[0.07] text-silver-300">
                    {historyCount}
                  </span>
                )}
                <kbd className="text-[9px] font-mono text-silver-600 hidden xl:inline">
                  Ctrl+{item.shortcut}
                </kbd>
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5 pt-4 border-t border-white/[0.06]">
        <div className="px-2.5 py-2 rounded-lg bg-white/[0.02] border border-white/[0.05]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-silver-200">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>On-Device Privacy</span>
          </div>
          <p className="text-[10px] leading-relaxed text-silver-500 mt-1">
            Zero cloud uploads. Landmarks processed offline on your PC.
          </p>
          <div className="mt-2 flex items-center justify-between text-[10px] font-mono">
            <span className="text-silver-500">18+ Gate</span>
            <span className={ageConfirmed ? 'text-emerald-400' : 'text-amber-400'}>
              {ageConfirmed ? 'VERIFIED' : 'REQUIRED'}
            </span>
          </div>
        </div>
        <div className="px-2.5 text-[10px] font-mono text-silver-600">
          v1.0.0 • Windows Desktop
        </div>
      </div>
    </aside>
  );
}
