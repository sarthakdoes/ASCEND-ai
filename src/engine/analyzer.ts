import type { FrameAnalysisResult, NormalizedLandmark } from '../types/analysis';
import { analyzeGeometry } from './geometry';
import { assessFrameQuality, type LightingMetrics, type TransformationMatrixLike } from './quality';
import { calculateScores } from './scoring';

export interface AnalyzeFrameInput {
  timestampMs: number;
  landmarks: readonly NormalizedLandmark[] | null;
  faceCount: number;
  aspectRatio: number;
  lighting?: LightingMetrics;
  transformationMatrix?: TransformationMatrixLike | null;
  hairlineVisibleOverride?: 'auto' | 'visible' | 'covered';
}

export function analyzeSingleFrame(input: AnalyzeFrameInput): FrameAnalysisResult {
  const quality = assessFrameQuality({
    landmarks: input.landmarks,
    faceCount: input.faceCount,
    aspectRatio: input.aspectRatio,
    lighting: input.lighting,
    transformationMatrix: input.transformationMatrix,
  });

  if (!input.landmarks || input.faceCount !== 1 || input.landmarks.length < 468) {
    return {
      timestampMs: input.timestampMs,
      quality,
      geometry: null,
      scores: calculateScores(null, quality),
    };
  }

  const geometry = analyzeGeometry(input.landmarks, {
    aspectRatio: input.aspectRatio,
    hairlineVisibleOverride: input.hairlineVisibleOverride ?? 'auto',
    yawDeg: quality.pose.yawDeg,
  });

  const scores = calculateScores(geometry, quality);

  return {
    timestampMs: input.timestampMs,
    quality,
    geometry,
    scores,
  };
}
