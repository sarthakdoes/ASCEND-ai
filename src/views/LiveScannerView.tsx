import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  AlertCircle,
  Loader2,
  FileBarChart2,
  Eye,
  RotateCcw,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import type {
  AnalysisReport,
  AppSettings,
  FrameAnalysisResult,
  GeometricAnalysis,
  NormalizedLandmark,
  OverlaySettings,
  QualityAssessment,
  ScoreResult,
} from '../types/analysis';
import { faceLandmarkerManager } from '../engine/mediapipe';
import { evaluateLightingFromRgba } from '../engine/quality';
import { analyzeSingleFrame } from '../engine/analyzer';
import { TemporalScoreSmoother, aggregateAnalyses, getCommunityTier } from '../engine/scoring';
import { buildAnalysisReport } from '../engine/reportGenerator';
import { FaceOverlayCanvas } from '../components/FaceOverlayCanvas';
import { ScoreRing } from '../components/ScoreRing';
import { StatusPill } from '../components/StatusPill';
import { AgePrivacyGate } from '../components/AgePrivacyGate';

interface LiveScannerViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  onReportGenerated: (report: AnalysisReport) => void;
}

const CAPTURE_TARGET_FRAMES = 22;

export function LiveScannerView({
  settings,
  onUpdateSettings,
  onReportGenerated,
}: LiveScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectRef = useRef<number>(0);
  const smootherRef = useRef(new TemporalScoreSmoother(0.18, 9));
  const capturedSamplesRef = useRef<
    Array<{ geometry: GeometricAnalysis; quality: QualityAssessment; scores: ScoreResult }>
  >([]);
  const rejectedCountRef = useRef<number>(0);
  const rejectionSummaryRef = useRef<Record<string, number>>({});
  const capturingRef = useRef<boolean>(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [delegateUsed, setDelegateUsed] = useState<'GPU' | 'CPU' | 'unknown'>('unknown');
  const [displaySize, setDisplaySize] = useState({ w: 640, h: 480 });
  const [videoSize, setVideoSize] = useState({ w: 1280, h: 720 });
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[] | null>(null);
  const [latestFrame, setLatestFrame] = useState<FrameAnalysisResult | null>(null);
  const [smoothedScores, setSmoothedScores] = useState<ScoreResult | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [validBufferCount, setValidBufferCount] = useState(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    capturingRef.current = false;
    setCapturing(false);
    setCameraActive(false);
    setLandmarks(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => stopCamera, [stopCamera]);

  // Measure container size for pixel-accurate overlay alignment
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDisplaySize({
          w: Math.max(1, entry.contentRect.width),
          h: Math.max(1, entry.contentRect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [settings.ageConfirmed18Plus]);

  // Enumerate cameras when permitted
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === 'videoinput'));
    } catch {
      // Ignore enumeration errors
    }
  }, []);

  const finalizeReport = useCallback(() => {
    const samples = capturedSamplesRef.current;
    const aggregated = aggregateAnalyses(samples);
    if (!aggregated) {
      setError('Not enough valid frontal frames captured yet. Hold steady with good lighting.');
      return;
    }

    // Always capture an in-memory snapshot for the active report & PDF/PNG/JPG exports.
    // Persistence to disk in History remains strictly gated by settings.saveSnapshotOptIn.
    let snapshotDataUrl: string | undefined;
    if (videoRef.current && videoRef.current.readyState >= 2) {
      try {
        const snap = document.createElement('canvas');
        const targetW = 480;
        snap.width = targetW;
        snap.height = Math.round(
          (targetW * videoRef.current.videoHeight) / Math.max(1, videoRef.current.videoWidth)
        );
        const sctx = snap.getContext('2d');
        if (sctx) {
          if (settings.overlays.mirrorCamera) {
            sctx.translate(snap.width, 0);
            sctx.scale(-1, 1);
          }
          sctx.drawImage(videoRef.current, 0, 0, snap.width, snap.height);
          snapshotDataUrl = snap.toDataURL('image/jpeg', 0.88);
        }
      } catch {
        // Ignore snapshot capture issues
      }
    }

    const report = buildAnalysisReport({
      source: 'live-webcam',
      sourceLabel: `Live Camera Scan (${samples.length} frames)`,
      framesAnalyzed: samples.length,
      framesRejected: rejectedCountRef.current,
      rejectionSummary: { ...rejectionSummaryRef.current },
      delegateUsed: faceLandmarkerManager.getDelegate(),
      quality: aggregated.quality,
      geometry: aggregated.geometry,
      scores: aggregated.scores,
      snapshotDataUrl,
    });

    capturingRef.current = false;
    setCapturing(false);
    setCaptureProgress(0);
    onReportGenerated(report);
  }, [onReportGenerated, settings.overlays.mirrorCamera]);

  const startCamera = useCallback(async () => {
    setError(null);
    setStarting(true);
    smootherRef.current.reset();
    capturedSamplesRef.current = [];
    rejectedCountRef.current = 0;
    rejectionSummaryRef.current = {};
    setValidBufferCount(0);
    setCaptureProgress(0);
    setLatestFrame(null);
    setSmoothedScores(null);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Webcam API unavailable in this environment.');
      }

      // Initialize MediaPipe first (GPU -> CPU fallback)
      await faceLandmarkerManager.ensureReady('VIDEO', settings.preferredDelegate);
      setDelegateUsed(faceLandmarkerManager.getDelegate());

      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          deviceId: settings.preferredCameraId ? { exact: settings.preferredCameraId } : undefined,
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: settings.preferredCameraId ? undefined : 'user',
        },
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        // Retry without exact device constraint in case saved camera was unplugged
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('Video element failed to mount.');
      }
      video.srcObject = stream;
      await video.play();
      setVideoSize({ w: video.videoWidth || 1280, h: video.videoHeight || 720 });
      setCameraActive(true);
      await refreshDevices();

      if (!sampleCanvasRef.current) {
        sampleCanvasRef.current = document.createElement('canvas');
        sampleCanvasRef.current.width = 160;
        sampleCanvasRef.current.height = 90;
      }

      const loop = (now: number) => {
        const v = videoRef.current;
        if (!v || !streamRef.current) return;

        // Throttle landmark & lighting evaluation (~10 Hz) while rendering smoothly
        if (v.readyState >= 2 && now - lastDetectRef.current >= 95) {
          lastDetectRef.current = now;
          const vw = v.videoWidth || 1280;
          const vh = v.videoHeight || 720;
          setVideoSize((prev) => (prev.w === vw && prev.h === vh ? prev : { w: vw, h: vh }));

          try {
            const res = faceLandmarkerManager.detectVideoFrame(v, now);
            const faceCount = res?.faceLandmarks.length ?? 0;
            const primaryLm = faceCount === 1 ? res!.faceLandmarks[0] : faceCount > 1 ? res!.faceLandmarks[0] : null;
            const matrix =
              faceCount === 1 && res?.facialTransformationMatrixes?.[0]
                ? res.facialTransformationMatrixes[0]
                : null;

            // Real lighting evaluation from downscaled frame buffer
            let lighting;
            const sc = sampleCanvasRef.current;
            if (sc) {
              const sctx = sc.getContext('2d', { willReadFrequently: true });
              if (sctx) {
                sctx.drawImage(v, 0, 0, sc.width, sc.height);
                const img = sctx.getImageData(0, 0, sc.width, sc.height);
                lighting = evaluateLightingFromRgba(img.data, sc.width, sc.height, primaryLm ?? undefined);
              }
            }

            const analysis = analyzeSingleFrame({
              timestampMs: now,
              landmarks: primaryLm,
              faceCount,
              aspectRatio: vw / vh,
              lighting,
              transformationMatrix: matrix,
              hairlineVisibleOverride: settings.hairlineVisibleOverride,
            });

            setLandmarks(primaryLm);
            setLatestFrame(analysis);

            if (analysis.scores && !analysis.scores.suppressed && analysis.geometry) {
              const smoothed = smootherRef.current.smooth(analysis.scores);
              setSmoothedScores(smoothed);

              // Maintain rolling valid sample buffer (up to 45 frames)
              capturedSamplesRef.current.push({
                geometry: analysis.geometry,
                quality: analysis.quality,
                scores: analysis.scores,
              });
              if (!capturingRef.current && capturedSamplesRef.current.length > 45) {
                capturedSamplesRef.current.shift();
              }
              setValidBufferCount(capturedSamplesRef.current.length);

              if (capturingRef.current) {
                const count = capturedSamplesRef.current.length;
                setCaptureProgress(Math.min(100, Math.round((count / CAPTURE_TARGET_FRAMES) * 100)));
                if (count >= CAPTURE_TARGET_FRAMES) {
                  finalizeReport();
                  return;
                }
              }
            } else {
              if (capturingRef.current) {
                rejectedCountRef.current += 1;
                for (const iss of analysis.quality.issues) {
                  rejectionSummaryRef.current[iss] = (rejectionSummaryRef.current[iss] ?? 0) + 1;
                }
              }
              setSmoothedScores(analysis.scores);
            }
          } catch (detErr) {
            console.warn('Frame analysis error:', detErr);
          }
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCamera();
      const rawMsg = err instanceof Error ? err.message : 'Unable to start camera.';
      if (rawMsg.toLowerCase().includes('permission') || rawMsg.toLowerCase().includes('notallowed')) {
        setError('Camera permission was denied. Enable webcam access for ASCEND in Windows Privacy Settings → Camera.');
      } else if (rawMsg.toLowerCase().includes('notfound') || rawMsg.toLowerCase().includes('device')) {
        setError('No webcam was detected on this PC. Connect a camera or use Video & Photo Analysis.');
      } else {
        setError(rawMsg);
      }
    } finally {
      setStarting(false);
    }
  }, [
    finalizeReport,
    refreshDevices,
    settings.hairlineVisibleOverride,
    settings.preferredCameraId,
    settings.preferredDelegate,
    stopCamera,
  ]);

  const startTimedCapture = () => {
    capturedSamplesRef.current = [];
    rejectedCountRef.current = 0;
    rejectionSummaryRef.current = {};
    setValidBufferCount(0);
    setCaptureProgress(0);
    capturingRef.current = true;
    setCapturing(true);
  };

  const toggleOverlay = (key: keyof OverlaySettings) => {
    onUpdateSettings({
      overlays: { ...settings.overlays, [key]: !settings.overlays[key] },
    });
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

  const q = latestFrame?.quality;
  const liveScore = smoothedScores?.ascendScore ?? null;
  const isSuppressed = !smoothedScores || smoothedScores.suppressed;

  return (
    <div className="p-5 xl:p-6 h-full flex flex-col gap-4 max-w-[1440px] mx-auto">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">Live Biometric Scanner</h1>
          <p className="text-xs text-silver-500">
            Real-time 478-landmark tracking • Throttled analysis with temporal score smoothing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {devices.length > 1 && (
            <select
              value={settings.preferredCameraId}
              onChange={(e) => onUpdateSettings({ preferredCameraId: e.target.value })}
              className="bg-charcoal-850 border border-white/[0.08] rounded-lg px-2.5 py-2 text-xs text-silver-200 focus:outline-none focus:border-accent-blue/50"
            >
              <option value="">Default Camera</option>
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          )}

          {!cameraActive ? (
            <button type="button" onClick={startCamera} disabled={starting} className="btn-primary">
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{starting ? 'Initializing Engine…' : 'Activate Webcam'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={startTimedCapture}
                disabled={capturing}
                className="btn-primary"
              >
                <Sparkles className="w-4 h-4" />
                <span>{capturing ? `Capturing ${captureProgress}%` : 'Capture Full Report'}</span>
              </button>
              <button
                type="button"
                onClick={finalizeReport}
                disabled={validBufferCount < 1}
                className="btn-secondary"
              >
                <FileBarChart2 className="w-4 h-4 text-accent-cyan" />
                <span>Use Buffered ({validBufferCount})</span>
              </button>
              <button type="button" onClick={stopCamera} className="btn-secondary text-rose-300 hover:text-rose-200">
                <CameraOff className="w-4 h-4" />
                <span>Stop</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split: Camera Stage + Telemetry Side Panel */}
      <div className="flex-1 min-h-[460px] grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Camera Feed */}
        <div className="lg:col-span-8 glass-panel p-2.5 flex flex-col gap-2.5 overflow-hidden">
          <div
            ref={containerRef}
            className="relative flex-1 min-h-[380px] rounded-lg overflow-hidden bg-obsidian border border-white/[0.06] flex items-center justify-center"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${settings.overlays.mirrorCamera ? '-scale-x-100' : ''} ${
                cameraActive ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {cameraActive && (
              <FaceOverlayCanvas
                landmarks={landmarks}
                videoWidth={videoSize.w}
                videoHeight={videoSize.h}
                displayWidth={displaySize.w}
                displayHeight={displaySize.h}
                overlays={settings.overlays}
                fitMode="cover"
                suitableForScoring={Boolean(q?.suitableForScoring)}
              />
            )}

            {/* Idle Overlay */}
            {!cameraActive && !starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-grid-subtle bg-grid">
                <div className="w-16 h-16 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center mb-4">
                  <Camera className="w-7 h-7 text-accent-cyan" />
                </div>
                <h2 className="text-base font-semibold text-white">Camera Ready</h2>
                <p className="text-xs text-silver-400 mt-1 max-w-sm leading-relaxed">
                  Face a soft light source, sit at arm&apos;s length, and keep a relaxed neutral
                  expression. No footage ever leaves this PC.
                </p>
                <button type="button" onClick={startCamera} className="btn-primary mt-5">
                  <Camera className="w-4 h-4" />
                  <span>Activate Webcam</span>
                </button>
              </div>
            )}

            {starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-obsidian/90 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-accent-cyan" />
                <div className="text-xs font-mono text-silver-300">
                  Loading offline MediaPipe Face Landmarker…
                </div>
              </div>
            )}

            {/* Live Framing Oval & Guidance Prompt */}
            {cameraActive && (
              <>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div
                    className={`w-[220px] sm:w-[255px] h-[290px] sm:h-[330px] rounded-[50%] border border-dashed transition-colors ${
                      q?.suitableForScoring
                        ? 'border-emerald-400/45 shadow-[0_0_24px_rgba(52,211,153,0.12)]'
                        : 'border-amber-400/45'
                    }`}
                  />
                </div>

                {/* Top Status Bar */}
                <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-obsidian/80 backdrop-blur-md border border-white/[0.1] text-[10px] font-mono text-silver-200">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        q?.suitableForScoring ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                      }`}
                    />
                    <span>{q?.suitableForScoring ? 'TRACKING LOCKED' : 'ADJUST POSITION'}</span>
                    {delegateUsed !== 'unknown' && (
                      <span className="text-silver-500">• {delegateUsed}</span>
                    )}
                  </div>
                  <div className="px-2.5 py-1 rounded-full bg-obsidian/80 backdrop-blur-md border border-white/[0.1] text-[10px] font-mono text-silver-300 tabular-nums">
                    QUALITY {q?.overallQualityScore ?? 0}%
                  </div>
                </div>

                {/* Bottom Live Guidance Prompt */}
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-col items-center gap-2">
                  {capturing && (
                    <div className="w-full max-w-sm bg-obsidian/85 backdrop-blur-md border border-accent-blue/40 rounded-lg p-2">
                      <div className="flex items-center justify-between text-[10px] font-mono text-accent-cyan mb-1">
                        <span>COLLECTING STABLE FRAMES</span>
                        <span>{captureProgress}%</span>
                      </div>
                      <div className="h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-accent-cyan to-accent-violet transition-all duration-150"
                          style={{ width: `${captureProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <div
                    className={`px-4 py-1.5 rounded-full backdrop-blur-md border text-xs font-medium flex items-center gap-2 ${
                      q?.suitableForScoring
                        ? 'bg-emerald-950/75 border-emerald-500/35 text-emerald-200'
                        : 'bg-amber-950/80 border-amber-500/40 text-amber-100'
                    }`}
                  >
                    {q?.suitableForScoring ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{q?.primaryPrompt ?? 'Initializing tracker…'}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Overlay toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 text-[11px] text-silver-500">
              <Eye className="w-3.5 h-3.5" />
              <span>Overlays:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['showMesh', 'Mesh'],
                  ['showContours', 'Contours'],
                  ['showMidline', 'Midline'],
                  ['showThirds', 'Thirds'],
                  ['showFifths', 'Fifths'],
                  ['mirrorCamera', 'Mirror'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleOverlay(key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                    settings.overlays[key]
                      ? 'bg-accent-blue/20 border-accent-blue/40 text-accent-cyan'
                      : 'bg-white/[0.02] border-white/[0.06] text-silver-500 hover:text-silver-200'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  smootherRef.current.reset();
                  capturedSamplesRef.current = [];
                  setValidBufferCount(0);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-mono border border-white/[0.06] text-silver-400 hover:text-white inline-flex items-center gap-1"
                title="Reset smoothing buffer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Telemetry Column */}
        <div className="lg:col-span-4 flex flex-col gap-3.5">
          <div className="glass-panel p-5 flex flex-col items-center">
            <ScoreRing
              score={liveScore}
              suppressed={isSuppressed}
              size={168}
              label="LIVE ASCEND"
              sublabel={
                !isSuppressed && smoothedScores
                  ? `${smoothedScores.ascendPercent}% • ${smoothedScores.confidenceScore}% conf.`
                  : 'WAITING FOR ALIGNMENT'
              }
            />
            {!isSuppressed && smoothedScores && (() => {
              const tier = smoothedScores.communityTier ?? getCommunityTier(liveScore);
              return tier ? (
                <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent-blue/15 border border-accent-blue/35 text-[11px]">
                  <span className="font-semibold text-white">{tier.shortLabel}</span>
                  <span className="text-silver-600">•</span>
                  <span className="font-mono text-[10px] text-accent-cyan">{tier.pslApprox}</span>
                </div>
              ) : null;
            })()}
            <p className="text-[10px] text-center text-silver-500 mt-3 leading-relaxed">
              Smoothed across recent valid frames. Subjective geometric estimate — not a measure of
              human worth.
            </p>
          </div>

          <div className="glass-panel p-4 space-y-2">
            <div className="text-[10px] font-mono tracking-[0.14em] text-silver-500 uppercase mb-1">
              Scan Diagnostics
            </div>
            <StatusPill
              label="Face Detection"
              value={!q ? 'IDLE' : q.faceCount === 1 ? '1 ADULT' : q.faceCount > 1 ? 'MULTI' : 'NONE'}
              tone={!q ? 'neutral' : q.faceCount === 1 ? 'good' : 'bad'}
            />
            <StatusPill
              label="Lighting"
              value={!q ? '—' : q.lighting.status}
              tone={
                !q
                  ? 'neutral'
                  : q.lighting.status === 'good'
                    ? 'good'
                    : q.lighting.status === 'uneven'
                      ? 'warn'
                      : q.lighting.status === 'unknown'
                        ? 'neutral'
                        : 'bad'
              }
            />
            <StatusPill
              label="Framing"
              value={!q ? '—' : q.framing.status}
              tone={!q ? 'neutral' : q.framing.status === 'optimal' ? 'good' : 'warn'}
            />
            <StatusPill
              label="Head Pose"
              value={!q ? '—' : q.pose.orientation}
              tone={!q ? 'neutral' : q.pose.orientation === 'frontal' || q.pose.orientation === 'slight-turn' ? 'good' : 'warn'}
            />
            {q && q.faceCount >= 1 && (
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono text-[10px]">
                <div className="p-1.5 rounded bg-obsidian/60 border border-white/[0.05]">
                  <div className="text-silver-500">YAW</div>
                  <div className="text-silver-100 tabular-nums">{q.pose.yawDeg.toFixed(1)}°</div>
                </div>
                <div className="p-1.5 rounded bg-obsidian/60 border border-white/[0.05]">
                  <div className="text-silver-500">PITCH</div>
                  <div className="text-silver-100 tabular-nums">{q.pose.pitchDeg.toFixed(1)}°</div>
                </div>
                <div className="p-1.5 rounded bg-obsidian/60 border border-white/[0.05]">
                  <div className="text-silver-500">ROLL</div>
                  <div className="text-silver-100 tabular-nums">{q.pose.rollDeg.toFixed(1)}°</div>
                </div>
              </div>
            )}
          </div>

          <div className="glass-panel p-4 flex-1 overflow-y-auto max-h-[260px]">
            <div className="text-[10px] font-mono tracking-[0.14em] text-silver-500 uppercase mb-2.5">
              Live Breakdown
            </div>
            <div className="space-y-2">
              {(smoothedScores?.categories ?? []).slice(0, 8).map((c) => (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-silver-300 truncate">{c.label}</span>
                    <span className="font-mono text-silver-100 tabular-nums">
                      {c.score !== null && !isSuppressed ? c.score.toFixed(1) : '—'}
                    </span>
                  </div>
                  <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-accent-blue to-accent-violet transition-all duration-300"
                      style={{ width: c.score !== null && !isSuppressed ? `${c.score * 10}%` : '0%' }}
                    />
                  </div>
                </div>
              ))}
              {!smoothedScores && (
                <p className="text-[11px] text-silver-500">
                  Activate the camera to stream live geometric ratings across all 9 categories.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
