import type {
  AnalysisReport,
  GeometricAnalysis,
  QualityAssessment,
  ScoreCategoryId,
  ScoreResult,
} from '../types/analysis';
import { buildRecommendations } from '../data/recommendations';

export interface BuildReportInput {
  source: AnalysisReport['source'];
  sourceLabel: string;
  framesAnalyzed: number;
  framesRejected: number;
  rejectionSummary: Record<string, number>;
  delegateUsed: AnalysisReport['delegateUsed'];
  quality: QualityAssessment;
  geometry: GeometricAnalysis;
  scores: ScoreResult;
  snapshotDataUrl?: string;
}

function generateId(): string {
  return `asc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildStrengths(
  geometry: GeometricAnalysis,
  scores: ScoreResult
): AnalysisReport['strengths'] {
  const scored = scores.categories
    .filter((c): c is typeof c & { score: number } => c.score !== null && c.confidence !== 'unavailable')
    .sort((a, b) => b.score - a.score);

  const result: AnalysisReport['strengths'] = [];

  for (const cat of scored) {
    if (cat.score < 7.1 || result.length >= 4) continue;
    let title = `${cat.label} Harmony`;
    let detail = cat.summary;

    if (cat.id === 'harmony') {
      title = 'Cohesive Overall Harmony';
      detail = cat.summary;
    } else if (cat.id === 'symmetry' && geometry.symmetry.overallDeviationPercent !== null) {
      title = 'Balanced Left–Right Alignment';
      detail = `Mean normalized midline offset measured ${geometry.symmetry.overallDeviationPercent.toFixed(2)}% across paired landmarks.`;
    } else if (cat.id === 'fifths' && geometry.fifths.averageDeviationPercent !== null) {
      title = 'Balanced Horizontal Facial Fifths';
      detail = `Segments stayed within an average of ${geometry.fifths.averageDeviationPercent.toFixed(2)}% of equal 20% spacing.`;
    } else if (cat.id === 'eyes') {
      title = 'Balanced Eye-Area Proportions';
      detail = cat.summary;
    } else if (cat.id === 'nose') {
      title = 'Proportionate Nasal Base';
      detail = cat.summary;
    } else if (cat.id === 'jawline') {
      title = 'Well-Balanced Lower Facial Frame';
      detail = cat.summary;
    } else if (cat.id === 'cheekbones') {
      title = 'Balanced Cheekbone-to-Jaw Taper';
      detail = cat.summary;
    } else if (cat.id === 'midface') {
      title = 'Proportionate Midface Ratio';
      detail = cat.summary;
    } else if (cat.id === 'thirds') {
      title = 'Balanced Vertical Facial Thirds';
      detail = cat.summary;
    }
    result.push({ title, detail, categoryId: cat.id });
  }

  return result;
}

function buildRefinementAreas(
  geometry: GeometricAnalysis,
  scores: ScoreResult
): AnalysisReport['refinementAreas'] {
  const scored = scores.categories
    .filter((c): c is typeof c & { score: number } => c.score !== null && c.confidence !== 'unavailable')
    .sort((a, b) => a.score - b.score);

  const tips: Record<ScoreCategoryId, { title: string; detail: string }> = {
    symmetry: {
      title: 'Presentation & Lens Alignment',
      detail: 'Minor facial asymmetry is completely normal. Front-facing diffused light and centered camera framing prevent lighting shadows from amplifying perceived offset.',
    },
    thirds: {
      title: 'Hairstyle & Upper-Third Framing',
      detail: 'Hair volume, fringe length, and part placement easily shift visual balance across vertical thirds. Note that upper-third landmark 10 is only an approximate hairline proxy.',
    },
    fifths: {
      title: 'Eyewear & Side-Volume Balance',
      detail: 'Bridge thickness on glasses and hair volume beside the temples adjust perceived horizontal fifths effortlessly.',
    },
    eyes: {
      title: 'Eyebrow Grooming & Relaxed Gaze',
      detail: 'Clean, natural eyebrow shaping and resting sleep habits frame the eye area more consistently than expressions or harsh overhead light.',
    },
    midface: {
      title: 'Camera Focal Length Check',
      detail: 'Move further back from wide-angle webcam lenses and frame straight on; close lens distance artificially stretches central facial proportions.',
    },
    jawline: {
      title: 'Grooming Line & Posture',
      detail: 'Clean beard/neckline shaping, upright neck posture, and slightly elevated diffused lighting enhance visible jawline definition without changing underlying anatomy.',
    },
    cheekbones: {
      title: 'Directional Lighting & Side Taper',
      detail: 'Gentle 45° key lighting and tapered hair near the temples naturally accentuate cheekbone-to-jaw transitions.',
    },
    nose: {
      title: 'Camera Distance & Angle',
      detail: 'Avoid close-up wide lenses (under 40 cm), which optically exaggerate nasal width relative to the cheeks and eyes.',
    },
    harmony: {
      title: 'Cohesive Styling & Skincare Basics',
      detail: 'Consistent daily skincare (cleanser, moisturizer, SPF 30+) and well-fitted grooming elevate overall presentation cohesively.',
    },
  };

  const out: AnalysisReport['refinementAreas'] = [];
  for (const cat of scored) {
    if (out.length >= 3) break;
    // Highlight lower-scoring areas softly, never harshly judging structure
    if (cat.score < 8.1 || out.length === 0) {
      const t = tips[cat.id];
      const extra =
        cat.id === 'symmetry' && geometry.symmetry.mostNoticeableAreas.length > 0
          ? ` Notable offsets: ${geometry.symmetry.mostNoticeableAreas.join(', ')}.`
          : '';
      out.push({
        title: t.title,
        detail: `${t.detail}${extra}`,
        categoryId: cat.id,
      });
    }
  }
  return out;
}

export function buildAnalysisReport(input: BuildReportInput): AnalysisReport {
  const limitations: string[] = [
    '2D landmark geometry estimates visible proportions only — it cannot measure hidden skeletal structure, bone depth, dental occlusion, or genetic potential.',
    'Forward growth, maxillary projection, true gonial angle, and nasolabial angle cannot be determined reliably from a single frontal webcam view.',
    'Camera focal length (wide-angle proximity distortion), lighting direction, expression, and facial hair all affect readings.',
    'Score weights are transparent starting heuristics, not scientifically validated measures of human attractiveness or worth.',
  ];

  if (input.geometry.thirds.upperEstimated) {
    limitations.push(
      'Upper facial third uses forehead landmark 10 as a low-confidence proxy because MediaPipe does not directly track hairlines.'
    );
  }
  if (input.framesAnalyzed < 3) {
    limitations.push(
      `Only ${input.framesAnalyzed} valid frame(s) were aggregated. Multi-frame scanning or video input improves measurement stability.`
    );
  }

  return {
    id: generateId(),
    createdAt: new Date().toISOString(),
    source: input.source,
    sourceLabel: input.sourceLabel,
    framesAnalyzed: input.framesAnalyzed,
    framesRejected: input.framesRejected,
    rejectionSummary: input.rejectionSummary,
    delegateUsed: input.delegateUsed,
    quality: input.quality,
    geometry: input.geometry,
    scores: input.scores,
    strengths: buildStrengths(input.geometry, input.scores),
    refinementAreas: buildRefinementAreas(input.geometry, input.scores),
    recommendations: buildRecommendations(input.geometry, input.scores),
    limitations,
    snapshotDataUrl: input.snapshotDataUrl,
  };
}
