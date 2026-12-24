import type { NormalizedLandmark, QualityAssessment, QualityIssueCode } from '../types/analysis';
import {
  LM,
  clamp,
  distance2D,
  getPoint,
  hasPopulatedVisibility,
  hasRequiredLandmarks,
  midpoint2D,
} from './landmarks';

export interface LightingMetrics {
  averageLuminance: number;
  contrastStdDev: number;
  leftRightBalance: number;
  status: QualityAssessment['lighting']['status'];
}

export interface TransformationMatrixLike {
  data: ArrayLike<number>;
}

const CORE_LANDMARKS = [
  LM.FOREHEAD_TOP,
  LM.GLABELLA,
  LM.NASION,
  LM.NOSE_TIP,
  LM.SUBNASALE,
  LM.UPPER_LIP_TOP,
  LM.LOWER_LIP_BOTTOM,
  LM.MENTON,
  LM.RIGHT_EYE_OUTER,
  LM.RIGHT_EYE_INNER,
  LM.LEFT_EYE_INNER,
  LM.LEFT_EYE_OUTER,
  LM.RIGHT_ALAR,
  LM.LEFT_ALAR,
  LM.MOUTH_RIGHT,
  LM.MOUTH_LEFT,
  LM.RIGHT_ZYGOMA,
  LM.LEFT_ZYGOMA,
  LM.RIGHT_GONION,
  LM.LEFT_GONION,
];

/**
 * Estimates lighting quality inside the normalized face bounding box from an RGBA buffer.
 */
export function evaluateLightingFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  landmarks?: readonly NormalizedLandmark[]
): LightingMetrics {
  if (!rgba.length || width <= 0 || height <= 0) {
    return {
      averageLuminance: 0,
      contrastStdDev: 0,
      leftRightBalance: 1,
      status: 'unknown',
    };
  }

  let minX = 0.25;
  let maxX = 0.75;
  let minY = 0.2;
  let maxY = 0.85;

  if (landmarks && landmarks.length >= 468) {
    let lx0 = 1;
    let lx1 = 0;
    let ly0 = 1;
    let ly1 = 0;
    for (const idx of CORE_LANDMARKS) {
      const lm = landmarks[idx];
      if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) continue;
      lx0 = Math.min(lx0, lm.x);
      lx1 = Math.max(lx1, lm.x);
      ly0 = Math.min(ly0, lm.y);
      ly1 = Math.max(ly1, lm.y);
    }
    if (lx1 > lx0 && ly1 > ly0) {
      minX = clamp(lx0, 0, 1);
      maxX = clamp(lx1, 0, 1);
      minY = clamp(ly0, 0, 1);
      maxY = clamp(ly1, 0, 1);
    }
  }

  const x0 = Math.floor(minX * (width - 1));
  const x1 = Math.ceil(maxX * (width - 1));
  const y0 = Math.floor(minY * (height - 1));
  const y1 = Math.ceil(maxY * (height - 1));
  const midX = (x0 + x1) * 0.5;

  const stepX = Math.max(1, Math.floor((x1 - x0) / 36));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 36));

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;

  for (let y = y0; y <= y1; y += stepY) {
    for (let x = x0; x <= x1; x += stepX) {
      const idx = (y * width + x) * 4;
      const lum = 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
      sum += lum;
      sumSq += lum * lum;
      count += 1;
      if (x < midX) {
        leftSum += lum;
        leftCount += 1;
      } else {
        rightSum += lum;
        rightCount += 1;
      }
    }
  }

  if (count === 0) {
    return {
      averageLuminance: 0,
      contrastStdDev: 0,
      leftRightBalance: 1,
      status: 'unknown',
    };
  }

  const avg = sum / count;
  const variance = Math.max(0, sumSq / count - avg * avg);
  const stdDev = Math.sqrt(variance);
  const leftAvg = leftCount > 0 ? leftSum / leftCount : avg;
  const rightAvg = rightCount > 0 ? rightSum / rightCount : avg;
  const balance = clamp(1 - Math.abs(leftAvg - rightAvg) / Math.max(leftAvg, rightAvg, 30), 0, 1);

  let status: LightingMetrics['status'] = 'good';
  if (avg < 52) status = 'dim';
  else if (avg > 224) status = 'harsh';
  else if (balance < 0.68) status = 'uneven';

  return {
    averageLuminance: Math.round(avg),
    contrastStdDev: Math.round(stdDev * 10) / 10,
    leftRightBalance: Math.round(balance * 100) / 100,
    status,
  };
}

function extractPoseFromMatrix(matrix: TransformationMatrixLike): {
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
} | null {
  const m = matrix.data;
  if (!m || m.length < 16) return null;
  // Column-major 4x4 transformation matrix from MediaPipe Face Landmarker
  const r02 = m[8];
  const r10 = m[1];
  const r11 = m[5];
  const r12 = m[9];
  const r22 = m[10];
  if (![r02, r10, r11, r12, r22].every(Number.isFinite)) return null;

  const pitchDeg = (Math.asin(clamp(-r12, -1, 1)) * 180) / Math.PI;
  const yawDeg = (Math.atan2(r02, r22) * 180) / Math.PI;
  const rollDeg = (Math.atan2(r10, r11) * 180) / Math.PI;
  return { yawDeg, pitchDeg, rollDeg };
}

function estimatePoseFromLandmarks(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): { yawDeg: number; pitchDeg: number; rollDeg: number } {
  const rEyeOuter = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const lEyeOuter = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  const rZyg = getPoint(landmarks, LM.RIGHT_ZYGOMA, aspectRatio);
  const lZyg = getPoint(landmarks, LM.LEFT_ZYGOMA, aspectRatio);
  const noseTip = getPoint(landmarks, LM.NOSE_TIP, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!rEyeOuter || !lEyeOuter || !rZyg || !lZyg || !noseTip || !glabella || !subnasale || !menton) {
    return { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  }

  // Roll from outer eye line
  const rollDeg = (Math.atan2(lEyeOuter.y - rEyeOuter.y, lEyeOuter.x - rEyeOuter.x) * 180) / Math.PI;

  // Yaw from nose tip horizontal offset relative to lateral cheek extremes
  const dRight = Math.max(1e-5, Math.abs(noseTip.x - rZyg.x));
  const dLeft = Math.max(1e-5, Math.abs(lZyg.x - noseTip.x));
  const yawRatio = (dRight - dLeft) / (dRight + dLeft); // -1..+1
  const yawDeg = clamp(yawRatio * 75, -90, 90);

  // Pitch from eye-to-nose vertical share vs nose-to-chin vertical share
  const eyeMid = midpoint2D(rEyeOuter, lEyeOuter);
  const upperDist = distance2D(eyeMid, noseTip);
  const lowerDist = distance2D(noseTip, menton);
  const faceLen = upperDist + lowerDist;
  // Empirical frontal neutral ratio (eye-line -> nose-tip vs eye-line -> menton) ~0.31–0.36
  const ratio = faceLen > 1e-5 ? upperDist / faceLen : 0.33;
  const pitchDeg = clamp((ratio - 0.33) * 110, -45, 45);

  return { yawDeg, pitchDeg, rollDeg };
}

export function assessFrameQuality(params: {
  landmarks: readonly NormalizedLandmark[] | null;
  faceCount: number;
  aspectRatio: number;
  lighting?: LightingMetrics;
  transformationMatrix?: TransformationMatrixLike | null;
}): QualityAssessment {
  const { landmarks, faceCount, aspectRatio, transformationMatrix } = params;
  const lighting: LightingMetrics = params.lighting ?? {
    averageLuminance: 128,
    contrastStdDev: 42,
    leftRightBalance: 0.95,
    status: 'unknown',
  };

  if (faceCount === 0 || !landmarks || landmarks.length === 0) {
    return {
      suitableForScoring: false,
      overallQualityScore: 0,
      faceCount: 0,
      pose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0, orientation: 'frontal' },
      framing: {
        faceHeightRatio: 0,
        faceWidthRatio: 0,
        centerOffsetX: 0,
        centerOffsetY: 0,
        status: 'too-far',
      },
      lighting,
      obstructionDetected: false,
      issues: ['no-face'],
      primaryPrompt: 'Face the camera.',
      prompts: ['Position one face clearly inside the scanner frame.'],
    };
  }

  const issues: QualityIssueCode[] = [];
  const prompts: string[] = [];

  if (faceCount > 1) {
    issues.push('multiple-faces');
    prompts.push('Only one consenting adult face may be analyzed at a time.');
  }

  if (landmarks.length < 468 || !hasRequiredLandmarks(landmarks, CORE_LANDMARKS)) {
    issues.push('missing-landmarks');
    prompts.push('Move obstructions away from your face.');
  }

  // Bounding box check
  const checkVisibility = hasPopulatedVisibility(landmarks);
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  let lowVisibilityCount = 0;
  let outOfBoundsCount = 0;

  for (const idx of CORE_LANDMARKS) {
    const lm = landmarks[idx];
    if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) {
      lowVisibilityCount += 1;
      continue;
    }
    if (checkVisibility && lm.visibility !== undefined && lm.visibility < 0.45) {
      lowVisibilityCount += 1;
    }
    if (lm.x < 0.015 || lm.x > 0.985 || lm.y < 0.015 || lm.y > 0.985) {
      outOfBoundsCount += 1;
    }
    minX = Math.min(minX, lm.x);
    maxX = Math.max(maxX, lm.x);
    minY = Math.min(minY, lm.y);
    maxY = Math.max(maxY, lm.y);
  }

  const faceWidthRatio = Math.max(0, maxX - minX);
  const faceHeightRatio = Math.max(0, maxY - minY);
  const centerOffsetX = (minX + maxX) * 0.5 - 0.5;
  const centerOffsetY = (minY + maxY) * 0.5 - 0.5;

  let framingStatus: QualityAssessment['framing']['status'] = 'optimal';
  if (faceHeightRatio < 0.24) {
    framingStatus = 'too-far';
    issues.push('too-far');
    prompts.push('Move slightly closer.');
  } else if (faceHeightRatio > 0.88 || faceWidthRatio > 0.82) {
    framingStatus = 'too-close';
    issues.push('too-close');
    prompts.push('Step slightly back so your full face fits in frame.');
  }

  if (Math.abs(centerOffsetX) > 0.23 || Math.abs(centerOffsetY) > 0.22) {
    if (framingStatus === 'optimal') framingStatus = 'off-center';
    issues.push('off-center');
    prompts.push('Center your face inside the alignment guide.');
  }

  // Obstruction / collapsed landmark heuristics
  const rEyeOuter = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const rEyeInner = getPoint(landmarks, LM.RIGHT_EYE_INNER, aspectRatio);
  const lEyeInner = getPoint(landmarks, LM.LEFT_EYE_INNER, aspectRatio);
  const lEyeOuter = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  const eyeCollapsed =
    !rEyeOuter ||
    !rEyeInner ||
    !lEyeInner ||
    !lEyeOuter ||
    distance2D(rEyeOuter, rEyeInner) < 0.015 ||
    distance2D(lEyeInner, lEyeOuter) < 0.015;
  const vertCollapsed = !glabella || !menton || distance2D(glabella, menton) < 0.08;

  const obstructionDetected =
    lowVisibilityCount >= 2 || outOfBoundsCount >= 2 || eyeCollapsed || vertCollapsed;
  if (obstructionDetected && !issues.includes('too-close')) {
    issues.push('obstructed');
    if (!prompts.includes('Move obstructions away from your face.')) {
      prompts.push('Move obstructions away from your face.');
    }
  }

  // Pose estimation
  const rawPose =
    (transformationMatrix && extractPoseFromMatrix(transformationMatrix)) ||
    estimatePoseFromLandmarks(landmarks, aspectRatio);
  const yawDeg = Math.round(rawPose.yawDeg * 10) / 10;
  const pitchDeg = Math.round(rawPose.pitchDeg * 10) / 10;
  const rollDeg = Math.round(rawPose.rollDeg * 10) / 10;

  let orientation: QualityAssessment['pose']['orientation'] = 'frontal';
  if (Math.abs(yawDeg) >= 38) {
    orientation = 'profile';
    issues.push('rotated-yaw');
    prompts.push('Face the camera directly for frontal analysis.');
  } else if (Math.abs(yawDeg) > 13) {
    orientation = 'rotated';
    issues.push('rotated-yaw');
    prompts.push('Face the camera.');
  } else if (Math.abs(pitchDeg) > 15) {
    orientation = 'tilted';
    issues.push('tilted-pitch');
    prompts.push('Keep your head straight and level with the camera.');
  } else if (Math.abs(rollDeg) > 11) {
    orientation = 'tilted';
    issues.push('tilted-roll');
    prompts.push('Keep your head straight.');
  } else if (Math.abs(yawDeg) > 7 || Math.abs(pitchDeg) > 9 || Math.abs(rollDeg) > 6) {
    orientation = 'slight-turn';
  }

  // Lighting checks (only when real image pixels were inspected)
  if (lighting.status !== 'unknown') {
    if (lighting.status === 'dim') {
      issues.push('low-light');
      prompts.push('Improve your lighting.');
    } else if (lighting.status === 'harsh') {
      issues.push('overexposed');
      prompts.push('Reduce glare or step back from direct harsh light.');
    } else if (lighting.status === 'uneven') {
      prompts.push('Use even, front-facing lighting to minimize side shadows.');
    }
    if (lighting.contrastStdDev < 16) {
      issues.push('low-contrast');
      if (!issues.includes('low-light')) {
        prompts.push('Improve your lighting for clearer landmark tracking.');
      }
    }
  }

  // Compute overall quality score 0..100
  let q = 100;
  q -= Math.min(40, Math.abs(yawDeg) * 1.6);
  q -= Math.min(30, Math.abs(pitchDeg) * 1.4);
  q -= Math.min(25, Math.abs(rollDeg) * 1.6);
  if (faceHeightRatio < 0.24) q -= 30;
  else if (faceHeightRatio > 0.88) q -= 25;
  else if (faceHeightRatio < 0.34) q -= 10;
  if (Math.abs(centerOffsetX) > 0.23 || Math.abs(centerOffsetY) > 0.22) q -= 15;
  if (lighting.status === 'dim' || lighting.status === 'harsh') q -= 25;
  else if (lighting.status === 'uneven') q -= 10;
  if (lighting.status !== 'unknown' && lighting.contrastStdDev < 16) q -= 18;
  if (obstructionDetected) q -= 35;
  if (faceCount > 1) q -= 60;
  if (issues.includes('missing-landmarks')) q -= 50;

  const overallQualityScore = Math.round(clamp(q, 0, 100));

  const blockingIssues: QualityIssueCode[] = [
    'no-face',
    'multiple-faces',
    'missing-landmarks',
    'too-far',
    'too-close',
    'rotated-yaw',
    'tilted-pitch',
    'tilted-roll',
    'low-light',
    'overexposed',
    'obstructed',
  ];
  const suitableForScoring = !issues.some((i) => blockingIssues.includes(i));

  const primaryPrompt = suitableForScoring
    ? prompts[0] ?? 'Optimal alignment — live analysis locked.'
    : prompts[0] ?? 'Adjust your position inside the guide.';

  return {
    suitableForScoring,
    overallQualityScore,
    faceCount,
    pose: { yawDeg, pitchDeg, rollDeg, orientation },
    framing: {
      faceHeightRatio: Math.round(faceHeightRatio * 100) / 100,
      faceWidthRatio: Math.round(faceWidthRatio * 100) / 100,
      centerOffsetX: Math.round(centerOffsetX * 100) / 100,
      centerOffsetY: Math.round(centerOffsetY * 100) / 100,
      status: framingStatus,
    },
    lighting,
    obstructionDetected,
    issues,
    primaryPrompt,
    prompts: prompts.length > 0 ? prompts : ['Hold steady for best measurement precision.'],
  };
}
