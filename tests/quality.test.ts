import { describe, expect, it } from 'vitest';
import { assessFrameQuality, evaluateLightingFromRgba } from '../src/engine/quality';
import { LM } from '../src/engine/landmarks';
import { buildCanonicalFace } from './fixtures';

function solidRgba(r: number, g: number, b: number, width = 80, height = 60): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const jitter = (i % 7) * 5;
    buf[i * 4] = Math.min(255, Math.max(0, r + jitter));
    buf[i * 4 + 1] = Math.min(255, Math.max(0, g + jitter));
    buf[i * 4 + 2] = Math.min(255, Math.max(0, b + jitter));
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

describe('Frame quality & visibility gating', () => {
  it('accepts a centered, well-lit frontal single adult face', () => {
    const face = buildCanonicalFace({ scale: 0.52 });
    const lighting = evaluateLightingFromRgba(solidRgba(125, 120, 118), 80, 60, face);
    // Boost contrast with checkerboard brightness
    const q = assessFrameQuality({
      landmarks: face,
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: { ...lighting, contrastStdDev: 40, status: 'good' },
    });
    expect(q.suitableForScoring).toBe(true);
    expect(q.issues).toEqual([]);
    expect(q.overallQualityScore).toBeGreaterThan(85);
  });

  it('rejects no-face and multiple-face frames', () => {
    const noFace = assessFrameQuality({ landmarks: null, faceCount: 0, aspectRatio: 16 / 9 });
    expect(noFace.suitableForScoring).toBe(false);
    expect(noFace.issues).toContain('no-face');

    const multi = assessFrameQuality({
      landmarks: buildCanonicalFace(),
      faceCount: 2,
      aspectRatio: 16 / 9,
    });
    expect(multi.suitableForScoring).toBe(false);
    expect(multi.issues).toContain('multiple-faces');
  });

  it('detects too-far, too-close, rotated head, and tilted roll', () => {
    const far = assessFrameQuality({
      landmarks: buildCanonicalFace({ scale: 0.16 }),
      faceCount: 1,
      aspectRatio: 16 / 9,
    });
    expect(far.suitableForScoring).toBe(false);
    expect(far.issues).toContain('too-far');

    const close = assessFrameQuality({
      landmarks: buildCanonicalFace({ scale: 0.94 }),
      faceCount: 1,
      aspectRatio: 16 / 9,
    });
    expect(close.suitableForScoring).toBe(false);
    expect(close.issues).toContain('too-close');

    const rotated = assessFrameQuality({
      landmarks: buildCanonicalFace({ yawOffset: 0.11 }),
      faceCount: 1,
      aspectRatio: 16 / 9,
    });
    expect(rotated.suitableForScoring).toBe(false);
    expect(rotated.issues).toContain('rotated-yaw');

    const tilted = assessFrameQuality({
      landmarks: buildCanonicalFace({ rollDeg: 18 }),
      faceCount: 1,
      aspectRatio: 16 / 9,
    });
    expect(tilted.suitableForScoring).toBe(false);
    expect(tilted.issues).toContain('tilted-roll');
  });

  it('detects dim and overexposed frames from RGBA pixels', () => {
    const face = buildCanonicalFace();
    const dark = evaluateLightingFromRgba(solidRgba(18, 18, 20), 80, 60, face);
    expect(dark.status).toBe('dim');

    const bright = evaluateLightingFromRgba(solidRgba(240, 240, 245), 80, 60, face);
    expect(bright.status).toBe('harsh');

    const qDark = assessFrameQuality({
      landmarks: face,
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: dark,
    });
    expect(qDark.suitableForScoring).toBe(false);
    expect(qDark.issues).toContain('low-light');
  });

  it('flags obstruction when core landmarks lose visibility', () => {
    const face = buildCanonicalFace();
    face[LM.RIGHT_ALAR].visibility = 0.1;
    face[LM.MOUTH_RIGHT].visibility = 0.2;
    face[LM.LEFT_EYE_OUTER].visibility = 0.1;
    const q = assessFrameQuality({ landmarks: face, faceCount: 1, aspectRatio: 16 / 9 });
    expect(q.suitableForScoring).toBe(false);
    expect(q.issues).toContain('obstructed');
  });

  it('ignores unpopulated visibility: 0 emitted by MediaPipe FaceLandmarker', () => {
    const face = buildCanonicalFace({ scale: 0.52 }).map((lm) => ({ ...lm, visibility: 0 }));
    const q = assessFrameQuality({
      landmarks: face,
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: { averageLuminance: 128, contrastStdDev: 38, leftRightBalance: 0.92, status: 'good' },
    });
    expect(q.suitableForScoring).toBe(true);
    expect(q.obstructionDetected).toBe(false);
    expect(q.issues).not.toContain('missing-landmarks');
    expect(q.issues).not.toContain('obstructed');
  });
});
