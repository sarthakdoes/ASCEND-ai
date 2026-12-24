import { contextBridge, ipcRenderer } from 'electron';
import type { StoredHistoryEntry, StoredSettings } from './store';

const api = {
  isDesktop: true as const,
  platform: process.platform,
  appVersion: process.env.npm_package_version || '1.0.0',
  windowControls: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChange: (callback: (maximized: boolean) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) => callback(maximized);
      ipcRenderer.on('window:maximized-changed', handler);
      return () => ipcRenderer.removeListener('window:maximized-changed', handler);
    },
  },
  dialogs: {
    openMediaFile: (kind: 'video' | 'image' | 'any') => ipcRenderer.invoke('dialog:open-media', kind),
    savePdfExport: (defaultName: string, htmlContent: string) =>
      ipcRenderer.invoke('dialog:save-pdf', defaultName, htmlContent),
    saveImageExport: (defaultName: string, dataUrl: string, format: 'png' | 'jpeg') =>
      ipcRenderer.invoke('dialog:save-image', defaultName, dataUrl, format),
  },
  settings: {
    get: (): Promise<StoredSettings> => ipcRenderer.invoke('settings:get'),
    update: (partial: Partial<StoredSettings>): Promise<StoredSettings> =>
      ipcRenderer.invoke('settings:update', partial),
  },
  history: {
    list: (): Promise<StoredHistoryEntry[]> => ipcRenderer.invoke('history:list'),
    save: (entry: StoredHistoryEntry): Promise<{ ok: boolean; count: number }> =>
      ipcRenderer.invoke('history:save', entry),
    remove: (id: string): Promise<{ ok: boolean; count: number }> =>
      ipcRenderer.invoke('history:remove', id),
    clear: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('history:clear'),
  },
  media: {
    releaseUrl: (url: string): Promise<void> => ipcRenderer.invoke('media:release', url),
  },
  system: {
    openExternalSafe: (url: string): Promise<boolean> => ipcRenderer.invoke('system:open-external', url),
  },
};

contextBridge.exposeInMainWorld('ascendAPI', api);
