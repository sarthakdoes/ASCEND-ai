import type { AppSettings, SavedSessionMeta } from './analysis';

export interface SelectedMediaFile {
  name: string;
  size: number;
  url: string;
  kind: 'video' | 'image';
  mimeType: string;
}

export interface AscendDesktopAPI {
  isDesktop: true;
  platform: string;
  appVersion: string;
  windowControls: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<void>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  };
  dialogs: {
    openMediaFile: (kind: 'video' | 'image' | 'any') => Promise<SelectedMediaFile | null>;
    savePdfExport: (defaultName: string, htmlContent: string) => Promise<{ saved: boolean; path?: string; error?: string }>;
    saveImageExport: (
      defaultName: string,
      dataUrl: string,
      format: 'png' | 'jpeg'
    ) => Promise<{ saved: boolean; path?: string; error?: string }>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    update: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  };
  history: {
    list: () => Promise<SavedSessionMeta[]>;
    save: (entry: SavedSessionMeta) => Promise<{ ok: boolean; count: number }>;
    remove: (id: string) => Promise<{ ok: boolean; count: number }>;
    clear: () => Promise<{ ok: boolean }>;
  };
  media: {
    releaseUrl: (url: string) => Promise<void>;
  };
  system: {
    openExternalSafe: (url: string) => Promise<boolean>;
  };
}

declare global {
  interface Window {
    ascendAPI?: AscendDesktopAPI;
  }
}

export {};
