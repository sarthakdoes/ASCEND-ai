import type {
  CategoryScore,
  CommunityTier,
  ConfidenceLevel,
  GeometricAnalysis,
  QualityAssessment,
  ScoreCategoryId,
  ScoreResult,
} from '../types/analysis';
import { clamp } from './landmarks';

/**
 * Informal internet looksmaxxing / PSL rating tier mapping.
 * Explicitly NOT a scientifically validated scale or measure of human worth.
 */
export const COMMUNITY_TIER_SCALE: readonly CommunityTier[] = [
  {
    code: 'SUB4',
    label: 'Sub-4 (Below Baseline)',
    shortLabel: 'Sub-4',
    pslApprox: '< 3.5 PSL',
    minScore: 0,
    maxScore: 4.19,
    description: 'Lower rubric estimate; often strongly affected by lens distortion, dim light, or head tilt.',
  },
  {
    code: 'LTN',
    label: 'Low-Tier Normie (LTN)',
    shortLabel: 'LTN',
    pslApprox: '~3.5–4.3 PSL',
    minScore: 4.2,
    maxScore: 5.49,
    description: 'Informal community slang for lower-average scores on this heuristic rubric.',
  },
  {
    code: 'MTN',
    label: 'Mid-Tier Normie (MTN)',
    shortLabel: 'MTN',
    pslApprox: '~4.4–5.1 PSL',
    minScore: 5.5,
    maxScore: 6.69,
    description: 'Informal community slang for balanced everyday adult proportions.',
  },
  {
    code: 'HTN',
    label: 'High-Tier Normie (HTN)',
    shortLabel: 'HTN',
    pslApprox: '~5.2–5.7 PSL',
    minScore: 6.7,
    maxScore: 7.49,
    description: 'Informal community slang for above-average proportional harmony on this rubric.',
  },
  {
    code: 'CL',
    label: 'Chadlite',
    shortLabel: 'Chadlite',
    pslApprox: '~5.8–6.4 PSL',
    minScore: 7.5,
    maxScore: 8.19,
    description: 'Informal community slang for strongly balanced proportions across multiple measured zones.',
  },
  {
    code: 'CHAD',
    label: 'Chad',
    shortLabel: 'Chad',
    pslApprox: '~6.5–7.4 PSL',
    minScore: 8.2,
    maxScore: 8.79,
    description: 'Informal community slang for standout symmetry and proportional balance under this rubric.',
  },
  {
    code: 'CHAD+',
    label: 'Gigachad',
    shortLabel: 'Gigachad',
    pslApprox: '7.5+ PSL',
    minScore: 8.8,
    maxScore: 10,
    description: 'Informal community slang for rare, highly cohesive alignment across the rubric.',
  },
] as const;

export function getCommunityTier(ascendScore: number | null): CommunityTier | null {
  if (ascendScore === null || !Number.isFinite(ascendScore)) return null;
  const s = clamp(ascendScore, 0, 10);
  for (let i = COMMUNITY_TIER_SCALE.length - 1; i >= 0; i--) {
    if (s >= COMMUNITY_TIER_SCALE[i].minScore) {
      return COMMUNITY_TIER_SCALE[i];
    }
  }
  return COMMUNITY_TIER_SCALE[0];
}

export interface WeightSpec {
  id: ScoreCategoryId;
  label: string;
  weight: number;
  formulaNote: string;
}

/**
 * Documented initial heuristic weights (sum exactly to 1.00 = 100%).
 * Explicitly NOT scientifically validated attractiveness coefficients.
 */
export const ASCEND_WEIGHTS: readonly WeightSpec[] = [
  {
    id: 'symmetry',
    label: 'Facial Symmetry',
    weight: 0.15,
    formulaNote: 'Normalized midline deviation across 14 bilateral landmark pairs (eyes, brows, nose, mouth, cheeks, jaw, chin).',
  },
  {
    id: 'thirds',
    label: 'Facial Thirds',
    weight: 0.10,
    formulaNote: 'Vertical balance across upper (proxy), middle, and lower thirds.',
  },
  {
    id: 'fifths',
    label: 'Facial Fifths',
    weight: 0.10,
    formulaNote: 'Horizontal bizygomatic division across five classical eye-width zones.',
  },
  {
    id: 'eyes',
    label: 'Eye Area',
    weight: 0.15,
    formulaNote: 'Canthal tilt, palpebral fissure W:H ratio, intercanthal spacing, IPD/width, eye symmetry, and brow spacing.',
  },
  {
    id: 'midface',
    label: 'Midface Proportions',
    weight: 0.10,
    formulaNote: 'Midface ratio (IPD / pupil-to-lip), fWHR, nose-to-midface proportion, and cheek symmetry.',
  },
  {
    id: 'jawline',
    label: 'Jawline & Chin',
    weight: 0.15,
    formulaNote: 'Bigonial/bizygomatic width, chin/lower-third proportion, chin width balance, and lower-face symmetry.',
  },
  {
    id: 'cheekbones',
    label: 'Cheekbone Balance',
    weight: 0.10,
    formulaNote: 'Cheek-to-jaw taper, cheek-to-temple width balance, and malar symmetry.',
  },
  {
    id: 'nose',
    label: 'Nose Proportions',
    weight: 0.10,
    formulaNote: 'Alar/intercanthal ratio, nose/face width, nose/mouth width, and nasal symmetry.',
  },
  {
    id: 'harmony',
    label: 'Overall Feature Harmony',
    weight: 0.05,
    formulaNote: 'Lip-philtrum harmony (55%) combined with cross-category balance consistency (45%).',
  },
] as const;

const CONFIDENCE_MULTIPLIER: Record<ConfidenceLevel, number> = {
  high: 1.0,
  medium: 0.85,
  low: 0.65,
  unavailable: 0,
};

export const SCORE_DISCLAIMER =
  'ASCEND outputs a subjective geometric visual-harmony estimate computed locally from 2D facial landmarks. Results depend on lighting, lens focal length, pose, and heuristic rubric weights — never a measure of human worth or objective attractiveness.';

function computeConsistencyScore(scores: number[]): number | null {
  if (scores.length < 3) return null;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((s, v) => s + (v - mean) ** 2, 0) / scores.length;
  const stdDev = Math.sqrt(variance);
  // Lower spread between measured zones indicates more cohesive visual balance
  return Math.round(clamp(9.4 - stdDev * 1.1, 3.0, 9.4) * 10) / 10;
}

export function calculateScores(
  geometry: GeometricAnalysis | null,
  quality: QualityAssessment
): ScoreResult {
  if (!geometry || !quality.suitableForScoring) {
    const emptyCategories: CategoryScore[] = ASCEND_WEIGHTS.map((spec) => ({
      id: spec.id,
      label: spec.label,
      weight: spec.weight,
      weightPercent: Math.round(spec.weight * 100),
      score: null,
      percentage: null,
      weightedContribution: 0,
      confidence: 'unavailable',
      summary: 'Suppressed until framing, lighting, and pose meet analysis thresholds.',
      formulaNote: spec.formulaNote,
    }));
    return {
      ascendScore: null,
      ascendPercent: null,
      harmonyScore: null,
      symmetryScore: null,
      confidenceScore: 0,
      confidenceLevel: 'unavailable',
      effectiveWeightCoverage: 0,
      communityTier: null,
      categories: emptyCategories,
      suppressed: true,
      suppressionReason: quality.primaryPrompt,
      disclaimer: SCORE_DISCLAIMER,
    };
  }

  const baseScores: Record<ScoreCategoryId, { score: number | null; confidence: ConfidenceLevel; summary: string }> = {
    symmetry: {
      score: geometry.symmetry.score,
      confidence: geometry.symmetry.confidence,
      summary:
        geometry.symmetry.overallDeviationPercent !== null
          ? `Mean midline offset ${geometry.symmetry.overallDeviationPercent.toFixed(2)}% across bilateral landmarks.`
          : 'Symmetry landmarks unavailable.',
    },
    thirds: {
      score: geometry.thirds.score,
      confidence: geometry.thirds.confidence,
      summary:
        geometry.thirds.middleRatio !== null && geometry.thirds.lowerRatio !== null
          ? geometry.thirds.upperRatio !== null
            ? `U ${(geometry.thirds.upperRatio * 100).toFixed(0)}% / M ${(geometry.thirds.middleRatio * 100).toFixed(0)}% / L ${(geometry.thirds.lowerRatio * 100).toFixed(0)}% (${geometry.thirds.upperEstimated ? 'upper estimated' : 'confirmed'}).`
            : `Middle vs lower third ratio computed (hairline unavailable).`
          : 'Vertical thirds unavailable.',
    },
    fifths: {
      score: geometry.fifths.score,
      confidence: geometry.fifths.confidence,
      summary:
        geometry.fifths.averageDeviationPercent !== null
          ? `Mean deviation ${geometry.fifths.averageDeviationPercent.toFixed(2)}% from equal 20% horizontal segments.`
          : 'Horizontal fifths unavailable.',
    },
    eyes: {
      score: geometry.eyes.score,
      confidence: geometry.eyes.confidence,
      summary:
        geometry.eyes.canthalTiltDeg !== null
          ? `Canthal tilt ${geometry.eyes.canthalTiltDeg >= 0 ? '+' : ''}${geometry.eyes.canthalTiltDeg.toFixed(1)}° (${geometry.eyes.canthalTiltClass}), W:H ${geometry.eyes.eyeWidthToHeightRatio?.toFixed(2) ?? 'N/A'}.`
          : 'Eye area metrics unavailable.',
    },
    midface: {
      score: geometry.midface.score,
      confidence: geometry.midface.confidence,
      summary:
        geometry.midface.midfaceRatio !== null
          ? `Midface ratio ${geometry.midface.midfaceRatio.toFixed(2)}, fWHR ${geometry.midface.facialWidthToHeightRatio?.toFixed(2) ?? 'N/A'}.`
          : 'Midface proportions unavailable.',
    },
    jawline: {
      score: geometry.jawline.score,
      confidence: geometry.jawline.confidence,
      summary:
        geometry.jawline.jawToCheekboneRatio !== null
          ? `Jaw/cheek ${(geometry.jawline.jawToCheekboneRatio * 100).toFixed(1)}%, chin/lower-third ${geometry.jawline.chinToLowerThirdRatio !== null ? (geometry.jawline.chinToLowerThirdRatio * 100).toFixed(1) + '%' : 'N/A'}.`
          : 'Jawline and chin metrics unavailable.',
    },
    cheekbones: {
      score: geometry.cheekbones.score,
      confidence: geometry.cheekbones.confidence,
      summary:
        geometry.cheekbones.cheekToJawRatio !== null
          ? `Cheek:jaw ${geometry.cheekbones.cheekToJawRatio.toFixed(2)}:1, cheek:temple ${geometry.cheekbones.cheekToTempleRatio?.toFixed(2) ?? 'N/A'}:1.`
          : 'Cheekbone balance unavailable.',
    },
    nose: {
      score: geometry.nose.score,
      confidence: geometry.nose.confidence,
      summary:
        geometry.nose.alarToIntercanthalRatio !== null
          ? `Alar/ICD ${geometry.nose.alarToIntercanthalRatio.toFixed(2)}×, nose/face ${geometry.nose.noseToFaceWidthRatio !== null ? (geometry.nose.noseToFaceWidthRatio * 100).toFixed(1) + '%' : 'N/A'}.`
          : 'Nose proportion metrics unavailable.',
    },
    harmony: {
      score: null,
      confidence: 'unavailable',
      summary: '',
    },
  };

  // Compute Overall Feature Harmony (lip-philtrum balance + inter-region consistency)
  const regionScores = (
    ['symmetry', 'thirds', 'fifths', 'eyes', 'midface', 'jawline', 'cheekbones', 'nose'] as ScoreCategoryId[]
  )
    .map((id) => baseScores[id].score)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const consistency = computeConsistencyScore(regionScores);
  const lipScore = geometry.lips.score;
  let harmonyScore: number | null = null;
  if (lipScore !== null && consistency !== null) {
    harmonyScore = Math.round((lipScore * 0.55 + consistency * 0.45) * 10) / 10;
  } else if (lipScore !== null) {
    harmonyScore = lipScore;
  } else if (consistency !== null) {
    harmonyScore = consistency;
  }

  baseScores.harmony = {
    score: harmonyScore,
    confidence:
      harmonyScore !== null
        ? geometry.lips.confidence === 'high' && regionScores.length >= 6
          ? 'high'
          : 'medium'
        : 'unavailable',
    summary:
      lipScore !== null && consistency !== null
        ? `Lip-philtrum balance ${lipScore.toFixed(1)}/10 & cross-region cohesion ${consistency.toFixed(1)}/10.`
        : 'Overall feature harmony requires multiple measured regions.',
  };

  // Weighted aggregation (normalizes across available weights; never turns missing data into 0)
  let totalWeightUsed = 0;
  let weightedSum = 0;
  let weightedConfidence = 0;

  const categories: CategoryScore[] = ASCEND_WEIGHTS.map((spec) => {
    const entry = baseScores[spec.id];
    const valid = entry.score !== null && Number.isFinite(entry.score);
    const score = valid ? clamp(Math.round(entry.score! * 10) / 10, 0, 10) : null;
    if (valid && score !== null) {
      totalWeightUsed += spec.weight;
      weightedSum += score * spec.weight;
      weightedConfidence += CONFIDENCE_MULTIPLIER[entry.confidence] * spec.weight;
    }
    return {
      id: spec.id,
      label: spec.label,
      weight: spec.weight,
      weightPercent: Math.round(spec.weight * 100),
      score,
      percentage: score !== null ? Math.round(score * 10) : null,
      weightedContribution: score !== null ? Math.round(score * spec.weight * 100) / 100 : 0,
      confidence: valid ? entry.confidence : 'unavailable',
      summary: entry.summary,
      formulaNote: spec.formulaNote,
    };
  });

  if (totalWeightUsed < 0.35) {
    return {
      ascendScore: null,
      ascendPercent: null,
      harmonyScore,
      symmetryScore: geometry.symmetry.score,
      confidenceScore: 0,
      confidenceLevel: 'low',
      effectiveWeightCoverage: Math.round(totalWeightUsed * 100),
      communityTier: null,
      categories,
      suppressed: true,
      suppressionReason: 'Insufficient visible landmarks to compute a reliable composite score.',
      disclaimer: SCORE_DISCLAIMER,
    };
  }

  // Re-normalize contribution across active weights
  const rawComposite = weightedSum / totalWeightUsed;
  const ascendScore = Math.round(clamp(rawComposite, 0, 9.6) * 10) / 10;
  const ascendPercent = Math.round(ascendScore * 10);

  // Combine category confidence with frame quality score
  const avgCatConf = weightedConfidence / totalWeightUsed; // 0..1
  const qualityFactor = clamp(quality.overallQualityScore / 100, 0.25, 1);
  const coverageFactor = clamp(totalWeightUsed, 0.4, 1);
  const confidenceScore = Math.round(clamp(avgCatConf * 0.5 + qualityFactor * 0.35 + coverageFactor * 0.15, 0, 1) * 100);

  const confidenceLevel: ConfidenceLevel =
    confidenceScore >= 78 ? 'high' : confidenceScore >= 58 ? 'medium' : 'low';

  return {
    ascendScore,
    ascendPercent,
    harmonyScore,
    symmetryScore: geometry.symmetry.score,
    confidenceScore,
    confidenceLevel,
    effectiveWeightCoverage: Math.round(totalWeightUsed * 100),
    communityTier: getCommunityTier(ascendScore),
    categories,
    suppressed: false,
    disclaimer: SCORE_DISCLAIMER,
  };
}

/**
 * Exponential moving average + sliding-window median smoother for live webcam stability.
 */
export class TemporalScoreSmoother {
  private readonly alpha: number;
  private readonly windowSize: number;
  private ascendHistory: number[] = [];
  private categoryHistory = new Map<ScoreCategoryId, number[]>();
  private emaAscend: number | null = null;
  private emaCategories = new Map<ScoreCategoryId, number>();

  constructor(alpha = 0.2, windowSize = 9) {
    this.alpha = clamp(alpha, 0.05, 0.9);
    this.windowSize = Math.max(3, windowSize);
  }

  reset(): void {
    this.ascendHistory = [];
    this.categoryHistory.clear();
    this.emaAscend = null;
    this.emaCategories.clear();
  }

  private pushAndMedian(arr: number[], value: number): number {
    arr.push(value);
    if (arr.length > this.windowSize) arr.shift();
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) * 0.5;
  }

  smooth(raw: ScoreResult): ScoreResult {
    if (raw.suppressed || raw.ascendScore === null) {
      return raw;
    }

    const medAscend = this.pushAndMedian(this.ascendHistory, raw.ascendScore);
    this.emaAscend =
      this.emaAscend === null
        ? medAscend
        : this.alpha * medAscend + (1 - this.alpha) * this.emaAscend;
    const smoothAscend = Math.round(this.emaAscend * 10) / 10;

    const smoothedCategories = raw.categories.map((cat) => {
      if (cat.score === null) return cat;
      const hist = this.categoryHistory.get(cat.id) ?? [];
      const med = this.pushAndMedian(hist, cat.score);
      this.categoryHistory.set(cat.id, hist);
      const prev = this.emaCategories.get(cat.id);
      const next = prev === undefined ? med : this.alpha * med + (1 - this.alpha) * prev;
      this.emaCategories.set(cat.id, next);
      const rounded = Math.round(next * 10) / 10;
      return {
        ...cat,
        score: rounded,
        percentage: Math.round(rounded * 10),
        weightedContribution: Math.round(rounded * cat.weight * 100) / 100,
      };
    });

    const symCat = smoothedCategories.find((c) => c.id === 'symmetry');
    const harmCat = smoothedCategories.find((c) => c.id === 'harmony');

    return {
      ...raw,
      ascendScore: smoothAscend,
      ascendPercent: Math.round(smoothAscend * 10),
      symmetryScore: symCat?.score ?? raw.symmetryScore,
      harmonyScore: harmCat?.score ?? raw.harmonyScore,
      communityTier: getCommunityTier(smoothAscend),
      categories: smoothedCategories,
    };
  }
}

export function medianNumber(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) * 0.5;
}

/**
 * Aggregates multiple valid frame analyses (from live capture or uploaded video)
 * using median statistics to resist blinks, micro-expressions, and single-frame noise.
 */
export function aggregateAnalyses(
  samples: Array<{ geometry: GeometricAnalysis; quality: QualityAssessment; scores: ScoreResult }>
): { geometry: GeometricAnalysis; quality: QualityAssessment; scores: ScoreResult } | null {
  const valid = samples.filter((s) => !s.scores.suppressed && s.scores.ascendScore !== null);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  // Choose the sample whose overall quality score is closest to the best quartile as structural template
  const sortedByQuality = [...valid].sort(
    (a, b) => b.quality.overallQualityScore - a.quality.overallQualityScore
  );
  const template = sortedByQuality[0];

  // Aggregate numeric scores via median
  const aggCategories: CategoryScore[] = ASCEND_WEIGHTS.map((spec) => {
    const vals = valid
      .map((s) => s.scores.categories.find((c) => c.id === spec.id)?.score ?? null)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const med = medianNumber(vals);
    const tplCat = template.scores.categories.find((c) => c.id === spec.id)!;
    const rounded = med !== null ? Math.round(med * 10) / 10 : null;
    return {
      ...tplCat,
      score: rounded,
      percentage: rounded !== null ? Math.round(rounded * 10) : null,
      weightedContribution: rounded !== null ? Math.round(rounded * spec.weight * 100) / 100 : 0,
    };
  });

  let weightUsed = 0;
  let wSum = 0;
  for (const cat of aggCategories) {
    if (cat.score !== null) {
      weightUsed += cat.weight;
      wSum += cat.score * cat.weight;
    }
  }
  const ascendScore =
    weightUsed > 0 ? Math.round(clamp(wSum / weightUsed, 0, 9.6) * 10) / 10 : template.scores.ascendScore;

  // Pick median confidence & quality
  const medConf = Math.round(medianNumber(valid.map((s) => s.scores.confidenceScore)) ?? 0);
  const medQuality = Math.round(medianNumber(valid.map((s) => s.quality.overallQualityScore)) ?? 0);

  // Also median-aggregate key scalar geometry values for consistency
  const aggSym = medianNumber(
    valid.map((s) => s.geometry.symmetry.overallDeviationPercent).filter((v): v is number => v !== null)
  );
  const aggTilt = medianNumber(
    valid.map((s) => s.geometry.eyes.canthalTiltDeg).filter((v): v is number => v !== null)
  );
  const aggMidRatio = medianNumber(
    valid.map((s) => s.geometry.midface.midfaceRatio).filter((v): v is number => v !== null)
  );

  const symScore = aggCategories.find((c) => c.id === 'symmetry')?.score ?? template.geometry.symmetry.score;
  const harmScore = aggCategories.find((c) => c.id === 'harmony')?.score ?? template.scores.harmonyScore;

  const geometry: GeometricAnalysis = {
    ...template.geometry,
    symmetry: {
      ...template.geometry.symmetry,
      score: symScore,
      overallDeviationPercent:
        aggSym !== null ? Math.round(aggSym * 100) / 100 : template.geometry.symmetry.overallDeviationPercent,
    },
    eyes: {
      ...template.geometry.eyes,
      score: aggCategories.find((c) => c.id === 'eyes')?.score ?? template.geometry.eyes.score,
      canthalTiltDeg: aggTilt !== null ? Math.round(aggTilt * 10) / 10 : template.geometry.eyes.canthalTiltDeg,
    },
    midface: {
      ...template.geometry.midface,
      score: aggCategories.find((c) => c.id === 'midface')?.score ?? template.geometry.midface.score,
      midfaceRatio:
        aggMidRatio !== null ? Math.round(aggMidRatio * 100) / 100 : template.geometry.midface.midfaceRatio,
    },
  };

  // Multi-frame sampling slightly increases measurement confidence when consistent
  const stabilityBonus = Math.min(8, Math.floor(valid.length / 4) * 2);
  const finalConf = clamp(medConf + stabilityBonus, 0, 96);

  return {
    geometry,
    quality: {
      ...template.quality,
      overallQualityScore: medQuality,
    },
    scores: {
      ...template.scores,
      ascendScore,
      ascendPercent: ascendScore !== null ? Math.round(ascendScore * 10) : null,
      symmetryScore: symScore,
      harmonyScore: harmScore,
      confidenceScore: finalConf,
      confidenceLevel: finalConf >= 78 ? 'high' : finalConf >= 58 ? 'medium' : 'low',
      effectiveWeightCoverage: Math.round(weightUsed * 100),
      communityTier: getCommunityTier(ascendScore),
      categories: aggCategories,
    },
  };
}
