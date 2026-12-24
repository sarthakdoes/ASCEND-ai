import { FilesetResolver, FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';

export type RunningMode = 'VIDEO' | 'IMAGE';
export type DelegateMode = 'GPU' | 'CPU';

export interface MediaPipeStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  delegate: DelegateMode | 'unknown';
  errorMessage?: string;
}

/**
 * Singleton wrapper around MediaPipe FaceLandmarker so the WASM runtime and
 * model weights are initialized once, run fully offline from local bundled assets,
 * and gracefully fall back from GPU (WebGL) to CPU when needed.
 */
class FaceLandmarkerManager {
  private landmarker: FaceLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private currentMode: RunningMode = 'VIDEO';
  private activeDelegate: DelegateMode | 'unknown' = 'unknown';
  private preferredDelegate: DelegateMode = 'GPU';
  private listeners = new Set<(status: MediaPipeStatus) => void>();
  private status: MediaPipeStatus = { state: 'idle', delegate: 'unknown' };
  private lastVideoTimestamp = -1;

  subscribe(listener: (status: MediaPipeStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  getStatus(): MediaPipeStatus {
    return this.status;
  }

  getDelegate(): DelegateMode | 'unknown' {
    return this.activeDelegate;
  }

  private emit(status: MediaPipeStatus): void {
    this.status = status;
    for (const cb of this.listeners) cb(status);
  }

  private resolveAssetBaseUrl(): string {
    // In production Electron (`app://ascend/index.html`) and dev Vite (`http://localhost:5173/`),
    // `./mediapipe` resolves cleanly to our bundled offline WASM & .task files.
    return new URL('./mediapipe', window.location.href).toString();
  }

  private async createInstance(mode: RunningMode, delegate: DelegateMode): Promise<FaceLandmarker> {
    const baseUrl = this.resolveAssetBaseUrl();
    const wasmRoot = `${baseUrl}/wasm`;
    const modelPath = `${baseUrl}/face_landmarker.task`;

    const vision = await FilesetResolver.forVisionTasks(wasmRoot);
    return FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: modelPath,
        delegate,
      },
      runningMode: mode,
      numFaces: 2, // Allows detecting and rejecting multiple faces in frame
      minFaceDetectionConfidence: 0.55,
      minFacePresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
    });
  }

  async ensureReady(mode: RunningMode, preferredDelegate: DelegateMode = 'GPU'): Promise<FaceLandmarker> {
    const needsDelegateSwitch =
      this.landmarker !== null && this.preferredDelegate !== preferredDelegate && this.activeDelegate !== preferredDelegate;

    if (this.landmarker && !needsDelegateSwitch) {
      if (this.currentMode !== mode) {
        await this.landmarker.setOptions({ runningMode: mode });
        this.currentMode = mode;
        this.lastVideoTimestamp = -1;
      }
      return this.landmarker;
    }

    if (this.initPromise && !needsDelegateSwitch) {
      await this.initPromise;
      if (!this.landmarker) {
        throw new Error(this.status.errorMessage || 'FaceLandmarker failed to initialize.');
      }
      if (this.currentMode !== mode) {
        await this.landmarker.setOptions({ runningMode: mode });
        this.currentMode = mode;
        this.lastVideoTimestamp = -1;
      }
      return this.landmarker;
    }

    if (needsDelegateSwitch && this.landmarker) {
      this.dispose();
    }

    this.preferredDelegate = preferredDelegate;
    this.emit({ state: 'loading', delegate: 'unknown' });

    this.initPromise = (async () => {
      try {
        if (preferredDelegate === 'GPU') {
          try {
            this.landmarker = await this.createInstance(mode, 'GPU');
            this.activeDelegate = 'GPU';
          } catch (gpuErr) {
            console.warn('GPU delegate unavailable, falling back to CPU delegate:', gpuErr);
            this.landmarker = await this.createInstance(mode, 'CPU');
            this.activeDelegate = 'CPU';
          }
        } else {
          this.landmarker = await this.createInstance(mode, 'CPU');
          this.activeDelegate = 'CPU';
        }
        this.currentMode = mode;
        this.lastVideoTimestamp = -1;
        this.emit({ state: 'ready', delegate: this.activeDelegate });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load local MediaPipe Face Landmarker model assets.';
        this.landmarker = null;
        this.activeDelegate = 'unknown';
        this.emit({
          state: 'error',
          delegate: 'unknown',
          errorMessage: `${message} Verify local model assets exist in public/mediapipe/.`,
        });
        throw err;
      } finally {
        this.initPromise = null;
      }
    })();

    await this.initPromise;
    if (!this.landmarker) {
      throw new Error(this.status.errorMessage || 'FaceLandmarker unavailable.');
    }
    return this.landmarker;
  }

  detectVideoFrame(video: HTMLVideoElement, timestampMs: number): FaceLandmarkerResult | null {
    if (!this.landmarker || this.currentMode !== 'VIDEO') return null;
    const safeTs = timestampMs <= this.lastVideoTimestamp ? this.lastVideoTimestamp + 1 : Math.floor(timestampMs);
    this.lastVideoTimestamp = safeTs;
    return this.landmarker.detectForVideo(video, safeTs);
  }

  detectImage(source: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement): FaceLandmarkerResult | null {
    if (!this.landmarker || this.currentMode !== 'IMAGE') return null;
    return this.landmarker.detect(source);
  }

  dispose(): void {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore teardown exceptions
      }
      this.landmarker = null;
    }
    this.activeDelegate = 'unknown';
    this.lastVideoTimestamp = -1;
    this.emit({ state: 'idle', delegate: 'unknown' });
  }
}

export const faceLandmarkerManager = new FaceLandmarkerManager();
