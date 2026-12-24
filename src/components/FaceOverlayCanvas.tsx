import { useEffect, useRef } from 'react';
import type { NormalizedLandmark, OverlaySettings } from '../types/analysis';
import { CONTOURS, LM } from '../engine/landmarks';

interface FaceOverlayCanvasProps {
  landmarks: readonly NormalizedLandmark[] | null;
  videoWidth: number;
  videoHeight: number;
  displayWidth: number;
  displayHeight: number;
  overlays: OverlaySettings;
  fitMode?: 'contain' | 'cover';
  suitableForScoring?: boolean;
}

/**
 * Computes exact rendered rectangle for a video inside its container so landmarks
 * stay locked to facial features regardless of aspect ratio or resize.
 */
function computeMediaRect(
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  fitMode: 'contain' | 'cover'
) {
  if (vw <= 0 || vh <= 0 || cw <= 0 || ch <= 0) {
    return { offsetX: 0, offsetY: 0, drawW: cw, drawH: ch };
  }
  const vRatio = vw / vh;
  const cRatio = cw / ch;
  let drawW = cw;
  let drawH = ch;

  if (fitMode === 'cover') {
    if (vRatio > cRatio) {
      drawH = ch;
      drawW = ch * vRatio;
    } else {
      drawW = cw;
      drawH = cw / vRatio;
    }
  } else {
    if (vRatio > cRatio) {
      drawW = cw;
      drawH = cw / vRatio;
    } else {
      drawH = ch;
      drawW = ch * vRatio;
    }
  }
  return {
    offsetX: (cw - drawW) * 0.5,
    offsetY: (ch - drawH) * 0.5,
    drawW,
    drawH,
  };
}

export function FaceOverlayCanvas({
  landmarks,
  videoWidth,
  videoHeight,
  displayWidth,
  displayHeight,
  overlays,
  fitMode = 'cover',
  suitableForScoring = false,
}: FaceOverlayCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(displayWidth));
    const h = Math.max(1, Math.round(displayHeight));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!landmarks || landmarks.length < 468) return;

    const rect = computeMediaRect(videoWidth, videoHeight, w, h, fitMode);
    const project = (idx: number) => {
      const lm = landmarks[idx];
      if (!lm) return null;
      const nx = overlays.mirrorCamera ? 1 - lm.x : lm.x;
      return {
        x: rect.offsetX + nx * rect.drawW,
        y: rect.offsetY + lm.y * rect.drawH,
      };
    };

    const accent = suitableForScoring ? 'rgba(56, 189, 248, 0.85)' : 'rgba(251, 191, 36, 0.8)';
    const violet = suitableForScoring ? 'rgba(139, 92, 246, 0.72)' : 'rgba(251, 191, 36, 0.55)';

    // Subtle full facial landmark constellation mesh
    if (overlays.showMesh) {
      ctx.fillStyle = suitableForScoring ? 'rgba(148, 210, 255, 0.36)' : 'rgba(253, 224, 71, 0.28)';
      for (let i = 0; i < Math.min(landmarks.length, 468); i += 2) {
        const p = project(i);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const strokePath = (indices: readonly number[], color: string, width = 1.25) => {
      ctx.beginPath();
      let started = false;
      for (const idx of indices) {
        const p = project(idx);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      if (!started) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    // Major anatomical contours
    if (overlays.showContours) {
      strokePath(CONTOURS.FACE_OVAL, 'rgba(148, 163, 184, 0.32)', 1);
      strokePath(CONTOURS.JAWLINE, violet, 1.6);
      strokePath(CONTOURS.RIGHT_EYE, accent, 1.35);
      strokePath(CONTOURS.LEFT_EYE, accent, 1.35);
      strokePath(CONTOURS.RIGHT_BROW, 'rgba(220, 225, 234, 0.55)', 1.2);
      strokePath(CONTOURS.LEFT_BROW, 'rgba(220, 225, 234, 0.55)', 1.2);
      strokePath(CONTOURS.NOSE_BRIDGE, 'rgba(186, 230, 253, 0.65)', 1.2);
      strokePath(CONTOURS.NOSE_BASE, 'rgba(186, 230, 253, 0.6)', 1.1);
      strokePath(CONTOURS.LIPS_OUTER, 'rgba(167, 139, 250, 0.72)', 1.25);

      // Iris centers when available
      if (landmarks.length > LM.LEFT_IRIS_CENTER) {
        strokePath(CONTOURS.RIGHT_IRIS, 'rgba(56, 189, 248, 0.7)', 1);
        strokePath(CONTOURS.LEFT_IRIS, 'rgba(56, 189, 248, 0.7)', 1);
        for (const irisIdx of [LM.RIGHT_IRIS_CENTER, LM.LEFT_IRIS_CENTER]) {
          const p = project(irisIdx);
          if (!p) continue;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Facial symmetry vertical reference line
    if (overlays.showMidline) {
      const rOut = project(LM.RIGHT_EYE_OUTER);
      const lOut = project(LM.LEFT_EYE_OUTER);
      const rGon = project(LM.RIGHT_GONION);
      const lGon = project(LM.LEFT_GONION);
      const forehead = project(LM.FOREHEAD_TOP);
      const menton = project(LM.MENTON);

      if (rOut && lOut && rGon && lGon && forehead && menton) {
        const topMid = { x: (rOut.x + lOut.x) * 0.5, y: (rOut.y + lOut.y) * 0.5 };
        const botMid = { x: (rGon.x + lGon.x) * 0.5, y: (rGon.y + lGon.y) * 0.5 };
        const dx = botMid.x - topMid.x;
        const dy = botMid.y - topMid.y;
        const len = Math.hypot(dx, dy);
        if (len > 10) {
          const ux = dx / len;
          const uy = dy / len;
          const faceSpan = Math.hypot(menton.x - forehead.x, menton.y - forehead.y);
          const p1 = { x: topMid.x - ux * faceSpan * 0.45, y: topMid.y - uy * faceSpan * 0.45 };
          const p2 = { x: botMid.x + ux * faceSpan * 0.42, y: botMid.y + uy * faceSpan * 0.42 };
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Horizontal Facial Thirds lines
    if (overlays.showThirds) {
      const rZyg = project(LM.RIGHT_ZYGOMA);
      const lZyg = project(LM.LEFT_ZYGOMA);
      if (rZyg && lZyg) {
        const xMin = Math.min(rZyg.x, lZyg.x) - 24;
        const xMax = Math.max(rZyg.x, lZyg.x) + 24;
        const lines = [
          { idx: LM.FOREHEAD_TOP, label: 'HAIRLINE*' },
          { idx: LM.GLABELLA, label: 'GLABELLA' },
          { idx: LM.SUBNASALE, label: 'SUBNASALE' },
          { idx: LM.MENTON, label: 'MENTON' },
        ];
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.font = '600 9px Consolas, monospace';
        ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
        ctx.lineWidth = 1;
        for (const item of lines) {
          const p = project(item.idx);
          if (!p) continue;
          ctx.beginPath();
          ctx.moveTo(xMin, p.y);
          ctx.lineTo(xMax, p.y);
          ctx.stroke();
          ctx.fillText(item.label, xMax + 5, p.y + 3);
        }
        ctx.restore();
      }
    }

    // Vertical Facial Fifths lines
    if (overlays.showFifths) {
      const forehead = project(LM.FOREHEAD_TOP);
      const menton = project(LM.MENTON);
      if (forehead && menton) {
        const yMin = forehead.y - 16;
        const yMax = menton.y + 16;
        const indices = [
          LM.RIGHT_ZYGOMA,
          LM.RIGHT_EYE_OUTER,
          LM.RIGHT_EYE_INNER,
          LM.LEFT_EYE_INNER,
          LM.LEFT_EYE_OUTER,
          LM.LEFT_ZYGOMA,
        ];
        ctx.save();
        ctx.setLineDash([2, 4]);
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.48)';
        ctx.lineWidth = 1;
        for (const idx of indices) {
          const p = project(idx);
          if (!p) continue;
          ctx.beginPath();
          ctx.moveTo(p.x, yMin);
          ctx.lineTo(p.x, yMax);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [landmarks, videoWidth, videoHeight, displayWidth, displayHeight, overlays, fitMode, suitableForScoring]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: displayWidth, height: displayHeight }}
      className="pointer-events-none absolute inset-0"
    />
  );
}
