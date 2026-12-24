import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, Film, Image as ImageIcon, Play, Loader2, AlertCircle, CheckCircle2, FileBarChart2, Trash2 } from 'lucide-react';
import type {
  AnalysisReport,
  AppSettings,
  GeometricAnalysis,
  NormalizedLandmark,
  QualityAssessment,
  ScoreResult,
} from '../types/analysis';
import { faceLandmarkerManager } from '../engine/mediapipe';
import { evaluateLightingFromRgba } from '../engine/quality';
import { analyzeSingleFrame } from '../engine/analyzer';
import { aggregateAnalyses } from '../engine/scoring';
import { buildAnalysisReport } from '../engine/reportGenerator';
import { AgePrivacyGate } from '../components/AgePrivacyGate';
import { FaceOverlayCanvas } from '../components/FaceOverlayCanvas';

interface VideoAnalyzerViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  onReportGenerated: (report: AnalysisReport) => void;
}

interface LoadedMedia {
  name: string;
  size: number;
  url: string;
  kind: 'video' | 'image';
  isDesktopToken: boolean;
}

interface ProcessingSummary {
  totalSampled: number;
  accepted: number;
  rejected: number;
  rejectionSummary: Record<string, number>;
}

function waitForSeek(video: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    }, 1800);
    const onSeeked = () => {
      window.clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = targetSec;
  });
}

export function VideoAnalyzerView({
  settings,
  onUpdateSettings,
  onReportGenerated,
}: VideoAnalyzerViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(false);

  const [media, setMedia] = useState<LoadedMedia | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ProcessingSummary | null>(null);
  const [lastReport, setLastReport] = useState<AnalysisReport | null>(null);
  const [previewLandmarks, setPreviewLandmarks] = useState<NormalizedLandmark[] | null>(null);
  const [mediaDims, setMediaDims] = useState({ w: 1280, h: 720 });
  const [boxDims, setBoxDims] = useState({ w: 640, h: 360 });

  const releaseMedia = useCallback(async (item: LoadedMedia | null) => {
    if (!item) return;
    if (item.isDesktopToken && window.ascendAPI) {
      await window.ascendAPI.media.releaseUrl(item.url).catch(() => {});
    } else if (item.url.startsWith('blob:')) {
      URL.revokeObjectURL(item.url);
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
    };
  }, []);

  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setBoxDims({
          w: Math.max(1, entry.contentRect.width),
          h: Math.max(1, entry.contentRect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [media]);

  const loadSelectedFile = useCallback(
    async (file: File) => {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
      const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.name);
      if (!isVideo && !isImage) {
        setError('Unsupported file format. Please select MP4, WebM, MOV, JPG, PNG, or WebP.');
        return;
      }
      await releaseMedia(media);
      setError(null);
      setSummary(null);
      setLastReport(null);
      setPreviewLandmarks(null);
      setMedia({
        name: file.name,
        size: file.size,
        url: URL.createObjectURL(file),
        kind: isImage ? 'image' : 'video',
        isDesktopToken: false,
      });
    },
    [media, releaseMedia]
  );

  const openNativePicker = async (kind: 'video' | 'image' | 'any') => {
    if (window.ascendAPI) {
      const chosen = await window.ascendAPI.dialogs.openMediaFile(kind);
      if (!chosen) return;
      await releaseMedia(media);
      setError(null);
      setSummary(null);
      setLastReport(null);
      setPreviewLandmarks(null);
      setMedia({
        name: chosen.name,
        size: chosen.size,
        url: chosen.url,
        kind: chosen.kind,
        isDesktopToken: true,
      });
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept =
        kind === 'video' ? 'video/*' : kind === 'image' ? 'image/*' : 'video/*,image/*';
      input.onchange = () => {
        const f = input.files?.[0];
        if (f) void loadSelectedFile(f);
      };
      input.click();
    }
  };

  const clearMedia = async () => {
    cancelRef.current = true;
    await releaseMedia(media);
    setMedia(null);
    setSummary(null);
    setLastReport(null);
    setPreviewLandmarks(null);
    setError(null);
    setProgress(0);
    setProcessing(false);
  };

  const analyzeImageMedia = async () => {
    if (!media || !imageRef.current) return;
    setProcessing(true);
    setError(null);
    setStatusText('Loading local MediaPipe model…');
    setProgress(15);

    try {
      await faceLandmarkerManager.ensureReady('IMAGE', settings.preferredDelegate);
      const img = imageRef.current;
      if (!img.complete) {
        await new Promise((res) => {
          img.onload = res;
        });
      }
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      setMediaDims({ w, h });
      setStatusText('Detecting landmarks & computing geometry…');
      setProgress(55);

      // Draw scaled copy for pixel lighting check
      const canvas = document.createElement('canvas');
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const res = faceLandmarkerManager.detectImage(canvas);
      const faceCount = res?.faceLandmarks.length ?? 0;
      const primary = faceCount >= 1 ? res!.faceLandmarks[0] : null;
      const matrix = faceCount === 1 && res?.facialTransformationMatrixes?.[0] ? res.facialTransformationMatrixes[0] : null;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const lighting = evaluateLightingFromRgba(pixels.data, canvas.width, canvas.height, primary ?? undefined);

      setPreviewLandmarks(primary);

      const frame = analyzeSingleFrame({
        timestampMs: 0,
        landmarks: primary,
        faceCount,
        aspectRatio: canvas.width / canvas.height,
        lighting,
        transformationMatrix: matrix,
        hairlineVisibleOverride: settings.hairlineVisibleOverride,
      });

      const rejectionSummary: Record<string, number> = {};
      if (!frame.scores || frame.scores.suppressed || !frame.geometry) {
        for (const iss of frame.quality.issues) {
          rejectionSummary[iss] = 1;
        }
        setSummary({ totalSampled: 1, accepted: 0, rejected: 1, rejectionSummary });
        setError(`Photo rejected for reliable scoring: ${frame.quality.primaryPrompt}`);
        setProgress(100);
        return;
      }

      // Always keep an in-memory snapshot for the active report & PDF/PNG/JPG exports.
      // Saving snapshots to disk in History remains opt-in in Settings.
      const snapshotDataUrl = canvas.toDataURL('image/jpeg', 0.88);

      const report = buildAnalysisReport({
        source: 'photo-upload',
        sourceLabel: media.name,
        framesAnalyzed: 1,
        framesRejected: 0,
        rejectionSummary: {},
        delegateUsed: faceLandmarkerManager.getDelegate(),
        quality: frame.quality,
        geometry: frame.geometry,
        scores: frame.scores,
        snapshotDataUrl,
      });

      setSummary({ totalSampled: 1, accepted: 1, rejected: 0, rejectionSummary: {} });
      setLastReport(report);
      setProgress(100);
      setStatusText('Photo analysis complete.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze image.');
    } finally {
      setProcessing(false);
    }
  };

  const analyzeVideoMedia = async () => {
    if (!media || !videoRef.current) return;
    cancelRef.current = false;
    setProcessing(true);
    setError(null);
    setSummary(null);
    setLastReport(null);
    setProgress(2);
    setStatusText('Initializing offline MediaPipe model…');

    try {
      await faceLandmarkerManager.ensureReady('IMAGE', settings.preferredDelegate);
      const video = videoRef.current;
      video.pause();
      if (video.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error('Timed out reading video metadata.')), 5000);
          video.onloadedmetadata = () => {
            window.clearTimeout(timer);
            resolve();
          };
          video.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error('This video codec could not be decoded. Try MP4 (H.264) or WebM.'));
          };
        });
      }

      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      if (duration <= 0.1) {
        throw new Error('Could not determine video duration. Please choose a standard MP4 or WebM clip.');
      }

      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      setMediaDims({ w: vw, h: vh });

      // Scale down large 4K frames for responsive memory-safe desktop processing
      const canvas = document.createElement('canvas');
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      canvas.width = Math.max(1, Math.round(vw * scale));
      canvas.height = Math.max(1, Math.round(vh * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

      // Sample up to 36 frames across the video timeline (avoiding black 0s edges)
      const targetSamples = Math.min(36, Math.max(6, Math.round(duration * 2.5)));
      const start = Math.min(0.15, duration * 0.04);
      const end = Math.max(start + 0.05, duration - Math.min(0.15, duration * 0.04));

      const validSamples: Array<{
        geometry: GeometricAnalysis;
        quality: QualityAssessment;
        scores: ScoreResult;
      }> = [];
      let rejected = 0;
      const rejectionSummary: Record<string, number> = {};
      let snapshotDataUrl: string | undefined;
      let bestQuality = -1;

      for (let i = 0; i < targetSamples; i++) {
        if (cancelRef.current) {
          setStatusText('Analysis canceled.');
          return;
        }
        const t =
          targetSamples === 1 ? start : start + ((end - start) * i) / (targetSamples - 1);
        setStatusText(`Scanning frame ${i + 1} of ${targetSamples} (${t.toFixed(1)}s)…`);
        setProgress(Math.round(((i + 1) / targetSamples) * 95));

        await waitForSeek(video, t);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const res = faceLandmarkerManager.detectImage(canvas);
        const faceCount = res?.faceLandmarks.length ?? 0;
        const primary = faceCount >= 1 ? res!.faceLandmarks[0] : null;
        const matrix =
          faceCount === 1 && res?.facialTransformationMatrixes?.[0]
            ? res.facialTransformationMatrixes[0]
            : null;
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const lighting = evaluateLightingFromRgba(
          pixels.data,
          canvas.width,
          canvas.height,
          primary ?? undefined
        );

        setPreviewLandmarks(primary);

        const frame = analyzeSingleFrame({
          timestampMs: t * 1000,
          landmarks: primary,
          faceCount,
          aspectRatio: canvas.width / canvas.height,
          lighting,
          transformationMatrix: matrix,
          hairlineVisibleOverride: settings.hairlineVisibleOverride,
        });

        if (frame.scores && !frame.scores.suppressed && frame.geometry) {
          validSamples.push({
            geometry: frame.geometry,
            quality: frame.quality,
            scores: frame.scores,
          });
          if (frame.quality.overallQualityScore > bestQuality) {
            bestQuality = frame.quality.overallQualityScore;
            snapshotDataUrl = canvas.toDataURL('image/jpeg', 0.86);
          }
        } else {
          rejected += 1;
          for (const iss of frame.quality.issues) {
            rejectionSummary[iss] = (rejectionSummary[iss] ?? 0) + 1;
          }
        }

        // Yield back to UI thread to stay responsive
        await new Promise((r) => window.setTimeout(r, 12));
      }

      setSummary({
        totalSampled: targetSamples,
        accepted: validSamples.length,
        rejected,
        rejectionSummary,
      });

      const aggregated = aggregateAnalyses(validSamples);
      if (!aggregated) {
        setProgress(100);
        setStatusText('No suitable frontal frames found.');
        setError(
          'All sampled frames were excluded due to visibility, pose, lighting, or multiple faces. Try a well-lit front-facing clip.'
        );
        return;
      }

      const report = buildAnalysisReport({
        source: 'video-upload',
        sourceLabel: media.name,
        framesAnalyzed: validSamples.length,
        framesRejected: rejected,
        rejectionSummary,
        delegateUsed: faceLandmarkerManager.getDelegate(),
        quality: aggregated.quality,
        geometry: aggregated.geometry,
        scores: aggregated.scores,
        snapshotDataUrl,
      });

      setLastReport(report);
      setProgress(100);
      setStatusText(`Completed: aggregated ${validSamples.length} valid frames.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video analysis failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (!settings.ageConfirmed18Plus || !settings.privacyAcknowledged) {
    return (
      <div className="p-6 xl:p-10 flex items-center justify-center min-h-full">
        <AgePrivacyGate
          onConfirm={() =>
            onUpdateSettings({ ageConfirmed18Plus: true, privacyAcknowledged: true })
          }
        />
      </div>
    );
  }

  return (
    <div className="p-6 xl:p-8 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">
            Video &amp; Photo Analyzer
          </h1>
          <p className="text-xs text-silver-500">
            Samples multiple frames locally, excludes unreliable poses/lighting, and aggregates median geometry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => openNativePicker('video')} disabled={processing} className="btn-secondary">
            <Film className="w-4 h-4 text-accent-cyan" />
            <span>Import Video</span>
          </button>
          <button type="button" onClick={() => openNativePicker('image')} disabled={processing} className="btn-secondary">
            <ImageIcon className="w-4 h-4 text-accent-violet" />
            <span>Import Photo</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {!media ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void loadSelectedFile(f);
          }}
          className={`glass-panel border-2 border-dashed p-12 flex flex-col items-center justify-center text-center transition-colors min-h-[360px] ${
            dragging ? 'border-accent-cyan bg-accent-blue/10' : 'border-white/[0.1]'
          }`}
        >
          <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
            <Upload className="w-7 h-7 text-accent-cyan" />
          </div>
          <h2 className="text-base font-semibold text-white">Drop a Video or Photo Here</h2>
          <p className="text-xs text-silver-400 mt-2 max-w-md leading-relaxed">
            Supported formats: MP4, WebM, MOV videos (multi-frame aggregation up to 36 samples) or
            JPG, PNG, WebP photos. Files stay 100% on your computer.
          </p>
          <button
            type="button"
            onClick={() => openNativePicker('any')}
            className="btn-primary mt-6"
          >
            <Upload className="w-4 h-4" />
            <span>Browse Local Files</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Preview Panel */}
          <div className="lg:col-span-8 glass-panel p-3 space-y-3">
            <div
              ref={previewBoxRef}
              className="relative aspect-video rounded-lg overflow-hidden bg-obsidian border border-white/[0.06] flex items-center justify-center"
            >
              {media.kind === 'video' ? (
                <video
                  ref={videoRef}
                  src={media.url}
                  controls={!processing}
                  onLoadedMetadata={(e) =>
                    setMediaDims({
                      w: e.currentTarget.videoWidth || 1280,
                      h: e.currentTarget.videoHeight || 720,
                    })
                  }
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  ref={imageRef}
                  src={media.url}
                  alt={media.name}
                  onLoad={(e) =>
                    setMediaDims({
                      w: e.currentTarget.naturalWidth || 1280,
                      h: e.currentTarget.naturalHeight || 720,
                    })
                  }
                  className="w-full h-full object-contain"
                />
              )}

              {previewLandmarks && (
                <FaceOverlayCanvas
                  landmarks={previewLandmarks}
                  videoWidth={mediaDims.w}
                  videoHeight={mediaDims.h}
                  displayWidth={boxDims.w}
                  displayHeight={boxDims.h}
                  overlays={{ ...settings.overlays, mirrorCamera: false }}
                  fitMode="contain"
                  suitableForScoring
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs font-medium text-silver-100 truncate">{media.name}</div>
                <div className="text-[10px] font-mono text-silver-500">
                  {media.kind.toUpperCase()} • {(media.size / 1024 / 1024).toFixed(2)} MB
                </div>
              </div>
              <div className="flex items-center gap-2">
                {processing ? (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="btn-secondary text-amber-300"
                  >
                    <span>Cancel</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={media.kind === 'video' ? analyzeVideoMedia : analyzeImageMedia}
                      className="btn-primary"
                    >
                      <Play className="w-4 h-4" />
                      <span>{media.kind === 'video' ? 'Analyze Multi-Frame Video' : 'Analyze Photo'}</span>
                    </button>
                    <button type="button" onClick={clearMedia} className="btn-secondary" title="Remove file">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Processing Status & Aggregation Results */}
          <div className="lg:col-span-4 space-y-4">
            <div className="glass-panel p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">Analysis Progress</h3>
              <div>
                <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
                  <span className="text-silver-400 flex items-center gap-1.5">
                    {processing && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-cyan" />}
                    <span>{processing ? 'PROCESSING' : summary ? 'COMPLETE' : 'READY'}</span>
                  </span>
                  <span className="text-accent-cyan tabular-nums">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-accent-cyan via-accent-blue to-accent-violet transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-[11px] text-silver-500 mt-2">
                  {statusText || 'Click Analyze to scan frames locally using MediaPipe.'}
                </p>
              </div>

              {summary && (
                <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded bg-obsidian/60 border border-white/[0.06]">
                      <div className="text-[9px] font-mono text-silver-500">SAMPLED</div>
                      <div className="text-sm font-semibold text-white tabular-nums">{summary.totalSampled}</div>
                    </div>
                    <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/25">
                      <div className="text-[9px] font-mono text-emerald-300">ACCEPTED</div>
                      <div className="text-sm font-semibold text-emerald-200 tabular-nums">{summary.accepted}</div>
                    </div>
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/25">
                      <div className="text-[9px] font-mono text-amber-300">EXCLUDED</div>
                      <div className="text-sm font-semibold text-amber-200 tabular-nums">{summary.rejected}</div>
                    </div>
                  </div>

                  {Object.keys(summary.rejectionSummary).length > 0 && (
                    <div className="text-[11px] space-y-1">
                      <div className="text-[10px] font-mono text-silver-500 uppercase">Exclusion Reasons</div>
                      {Object.entries(summary.rejectionSummary).map(([reason, count]) => (
                        <div key={reason} className="flex items-center justify-between text-silver-400">
                          <span className="capitalize">{reason.replace(/-/g, ' ')}</span>
                          <span className="font-mono text-amber-300">{count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {lastReport && (
                <div className="p-3.5 rounded-lg bg-accent-blue/10 border border-accent-blue/30 space-y-3">
                  <div className="flex items-center gap-2 text-xs text-accent-cyan font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Report Ready • Score {lastReport.scores.ascendScore?.toFixed(1)}/10</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReportGenerated(lastReport)}
                    className="btn-primary w-full"
                  >
                    <FileBarChart2 className="w-4 h-4" />
                    <span>Open Full Analysis Report</span>
                  </button>
                </div>
              )}
            </div>

            <div className="glass-card p-4 text-[11px] text-silver-400 leading-relaxed space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-silver-500">Quality Tips</div>
              <p>• Use a well-lit, front-facing clip (5–20 s) at eye level.</p>
              <p>• Keep neutral expression; frames with tilted head, dim lighting, or multiple faces are excluded automatically.</p>
              <p>• Median aggregation stabilizes proportions against blinks and micro-movements.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
