import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export interface OverlaySettings {
  showMesh: boolean;
  showContours: boolean;
  showMidline: boolean;
  showThirds: boolean;
  showFifths: boolean;
  mirrorCamera: boolean;
}

export interface StoredSettings {
  ageConfirmed18Plus: boolean;
  privacyAcknowledged: boolean;
  saveHistoryOptIn: boolean;
  saveSnapshotOptIn: boolean;
  hairlineVisibleOverride: 'auto' | 'visible' | 'covered';
  preferredDelegate: 'GPU' | 'CPU';
  preferredCameraId: string;
  overlays: OverlaySettings;
}

export interface StoredHistoryEntry {
  id: string;
  createdAt: string;
  source: 'live-webcam' | 'video-upload' | 'photo-upload';
  sourceLabel: string;
  ascendScore: number | null;
  symmetryScore: number | null;
  confidenceScore: number;
  framesAnalyzed: number;
  report: Record<string, unknown>;
}

interface PersistedShape {
  version: 1;
  settings: StoredSettings;
  history: StoredHistoryEntry[];
}

const DEFAULT_SETTINGS: StoredSettings = {
  ageConfirmed18Plus: false,
  privacyAcknowledged: false,
  saveHistoryOptIn: false,
  saveSnapshotOptIn: false,
  hairlineVisibleOverride: 'auto',
  preferredDelegate: 'GPU',
  preferredCameraId: '',
  overlays: {
    showMesh: true,
    showContours: true,
    showMidline: true,
    showThirds: false,
    showFifths: false,
    mirrorCamera: true,
  },
};

function sanitizeSettings(input: Partial<StoredSettings> | undefined, base: StoredSettings): StoredSettings {
  if (!input || typeof input !== 'object') return base;
  const ov = input.overlays && typeof input.overlays === 'object' ? input.overlays : undefined;
  return {
    ageConfirmed18Plus:
      typeof input.ageConfirmed18Plus === 'boolean' ? input.ageConfirmed18Plus : base.ageConfirmed18Plus,
    privacyAcknowledged:
      typeof input.privacyAcknowledged === 'boolean' ? input.privacyAcknowledged : base.privacyAcknowledged,
    saveHistoryOptIn:
      typeof input.saveHistoryOptIn === 'boolean' ? input.saveHistoryOptIn : base.saveHistoryOptIn,
    saveSnapshotOptIn:
      typeof input.saveSnapshotOptIn === 'boolean' ? input.saveSnapshotOptIn : base.saveSnapshotOptIn,
    hairlineVisibleOverride:
      input.hairlineVisibleOverride === 'auto' ||
      input.hairlineVisibleOverride === 'visible' ||
      input.hairlineVisibleOverride === 'covered'
        ? input.hairlineVisibleOverride
        : base.hairlineVisibleOverride,
    preferredDelegate:
      input.preferredDelegate === 'GPU' || input.preferredDelegate === 'CPU'
        ? input.preferredDelegate
        : base.preferredDelegate,
    preferredCameraId:
      typeof input.preferredCameraId === 'string'
        ? input.preferredCameraId.slice(0, 256)
        : base.preferredCameraId,
    overlays: {
      showMesh: typeof ov?.showMesh === 'boolean' ? ov.showMesh : base.overlays.showMesh,
      showContours: typeof ov?.showContours === 'boolean' ? ov.showContours : base.overlays.showContours,
      showMidline: typeof ov?.showMidline === 'boolean' ? ov.showMidline : base.overlays.showMidline,
      showThirds: typeof ov?.showThirds === 'boolean' ? ov.showThirds : base.overlays.showThirds,
      showFifths: typeof ov?.showFifths === 'boolean' ? ov.showFifths : base.overlays.showFifths,
      mirrorCamera: typeof ov?.mirrorCamera === 'boolean' ? ov.mirrorCamera : base.overlays.mirrorCamera,
    },
  };
}

export class LocalStore {
  private readonly filePath: string;
  private cache: PersistedShape | null = null;

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'ascend-data.json');
  }

  private load(): PersistedShape {
    if (this.cache) return this.cache;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedShape>;
        this.cache = {
          version: 1,
          settings: sanitizeSettings(parsed.settings, DEFAULT_SETTINGS),
          history: Array.isArray(parsed.history) ? parsed.history.slice(0, 100) : [],
        };
        return this.cache;
      }
    } catch {
      // Corrupted file fallback
    }
    this.cache = {
      version: 1,
      settings: { ...DEFAULT_SETTINGS, overlays: { ...DEFAULT_SETTINGS.overlays } },
      history: [],
    };
    return this.cache;
  }

  private persist(): void {
    if (!this.cache) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  getSettings(): StoredSettings {
    const data = this.load();
    return { ...data.settings, overlays: { ...data.settings.overlays } };
  }

  updateSettings(partial: Partial<StoredSettings>): StoredSettings {
    const data = this.load();
    data.settings = sanitizeSettings(partial, data.settings);
    this.persist();
    return this.getSettings();
  }

  listHistory(): StoredHistoryEntry[] {
    return [...this.load().history];
  }

  saveHistoryEntry(entry: StoredHistoryEntry): { ok: boolean; count: number } {
    const data = this.load();
    if (!data.settings.saveHistoryOptIn) {
      return { ok: false, count: data.history.length };
    }
    if (!entry || typeof entry.id !== 'string' || !entry.report || typeof entry.report !== 'object') {
      return { ok: false, count: data.history.length };
    }
    const sanitizedReport = { ...entry.report };
    // Never retain snapshots without explicit opt-in consent
    if (!data.settings.saveSnapshotOptIn && 'snapshotDataUrl' in sanitizedReport) {
      delete sanitizedReport.snapshotDataUrl;
    }
    const cleanEntry: StoredHistoryEntry = {
      id: entry.id.slice(0, 128),
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
      source: entry.source,
      sourceLabel: String(entry.sourceLabel || 'Analysis').slice(0, 180),
      ascendScore: typeof entry.ascendScore === 'number' ? entry.ascendScore : null,
      symmetryScore: typeof entry.symmetryScore === 'number' ? entry.symmetryScore : null,
      confidenceScore: typeof entry.confidenceScore === 'number' ? entry.confidenceScore : 0,
      framesAnalyzed: typeof entry.framesAnalyzed === 'number' ? entry.framesAnalyzed : 0,
      report: sanitizedReport,
    };
    const filtered = data.history.filter((h) => h.id !== cleanEntry.id);
    data.history = [cleanEntry, ...filtered].slice(0, 100);
    this.persist();
    return { ok: true, count: data.history.length };
  }

  removeHistoryEntry(id: string): { ok: boolean; count: number } {
    const data = this.load();
    data.history = data.history.filter((h) => h.id !== id);
    this.persist();
    return { ok: true, count: data.history.length };
  }

  clearHistory(): { ok: boolean } {
    const data = this.load();
    data.history = [];
    this.persist();
    return { ok: true };
  }
}
