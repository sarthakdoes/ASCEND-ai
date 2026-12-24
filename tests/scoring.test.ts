import { describe, expect, it } from 'vitest';
import {
  ASCEND_WEIGHTS,
  COMMUNITY_TIER_SCALE,
  TemporalScoreSmoother,
  aggregateAnalyses,
  calculateScores,
  getCommunityTier,
} from '../src/engine/scoring';
import { analyzeSingleFrame } from '../src/engine/analyzer';
import { buildAnalysisReport } from '../src/engine/reportGenerator';
import { buildCanonicalFace } from './fixtures';

describe('ASCEND scoring engine', () => {
  it('defines exact category weights summing to 100%', () => {
    const sum = ASCEND_WEIGHTS.reduce((acc, w) => acc + w.weight, 0);
    expect(sum).toBeCloseTo(1.0, 6);
  });

  it('computes bounded, non-NaN scores and avoids giving 10.0 solely for symmetry', () => {
    const result = analyzeSingleFrame({
      timestampMs: 0,
      landmarks: buildCanonicalFace(),
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: { averageLuminance: 132, contrastStdDev: 38, leftRightBalance: 0.94, status: 'good' },
    });

    expect(result.scores).not.toBeNull();
    expect(result.scores!.suppressed).toBe(false);
    expect(result.scores!.ascendScore).not.toBeNull();
    expect(result.scores!.ascendScore!).toBeGreaterThan(5);
    expect(result.scores!.ascendScore!).toBeLessThanOrEqual(9.6);
    expect(Number.isFinite(result.scores!.ascendScore!)).toBe(true);
    expect(result.scores!.effectiveWeightCoverage).toBe(100);
  });

  it('suppresses scores cleanly when quality gates fail', () => {
    const badPose = analyzeSingleFrame({
      timestampMs: 0,
      landmarks: buildCanonicalFace({ rollDeg: 25 }),
      faceCount: 1,
      aspectRatio: 16 / 9,
    });
    expect(badPose.scores!.suppressed).toBe(true);
    expect(badPose.scores!.ascendScore).toBeNull();

    const empty = calculateScores(null, badPose.quality);
    expect(empty.suppressed).toBe(true);
    expect(empty.ascendScore).toBeNull();
  });

  it('smooths live score jitter across frames', () => {
    const smoother = new TemporalScoreSmoother(0.2, 5);
    const base = analyzeSingleFrame({
      timestampMs: 0,
      landmarks: buildCanonicalFace(),
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: { averageLuminance: 132, contrastStdDev: 38, leftRightBalance: 0.94, status: 'good' },
    }).scores!;

    const s1 = smoother.smooth({ ...base, ascendScore: 7.4 });
    const s2 = smoother.smooth({ ...base, ascendScore: 7.5 });
    const spike = smoother.smooth({ ...base, ascendScore: 9.2 }); // single noisy outlier frame
    const s4 = smoother.smooth({ ...base, ascendScore: 7.4 });

    expect(s1.ascendScore).toBeCloseTo(7.4, 1);
    expect(s2.ascendScore).toBeCloseTo(7.4, 1);
    // Single spike should be strongly attenuated by median + EMA
    expect(spike.ascendScore!).toBeLessThan(7.9);
    expect(s4.ascendScore!).toBeCloseTo(7.4, 1);
  });

  it('aggregates multiple video frames robustly via median', () => {
    const samples = [
      buildCanonicalFace({ asymmetryShiftX: 0.0 }),
      buildCanonicalFace({ asymmetryShiftX: 0.0 }),
      buildCanonicalFace({ asymmetryShiftX: 0.005 }),
      buildCanonicalFace({ asymmetryShiftX: 0.05 }), // outlier frame
      buildCanonicalFace({ asymmetryShiftX: 0.0 }),
    ].map((lms, idx) =>
      analyzeSingleFrame({
        timestampMs: idx * 200,
        landmarks: lms,
        faceCount: 1,
        aspectRatio: 16 / 9,
        lighting: { averageLuminance: 130, contrastStdDev: 36, leftRightBalance: 0.95, status: 'good' },
      })
    );

    const valid = samples
      .filter((s) => s.geometry && s.scores && !s.scores.suppressed)
      .map((s) => ({ geometry: s.geometry!, quality: s.quality, scores: s.scores! }));
    const agg = aggregateAnalyses(valid);
    expect(agg).not.toBeNull();
    // Outlier frame should NOT drag median score down strongly
    expect(agg!.scores.symmetryScore!).toBeGreaterThan(8.5);
  });

  it('generates a complete report with all 5 safe recommendation categories', () => {
    const sample = analyzeSingleFrame({
      timestampMs: 0,
      landmarks: buildCanonicalFace(),
      faceCount: 1,
      aspectRatio: 16 / 9,
      lighting: { averageLuminance: 130, contrastStdDev: 36, leftRightBalance: 0.95, status: 'good' },
    });

    const report = buildAnalysisReport({
      source: 'photo-upload',
      sourceLabel: 'test-face.png',
      framesAnalyzed: 1,
      framesRejected: 0,
      rejectionSummary: {},
      delegateUsed: 'CPU',
      quality: sample.quality,
      geometry: sample.geometry!,
      scores: sample.scores!,
    });

    const recCategories = new Set(report.recommendations.map((r) => r.category));
    expect(recCategories.has('grooming')).toBe(true);
    expect(recCategories.has('skincare')).toBe(true);
    expect(recCategories.has('styling')).toBe(true);
    expect(recCategories.has('photography')).toBe(true);
    expect(recCategories.has('professional')).toBe(true);
    expect(report.limitations.length).toBeGreaterThan(0);
    // Ensure unsafe recommendations never appear
    const joined = report.recommendations.map((r) => r.description.toLowerCase()).join(' ');
    expect(joined).not.toContain('steroid');
    expect(joined).not.toContain('starv');
  });

  it('maps scores cleanly across community slang tiers (PSL equivalent)', () => {
    expect(COMMUNITY_TIER_SCALE.length).toBe(7);
    expect(getCommunityTier(null)).toBeNull();
    expect(getCommunityTier(3.2)?.code).toBe('SUB4');
    expect(getCommunityTier(4.8)?.code).toBe('LTN');
    expect(getCommunityTier(6.1)?.code).toBe('MTN');
    expect(getCommunityTier(7.1)?.code).toBe('HTN');
    expect(getCommunityTier(7.9)?.shortLabel).toBe('Chadlite');
    expect(getCommunityTier(8.4)?.shortLabel).toBe('Chad');
    expect(getCommunityTier(9.1)?.shortLabel).toBe('Gigachad');
  });
});
