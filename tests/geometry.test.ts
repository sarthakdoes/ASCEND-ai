import { describe, expect, it } from 'vitest';
import { analyzeGeometry } from '../src/engine/geometry';
import { LM } from '../src/engine/landmarks';
import { buildCanonicalFace } from './fixtures';

describe('Facial geometry analysis engine', () => {
  it('computes high symmetry on a balanced canonical face', () => {
    const face = buildCanonicalFace({ aspectRatio: 16 / 9 });
    const geo = analyzeGeometry(face, { aspectRatio: 16 / 9, yawDeg: 0 });
    expect(geo).not.toBeNull();
    expect(geo!.symmetry.score).toBeGreaterThan(8.5);
    expect(geo!.symmetry.overallDeviationPercent).toBeLessThan(0.5);
    expect(geo!.symmetry.areas.length).toBe(7);
  });

  it('reduces symmetry score when bilateral offset is introduced', () => {
    const symmetric = analyzeGeometry(buildCanonicalFace(), { aspectRatio: 16 / 9, yawDeg: 0 })!;
    const asymmetric = analyzeGeometry(buildCanonicalFace({ asymmetryShiftX: 0.045 }), {
      aspectRatio: 16 / 9,
      yawDeg: 0,
    })!;
    expect(asymmetric.symmetry.score!).toBeLessThan(symmetric.symmetry.score!);
    expect(asymmetric.symmetry.overallDeviationPercent!).toBeGreaterThan(
      symmetric.symmetry.overallDeviationPercent!
    );
  });

  it('is invariant to camera aspect ratio (16:9 vs 1:1 vs 4:3)', () => {
    const g169 = analyzeGeometry(buildCanonicalFace({ aspectRatio: 16 / 9 }), { aspectRatio: 16 / 9 })!;
    const g11 = analyzeGeometry(buildCanonicalFace({ aspectRatio: 1 }), { aspectRatio: 1 })!;
    const g43 = analyzeGeometry(buildCanonicalFace({ aspectRatio: 4 / 3 }), { aspectRatio: 4 / 3 })!;

    expect(g169.eyes.canthalTiltDeg).toBeCloseTo(g11.eyes.canthalTiltDeg!, 1);
    expect(g169.eyes.eyeWidthToHeightRatio).toBeCloseTo(g43.eyes.eyeWidthToHeightRatio!, 2);
    expect(g169.midface.midfaceRatio).toBeCloseTo(g11.midface.midfaceRatio!, 2);
    expect(g169.jawline.jawToCheekboneRatio).toBeCloseTo(g43.jawline.jawToCheekboneRatio!, 2);
  });

  it('classifies positive, neutral, and negative canthal tilt accurately and preserves tilt under roll', () => {
    const pos = analyzeGeometry(buildCanonicalFace({ canthalTiltDeg: 5.5 }), { aspectRatio: 16 / 9 })!;
    const posRolled = analyzeGeometry(buildCanonicalFace({ canthalTiltDeg: 5.5, rollDeg: 8 }), {
      aspectRatio: 16 / 9,
    })!;
    const neu = analyzeGeometry(buildCanonicalFace({ canthalTiltDeg: 0 }), { aspectRatio: 16 / 9 })!;
    const neg = analyzeGeometry(buildCanonicalFace({ canthalTiltDeg: -4.5 }), { aspectRatio: 16 / 9 })!;

    expect(pos.eyes.canthalTiltClass).toBe('positive');
    expect(posRolled.eyes.canthalTiltDeg).toBeCloseTo(pos.eyes.canthalTiltDeg!, 1);
    expect(neu.eyes.canthalTiltClass).toBe('neutral');
    expect(neg.eyes.canthalTiltClass).toBe('negative');
  });

  it('handles hairline visibility overrides honestly for facial thirds', () => {
    const face = buildCanonicalFace();
    const autoGeo = analyzeGeometry(face, { aspectRatio: 16 / 9, hairlineVisibleOverride: 'auto' })!;
    const coveredGeo = analyzeGeometry(face, {
      aspectRatio: 16 / 9,
      hairlineVisibleOverride: 'covered',
    })!;
    const visibleGeo = analyzeGeometry(face, {
      aspectRatio: 16 / 9,
      hairlineVisibleOverride: 'visible',
    })!;

    expect(autoGeo.thirds.confidence).toBe('low');
    expect(autoGeo.thirds.upperEstimated).toBe(true);
    expect(coveredGeo.thirds.upperRatio).toBeNull();
    expect(coveredGeo.thirds.metrics.find((m) => m.id === 'thirds-upper')?.available).toBe(false);
    expect(visibleGeo.thirds.confidence).toBe('medium');
  });

  it('computes facial fifths summing to ~100%', () => {
    const geo = analyzeGeometry(buildCanonicalFace(), { aspectRatio: 16 / 9 })!;
    const seg = geo.fifths.segments!;
    const sum = seg.rightOuter + seg.rightEye + seg.intercanthal + seg.leftEye + seg.leftOuter;
    expect(sum).toBeCloseTo(100, 0);
    expect(geo.fifths.score).toBeGreaterThan(8.5);
  });

  it('marks frontal gonial angle, forward growth, and nasolabial angle as unavailable', () => {
    const frontal = analyzeGeometry(buildCanonicalFace(), { aspectRatio: 16 / 9, viewMode: 'frontal' })!;
    expect(frontal.jawline.gonialAngleAvailable).toBe(false);
    expect(frontal.jawline.gonialAngleEstimateDeg).toBeNull();
    expect(frontal.nose.nasolabialAngleDeg).toBeNull();
    expect(
      frontal.midface.metrics.find((m) => m.id === 'midface-forward-growth')?.available
    ).toBe(false);
  });

  it('returns null or excludes metrics cleanly on missing or NaN landmarks', () => {
    expect(analyzeGeometry([], { aspectRatio: 16 / 9 })).toBeNull();

    const corrupted = buildCanonicalFace();
    corrupted[LM.RIGHT_ZYGOMA] = { x: Number.NaN, y: 0.5, z: 0 };
    expect(analyzeGeometry(corrupted, { aspectRatio: 16 / 9 })).toBeNull();
  });
});
