import { useCallback, useEffect, useState } from 'react';
import type { AnalysisReport, AppRoute, SavedSessionMeta } from './types/analysis';
import { useDesktopStore } from './hooks/useSettings';
import { faceLandmarkerManager } from './engine/mediapipe';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './views/DashboardView';
import { LiveScannerView } from './views/LiveScannerView';
import { VideoAnalyzerView } from './views/VideoAnalyzerView';
import { ReportView } from './views/ReportView';
import { TerminologyView } from './views/TerminologyView';
import { HistoryView } from './views/HistoryView';
import { SettingsView } from './views/SettingsView';

const SHORTCUT_ROUTES: Record<string, AppRoute> = {
  '1': 'dashboard',
  '2': 'scanner',
  '3': 'video',
  '4': 'report',
  '5': 'terminology',
  '6': 'history',
  '7': 'settings',
};

export default function App() {
  const { settings, history, updateSettings, saveSession, removeSession, clearHistory } =
    useDesktopStore();
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [latestReport, setLatestReport] = useState<AnalysisReport | null>(null);
  const [delegateLabel, setDelegateLabel] = useState<string>('unknown');

  useEffect(() => {
    return faceLandmarkerManager.subscribe((status) => {
      setDelegateLabel(status.delegate);
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && SHORTCUT_ROUTES[e.key]) {
        e.preventDefault();
        setRoute(SHORTCUT_ROUTES[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const persistReport = useCallback(
    async (report: AnalysisReport): Promise<boolean> => {
      const entry: SavedSessionMeta = {
        id: report.id,
        createdAt: report.createdAt,
        source: report.source,
        sourceLabel: report.sourceLabel,
        ascendScore: report.scores.ascendScore,
        symmetryScore: report.scores.symmetryScore,
        confidenceScore: report.scores.confidenceScore,
        framesAnalyzed: report.framesAnalyzed,
        report,
      };
      return saveSession(entry);
    },
    [saveSession]
  );

  const handleReportGenerated = useCallback(
    (report: AnalysisReport) => {
      setLatestReport(report);
      if (settings.saveHistoryOptIn) {
        void persistReport(report);
      }
      setRoute('report');
    },
    [persistReport, settings.saveHistoryOptIn]
  );

  const handleOpenSession = useCallback((session: SavedSessionMeta) => {
    setLatestReport(session.report);
    setRoute('report');
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian text-silver-100 overflow-hidden">
      <TitleBar delegateLabel={delegateLabel} />
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          route={route}
          onNavigate={setRoute}
          hasReport={latestReport !== null}
          historyCount={history.length}
          historyOptIn={settings.saveHistoryOptIn}
          ageConfirmed={settings.ageConfirmed18Plus}
        />
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top_right,rgba(59,130,246,0.06),transparent_45%),radial-gradient(ellipse_at_bottom_left,rgba(139,92,246,0.05),transparent_45%),#06070a]">
          {route === 'dashboard' && (
            <DashboardView
              latestReport={latestReport}
              history={history}
              historyOptIn={settings.saveHistoryOptIn}
              onNavigate={setRoute}
              onOpenSession={handleOpenSession}
            />
          )}
          {route === 'scanner' && (
            <LiveScannerView
              settings={settings}
              onUpdateSettings={updateSettings}
              onReportGenerated={handleReportGenerated}
            />
          )}
          {route === 'video' && (
            <VideoAnalyzerView
              settings={settings}
              onUpdateSettings={updateSettings}
              onReportGenerated={handleReportGenerated}
            />
          )}
          {route === 'report' && (
            <ReportView
              report={latestReport}
              historyOptIn={settings.saveHistoryOptIn}
              onNavigate={setRoute}
              onSaveToHistory={persistReport}
            />
          )}
          {route === 'terminology' && <TerminologyView />}
          {route === 'history' && (
            <HistoryView
              history={history}
              historyOptIn={settings.saveHistoryOptIn}
              onEnableOptIn={() => updateSettings({ saveHistoryOptIn: true })}
              onOpenSession={handleOpenSession}
              onDeleteSession={removeSession}
              onClearAll={clearHistory}
              onNavigate={setRoute}
            />
          )}
          {route === 'settings' && (
            <SettingsView
              settings={settings}
              historyCount={history.length}
              onUpdateSettings={updateSettings}
              onClearHistory={clearHistory}
            />
          )}
        </main>
      </div>
    </div>
  );
}
