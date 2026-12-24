import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, type AppSettings, type SavedSessionMeta } from '../types/analysis';

const STORAGE_SETTINGS_KEY = 'ascend.settings.v1';
const STORAGE_HISTORY_KEY = 'ascend.history.v1';

export function useDesktopStore() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<SavedSessionMeta[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (window.ascendAPI) {
          const [s, h] = await Promise.all([
            window.ascendAPI.settings.get(),
            window.ascendAPI.history.list(),
          ]);
          if (active) {
            setSettings(s);
            setHistory(h);
          }
        } else {
          const rawS = localStorage.getItem(STORAGE_SETTINGS_KEY);
          const rawH = localStorage.getItem(STORAGE_HISTORY_KEY);
          if (active) {
            if (rawS) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(rawS) });
            if (rawH) setHistory(JSON.parse(rawH));
          }
        }
      } catch {
        // Fallback to defaults
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    if (window.ascendAPI) {
      const next = await window.ascendAPI.settings.update(partial);
      setSettings(next);
      return next;
    }
    let nextMerged = DEFAULT_SETTINGS;
    setSettings((prev) => {
      nextMerged = {
        ...prev,
        ...partial,
        overlays: partial.overlays ? { ...prev.overlays, ...partial.overlays } : prev.overlays,
      };
      try {
        localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(nextMerged));
      } catch {
        // Ignore quota errors
      }
      return nextMerged;
    });
    return nextMerged;
  }, []);

  const saveSession = useCallback(
    async (entry: SavedSessionMeta): Promise<boolean> => {
      if (!settings.saveHistoryOptIn) return false;
      const cleanEntry: SavedSessionMeta = {
        ...entry,
        report: settings.saveSnapshotOptIn
          ? entry.report
          : { ...entry.report, snapshotDataUrl: undefined },
      };
      if (window.ascendAPI) {
        const res = await window.ascendAPI.history.save(cleanEntry);
        if (res.ok) {
          const refreshed = await window.ascendAPI.history.list();
          setHistory(refreshed);
        }
        return res.ok;
      }
      setHistory((prev) => {
        const next = [cleanEntry, ...prev.filter((i) => i.id !== cleanEntry.id)].slice(0, 100);
        try {
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      return true;
    },
    [settings.saveHistoryOptIn, settings.saveSnapshotOptIn]
  );

  const removeSession = useCallback(async (id: string) => {
    if (window.ascendAPI) {
      await window.ascendAPI.history.remove(id);
      const refreshed = await window.ascendAPI.history.list();
      setHistory(refreshed);
      return;
    }
    setHistory((prev) => {
      const next = prev.filter((i) => i.id !== id);
      try {
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearHistory = useCallback(async () => {
    if (window.ascendAPI) {
      await window.ascendAPI.history.clear();
      setHistory([]);
      return;
    }
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_HISTORY_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return {
    settings,
    history,
    loaded,
    updateSettings,
    saveSession,
    removeSession,
    clearHistory,
  };
}
