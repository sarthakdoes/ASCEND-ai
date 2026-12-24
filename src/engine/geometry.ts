import type {
  CheekboneBalanceAnalysis,
  ConfidenceLevel,
  EyeAreaAnalysis,
  FacialFifthsAnalysis,
  FacialThirdsAnalysis,
  GeometricAnalysis,
  JawlineChinAnalysis,
  LipsPhiltrumAnalysis,
  MetricEstimate,
  MidfaceAnalysis,
  NormalizedLandmark,
  NoseAnalysis,
  SymmetryAnalysis,
  SymmetryArea,
  ViewMode,
} from '../types/analysis';
import {
  LM,
  SYMMETRY_PAIRS,
  angleBetweenDeg,
  clamp,
  distance2D,
  getPoint,
  getPupilCenters,
  midpoint2D,
  safeRatio,
  signedDistFromLine,
} from './landmarks';

export interface GeometryOptions {
  aspectRatio: number; // width / height
  hairlineVisibleOverride?: 'auto' | 'visible' | 'covered';
  viewMode?: ViewMode;
  yawDeg?: number;
}

/**
 * Smooth bell-curve rubric scoring around a heuristic reference target.
 * Capped below 9.8 so heuristic ratios never falsely imply objective perfection.
 */
export function scoreAroundTarget(
  value: number | null,
  ideal: number,
  comfortBand: number,
  spread: number,
  maxScore = 9.4
): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const dist = Math.abs(value - ideal);
  if (dist <= comfortBand) {
    const inside = dist / Math.max(comfortBand, 1e-6);
    return Math.round((maxScore - inside * 0.65) * 10) / 10;
  }
  const excess = (dist - comfortBand) / Math.max(spread, 1e-6);
  const raw = (maxScore - 0.65) * Math.exp(-0.5 * excess * excess);
  return Math.round(clamp(raw, 2.0, maxScore) * 10) / 10;
}

function round(val: number | null, digits = 2): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

function meanDefined(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function confidenceFromPose(yawDeg: number, base: ConfidenceLevel = 'high'): ConfidenceLevel {
  const absYaw = Math.abs(yawDeg);
  if (absYaw > 20) return 'low';
  if (absYaw > 10 && base === 'high') return 'medium';
  return base;
}

function buildMidlineAxis(landmarks: readonly NormalizedLandmark[], aspectRatio: number) {
  const rOuter = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const lOuter = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  const rGon = getPoint(landmarks, LM.RIGHT_GONION, aspectRatio);
  const lGon = getPoint(landmarks, LM.LEFT_GONION, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!rOuter || !lOuter || !glabella || !menton) return null;

  const upperAnchor = midpoint2D(rOuter, lOuter);
  const lowerAnchor = rGon && lGon ? midpoint2D(rGon, lGon) : menton;

  const vx = lowerAnchor.x - upperAnchor.x;
  const vy = lowerAnchor.y - upperAnchor.y;
  const len = Math.hypot(vx, vy);
  if (len < 1e-5) return null;

  // Unit vertical vector pointing downwards along face midline
  const dirY = { x: vx / len, y: vy / len };
  // Unit horizontal vector pointing viewer-left -> viewer-right
  let dirX = { x: dirY.y, y: -dirY.x };
  if (dirX.x < 0) {
    dirX = { x: -dirX.x, y: -dirX.y };
  }

  return { origin: upperAnchor, dirX, dirY, tiltDeg: (Math.atan2(dirX.y, dirX.x) * 180) / Math.PI };
}

function computeSymmetry(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  faceHeight: number,
  yawDeg: number
): SymmetryAnalysis {
  const axis = buildMidlineAxis(landmarks, aspectRatio);
  if (!axis || faceWidth < 1e-5 || faceHeight < 1e-5) {
    return {
      score: null,
      overallDeviationPercent: null,
      midlineTiltDeg: null,
      confidence: 'unavailable',
      areas: [],
      mostNoticeableAreas: [],
      metrics: [],
    };
  }

  const areaBuckets = new Map<SymmetryArea['id'], number[]>();
  const labels: Record<SymmetryArea['id'], string> = {
    eyes: 'Eyes',
    eyebrows: 'Eyebrows',
    nose: 'Nose',
    mouth: 'Mouth',
    cheekbones: 'Cheekbones',
    jawline: 'Jawline',
    chin: 'Chin',
  };

  for (const pair of SYMMETRY_PAIRS) {
    const pR = getPoint(landmarks, pair.right, aspectRatio);
    const pL = getPoint(landmarks, pair.left, aspectRatio);
    if (!pR || !pL) continue;

    const xR = Math.abs(signedDistFromLine(pR, axis.origin, axis.dirX.x, axis.dirX.y));
    const xL = Math.abs(signedDistFromLine(pL, axis.origin, axis.dirX.x, axis.dirX.y));
    const yR = signedDistFromLine(pR, axis.origin, axis.dirY.x, axis.dirY.y);
    const yL = signedDistFromLine(pL, axis.origin, axis.dirY.x, axis.dirY.y);

    const horizDiffPct = (Math.abs(xR - xL) / faceWidth) * 100;
    const vertDiffPct = (Math.abs(yR - yL) / faceHeight) * 100;
    const combinedPct = Math.hypot(horizDiffPct, vertDiffPct * 1.15);

    const bucket = areaBuckets.get(pair.area) ?? [];
    bucket.push(combinedPct);
    areaBuckets.set(pair.area, bucket);
  }

  const areas: SymmetryArea[] = [];
  for (const [id, vals] of areaBuckets.entries()) {
    const dev = vals.reduce((a, b) => a + b, 0) / vals.length;
    // Healthy human faces typically measure 0.8% - 4.5% normalized landmark deviation.
    const areaScore = Math.round(clamp(9.6 - dev * 0.85, 2.5, 9.6) * 10) / 10;
    areas.push({
      id,
      label: labels[id],
      deviationPercent: round(dev, 2) ?? 0,
      score: areaScore,
      status: dev < 1.8 ? 'balanced' : dev < 3.4 ? 'slight' : 'noticeable',
    });
  }

  const overallDev =
    areas.length > 0 ? areas.reduce((s, a) => s + a.deviationPercent, 0) / areas.length : null;

  // Mild penalty ceiling so symmetry alone never gives 10/10
  const symScore =
    overallDev !== null ? Math.round(clamp(9.4 - overallDev * 0.82, 2.8, 9.4) * 10) / 10 : null;

  const mostNoticeableAreas = [...areas]
    .filter((a) => a.deviationPercent >= 2.2)
    .sort((a, b) => b.deviationPercent - a.deviationPercent)
    .slice(0, 3)
    .map((a) => `${a.label} (${a.deviationPercent.toFixed(1)}% offset)`);

  const confidence = confidenceFromPose(yawDeg, 'high');

  const metrics: MetricEstimate[] = [
    {
      id: 'sym-overall-dev',
      label: 'Mean Midline Deviation',
      value: round(overallDev, 2),
      displayValue: overallDev !== null ? `${overallDev.toFixed(2)}%` : 'N/A',
      unit: '% face scale',
      referenceRange: '0.5% – 2.5% (normal variation)',
      confidence,
      available: overallDev !== null,
      landmarksUsed: '14 bilateral pairs across eye, brow, nose, mouth, cheek, jaw, and chin',
      explanation:
        'Normalized horizontal and vertical landmark offset compared across the roll-corrected vertical facial midline.',
      caveat: 'Small asymmetries are universal and can also appear larger from camera lens distortion or mild head turn.',
    },
    {
      id: 'sym-midline-tilt',
      label: 'Head / Axis Roll',
      value: round(axis.tiltDeg, 1),
      displayValue: `${axis.tiltDeg.toFixed(1)}°`,
      unit: 'deg',
      referenceRange: '±5° frontal alignment',
      confidence,
      available: true,
      landmarksUsed: 'Eye outer corners (33, 263) & jaw corners (172, 397)',
      explanation: 'Measured roll angle used to normalize left-right comparisons so mild tilt does not distort symmetry.',
    },
  ];

  return {
    score: symScore,
    overallDeviationPercent: round(overallDev, 2),
    midlineTiltDeg: round(axis.tiltDeg, 1),
    confidence,
    areas,
    mostNoticeableAreas,
    metrics,
  };
}

function computeFacialThirds(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  hairlineVisibleOverride: 'auto' | 'visible' | 'covered',
  yawDeg: number
): FacialThirdsAnalysis {
  const foreheadTop = getPoint(landmarks, LM.FOREHEAD_TOP, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!glabella || !subnasale || !menton) {
    return {
      score: null,
      upperRatio: null,
      middleRatio: null,
      lowerRatio: null,
      upperEstimated: true,
      confidence: 'unavailable',
      note: 'Required vertical landmarks were unavailable.',
      metrics: [],
    };
  }

  const midLen = distance2D(glabella, subnasale);
  const lowLen = distance2D(subnasale, menton);

  if (hairlineVisibleOverride === 'covered' || !foreheadTop) {
    const midLowRatio = safeRatio(midLen, lowLen);
    const score = scoreAroundTarget(midLowRatio, 1.0, 0.1, 0.25, 9.0);
    const confidence: ConfidenceLevel = confidenceFromPose(yawDeg, 'medium');
    return {
      score,
      upperRatio: null,
      middleRatio: round(safeRatio(midLen, midLen + lowLen), 3),
      lowerRatio: round(safeRatio(lowLen, midLen + lowLen), 3),
      upperEstimated: false,
      confidence,
      note: 'Upper third (hairline to glabella) is marked unavailable because the hairline was indicated as covered or obscured. Score reflects middle-to-lower third balance only.',
      metrics: [
        {
          id: 'thirds-mid-low',
          label: 'Middle : Lower Third Ratio',
          value: round(midLowRatio, 2),
          displayValue: midLowRatio !== null ? `${midLowRatio.toFixed(2)} : 1` : 'N/A',
          unit: 'ratio',
          referenceRange: '0.90 – 1.10 : 1',
          confidence,
          available: midLowRatio !== null,
          landmarksUsed: 'Glabella (9), Subnasale (2), Menton (152)',
          explanation: 'Compares vertical midface height against lower facial height when hairline is unavailable.',
        },
        {
          id: 'thirds-upper',
          label: 'Upper Third (Hairline)',
          value: null,
          displayValue: 'Unavailable',
          unit: '%',
          referenceRange: '~30% – 36%',
          confidence: 'unavailable',
          available: false,
          landmarksUsed: 'Forehead proxy (10) — excluded',
          explanation: 'MediaPipe does not explicitly detect hairlines; excluded while hairline is covered.',
        },
      ],
    };
  }

  const upLen = distance2D(foreheadTop, glabella);
  const total = upLen + midLen + lowLen;
  if (total < 1e-5) {
    return {
      score: null,
      upperRatio: null,
      middleRatio: null,
      lowerRatio: null,
      upperEstimated: true,
      confidence: 'unavailable',
      note: 'Degenerate vertical span.',
      metrics: [],
    };
  }

  const upperRatio = upLen / total;
  const middleRatio = midLen / total;
  const lowerRatio = lowLen / total;

  // Note: landmark 10 tends to sit slightly below the true trichion on many faces,
  // so weight middle-vs-lower balance more strongly than landmark 10 unless user explicitly confirmed hairline.
  const midLowRatio = safeRatio(midLen, lowLen);
  const midLowScore = scoreAroundTarget(midLowRatio, 1.0, 0.08, 0.22, 9.4);
  const fullDeviation =
    (Math.abs(upperRatio - 1 / 3) +
      Math.abs(middleRatio - 1 / 3) +
      Math.abs(lowerRatio - 1 / 3)) /
    3;
  const fullThirdsScore = Math.round(clamp(9.4 - fullDeviation * 36, 2.5, 9.4) * 10) / 10;

  const isConfirmedVisible = hairlineVisibleOverride === 'visible';
  const combinedScore = isConfirmedVisible
    ? Math.round((fullThirdsScore * 0.65 + (midLowScore ?? fullThirdsScore) * 0.35) * 10) / 10
    : Math.round(((midLowScore ?? fullThirdsScore) * 0.72 + fullThirdsScore * 0.28) * 10) / 10;

  const confidence: ConfidenceLevel = isConfirmedVisible
    ? confidenceFromPose(yawDeg, 'medium')
    : 'low';

  const note = isConfirmedVisible
    ? 'Upper third uses landmark 10 as a hairline proxy. Because MediaPipe tracks forehead skin rather than hair follicles, treat upper-third percentage as approximate.'
    : 'Hairline cannot be detected directly by MediaPipe Face Landmarker. Upper third uses forehead landmark 10 as a low-confidence estimate; middle and lower thirds are higher confidence.';

  const metrics: MetricEstimate[] = [
    {
      id: 'thirds-upper',
      label: 'Upper Third (Proxy)',
      value: round(upperRatio * 100, 1),
      displayValue: `${(upperRatio * 100).toFixed(1)}%`,
      unit: '%',
      referenceRange: '~30% – 36%',
      confidence: isConfirmedVisible ? 'medium' : 'low',
      available: true,
      landmarksUsed: 'Forehead proxy (10) → Glabella (9)',
      explanation: 'Vertical proportion of the upper forehead region.',
      caveat: 'True hairline (trichion) may sit higher than landmark 10.',
    },
    {
      id: 'thirds-middle',
      label: 'Middle Third',
      value: round(middleRatio * 100, 1),
      displayValue: `${(middleRatio * 100).toFixed(1)}%`,
      unit: '%',
      referenceRange: '~30% – 36%',
      confidence: confidenceFromPose(yawDeg, 'high'),
      available: true,
      landmarksUsed: 'Glabella (9) → Subnasale (2)',
      explanation: 'Vertical proportion from brow ridge midpoint to base of nose.',
    },
    {
      id: 'thirds-lower',
      label: 'Lower Third',
      value: round(lowerRatio * 100, 1),
      displayValue: `${(lowerRatio * 100).toFixed(1)}%`,
      unit: '%',
      referenceRange: '~30% – 36%',
      confidence: confidenceFromPose(yawDeg, 'high'),
      available: true,
      landmarksUsed: 'Subnasale (2) → Menton (152)',
      explanation: 'Vertical proportion from base of nose to bottom of chin.',
    },
  ];

  return {
    score: combinedScore,
    upperRatio: round(upperRatio, 3),
    middleRatio: round(middleRatio, 3),
    lowerRatio: round(lowerRatio, 3),
    upperEstimated: !isConfirmedVisible,
    confidence,
    note,
    metrics,
  };
}

function computeFacialFifths(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  yawDeg: number
): FacialFifthsAnalysis {
  const rZyg = getPoint(landmarks, LM.RIGHT_ZYGOMA, aspectRatio);
  const rEyeOut = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const rEyeIn = getPoint(landmarks, LM.RIGHT_EYE_INNER, aspectRatio);
  const lEyeIn = getPoint(landmarks, LM.LEFT_EYE_INNER, aspectRatio);
  const lEyeOut = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  const lZyg = getPoint(landmarks, LM.LEFT_ZYGOMA, aspectRatio);
  const axis = buildMidlineAxis(landmarks, aspectRatio);

  if (!rZyg || !rEyeOut || !rEyeIn || !lEyeIn || !lEyeOut || !lZyg || !axis) {
    return {
      score: null,
      segments: null,
      averageDeviationPercent: null,
      confidence: 'unavailable',
      explanation: 'Required horizontal eye and cheek landmarks were unavailable.',
      metrics: [],
    };
  }

  // Project points onto roll-corrected horizontal axis
  const xs = [rZyg, rEyeOut, rEyeIn, lEyeIn, lEyeOut, lZyg].map((p) =>
    signedDistFromLine(p, axis.origin, axis.dirX.x, axis.dirX.y)
  );
  const span = Math.abs(xs[5] - xs[0]);
  if (span < 1e-5) {
    return {
      score: null,
      segments: null,
      averageDeviationPercent: null,
      confidence: 'unavailable',
      explanation: 'Horizontal facial width span was degenerate.',
      metrics: [],
    };
  }

  const segs = [
    Math.abs(xs[1] - xs[0]) / span,
    Math.abs(xs[2] - xs[1]) / span,
    Math.abs(xs[3] - xs[2]) / span,
    Math.abs(xs[4] - xs[3]) / span,
    Math.abs(xs[5] - xs[4]) / span,
  ];

  const deviations = segs.map((s) => Math.abs(s - 0.2) * 100);
  const avgDevPct = deviations.reduce((a, b) => a + b, 0) / 5;
  const score = Math.round(clamp(9.4 - avgDevPct * 0.95, 2.5, 9.4) * 10) / 10;
  const confidence = confidenceFromPose(yawDeg, 'high');

  const metrics: MetricEstimate[] = [
    {
      id: 'fifths-intercanthal',
      label: 'Center Fifth (Intercanthal)',
      value: round(segs[2] * 100, 1),
      displayValue: `${(segs[2] * 100).toFixed(1)}%`,
      unit: '% width',
      referenceRange: '18% – 22%',
      confidence,
      available: true,
      landmarksUsed: 'Inner eye corners (133, 362)',
      explanation: 'Horizontal share of face width between inner eye corners (classical heuristic ~20%).',
    },
    {
      id: 'fifths-avg-dev',
      label: 'Mean Fifths Deviation',
      value: round(avgDevPct, 2),
      displayValue: `${avgDevPct.toFixed(2)}%`,
      unit: '% from 20%',
      referenceRange: '< 2.5% deviation',
      confidence,
      available: true,
      landmarksUsed: '234 → 33 → 133 → 362 → 263 → 454',
      explanation: 'Average absolute difference of each horizontal segment from an equal 20% fifth.',
      caveat: 'Equal fifths are a classical artistic heuristic, not a universal beauty rule.',
    },
  ];

  return {
    score,
    segments: {
      rightOuter: round(segs[0] * 100, 1) ?? 20,
      rightEye: round(segs[1] * 100, 1) ?? 20,
      intercanthal: round(segs[2] * 100, 1) ?? 20,
      leftEye: round(segs[3] * 100, 1) ?? 20,
      leftOuter: round(segs[4] * 100, 1) ?? 20,
    },
    averageDeviationPercent: round(avgDevPct, 2),
    confidence,
    explanation:
      'Divides horizontal bizygomatic width into five zones: outer right cheek, right eye, intercanthal space, left eye, and outer left cheek.',
    metrics,
  };
}

function computeEyeArea(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  yawDeg: number
): EyeAreaAnalysis {
  const axis = buildMidlineAxis(landmarks, aspectRatio);
  const rOut = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const rIn = getPoint(landmarks, LM.RIGHT_EYE_INNER, aspectRatio);
  const rUp = getPoint(landmarks, LM.RIGHT_EYE_UPPER, aspectRatio);
  const rLow = getPoint(landmarks, LM.RIGHT_EYE_LOWER, aspectRatio);
  const lIn = getPoint(landmarks, LM.LEFT_EYE_INNER, aspectRatio);
  const lOut = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  const lUp = getPoint(landmarks, LM.LEFT_EYE_UPPER, aspectRatio);
  const lLow = getPoint(landmarks, LM.LEFT_EYE_LOWER, aspectRatio);
  const rBrow = getPoint(landmarks, LM.RIGHT_BROW_LOWER, aspectRatio);
  const lBrow = getPoint(landmarks, LM.LEFT_BROW_LOWER, aspectRatio);

  if (!axis || !rOut || !rIn || !rUp || !rLow || !lIn || !lOut || !lUp || !lLow) {
    return {
      score: null,
      canthalTiltDeg: null,
      canthalTiltRightDeg: null,
      canthalTiltLeftDeg: null,
      canthalTiltClass: 'unavailable',
      eyeWidthToHeightRatio: null,
      intercanthalToEyeWidthRatio: null,
      ipdToFaceWidthRatio: null,
      browToEyeRatio: null,
      eyelidVisibilityNote: 'Eye landmarks unavailable.',
      eyeSymmetryScore: null,
      browEyeHarmonyScore: null,
      confidence: 'unavailable',
      metrics: [],
    };
  }

  // Upward unit vector along the facial midline (-dirY)
  const upX = -axis.dirY.x;
  const upY = -axis.dirY.y;

  const rDx = Math.abs((rOut.x - rIn.x) * axis.dirX.x + (rOut.y - rIn.y) * axis.dirX.y);
  const rDy = (rOut.x - rIn.x) * upX + (rOut.y - rIn.y) * upY;
  const tiltRight = (Math.atan2(rDy, Math.max(rDx, 1e-6)) * 180) / Math.PI;

  const lDx = Math.abs((lOut.x - lIn.x) * axis.dirX.x + (lOut.y - lIn.y) * axis.dirX.y);
  const lDy = (lOut.x - lIn.x) * upX + (lOut.y - lIn.y) * upY;
  const tiltLeft = (Math.atan2(lDy, Math.max(lDx, 1e-6)) * 180) / Math.PI;

  const avgTilt = (tiltRight + tiltLeft) * 0.5;
  const tiltClass: EyeAreaAnalysis['canthalTiltClass'] =
    avgTilt >= 1.8 ? 'positive' : avgTilt <= -1.5 ? 'negative' : 'neutral';

  const rW = distance2D(rOut, rIn);
  const rH = distance2D(rUp, rLow);
  const lW = distance2D(lOut, lIn);
  const lH = distance2D(lUp, lLow);
  const avgEyeW = (rW + lW) * 0.5;
  const avgEyeH = (rH + lH) * 0.5;

  const whRatio = safeRatio(avgEyeW, avgEyeH);
  const icd = distance2D(rIn, lIn);
  const icdRatio = safeRatio(icd, avgEyeW);

  const pupils = getPupilCenters(landmarks, aspectRatio);
  const ipd = pupils.right && pupils.left ? distance2D(pupils.right, pupils.left) : null;
  const ipdRatio = ipd !== null ? safeRatio(ipd, faceWidth) : null;

  const rBrowGap = rBrow ? distance2D(rBrow, rUp) : null;
  const lBrowGap = lBrow ? distance2D(lBrow, lUp) : null;
  const avgBrowGap = meanDefined([rBrowGap, lBrowGap]);
  const browToEyeRatio = avgBrowGap !== null ? safeRatio(avgBrowGap, avgEyeH) : null;

  // Eye symmetry (width, aperture height, canthal tilt agreement)
  const wDiff = Math.abs(rW - lW) / Math.max(avgEyeW, 1e-6);
  const hDiff = Math.abs(rH - lH) / Math.max(avgEyeH, 1e-6);
  const tiltDiff = Math.abs(tiltRight - tiltLeft);
  const eyeSymScore =
    Math.round(clamp(9.4 - wDiff * 18 - hDiff * 8 - tiltDiff * 0.35, 2.5, 9.4) * 10) / 10;

  // Broad, inclusive visual-harmony rubric (neutral or slight positive tilt both score well!)
  const tiltScore = scoreAroundTarget(avgTilt, 2.5, 3.8, 6.5, 9.3);
  const whScore = scoreAroundTarget(whRatio, 3.05, 0.55, 1.1, 9.3);
  const icdScore = scoreAroundTarget(icdRatio, 1.0, 0.14, 0.32, 9.3);
  const ipdScore = scoreAroundTarget(ipdRatio, 0.455, 0.03, 0.07, 9.3);
  const browScore = scoreAroundTarget(browToEyeRatio, 1.35, 0.45, 0.9, 9.2);

  const score = round(
    meanDefined([tiltScore, whScore, icdScore, ipdScore, eyeSymScore, browScore]),
    1
  );

  const confidence = confidenceFromPose(yawDeg, pupils.usedIris ? 'high' : 'medium');

  const eyelidVisibilityNote =
    browToEyeRatio !== null
      ? 'Estimated brow-to-lid spacing uses landmarks 52/282 and upper eyelids 159/386. Exact upper eyelid crease exposure and orbital bone support cannot be reliably quantified from a 2D frontal webcam image alone.'
      : 'Brow landmarks were unavailable for eyelid spacing estimation.';

  const metrics: MetricEstimate[] = [
    {
      id: 'eye-canthal-tilt',
      label: 'Canthal Tilt (Mean)',
      value: round(avgTilt, 1),
      displayValue: `${avgTilt >= 0 ? '+' : ''}${avgTilt.toFixed(1)}° (${tiltClass})`,
      unit: 'deg',
      referenceRange: '-1° to +7° (neutral to mild positive)',
      confidence,
      available: true,
      landmarksUsed: 'Right (33, 133), Left (362, 263), roll-normalized to midline',
      explanation: 'Angle between the inner (endocanthion) and outer (exocanthion) eye corners.',
      caveat: 'Camera pitch or smiling squint can shift apparent tilt by several degrees.',
    },
    {
      id: 'eye-wh-ratio',
      label: 'Palpebral Fissure Ratio (W:H)',
      value: round(whRatio, 2),
      displayValue: whRatio !== null ? `${whRatio.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '2.5 – 3.6 : 1',
      confidence,
      available: whRatio !== null,
      landmarksUsed: 'Eye corners & upper/lower eyelids (159/145, 386/374)',
      explanation: 'Horizontal eye opening width divided by vertical aperture height.',
      caveat: 'Keep eyes relaxed and neutral; blinking or squinting alters this ratio.',
    },
    {
      id: 'eye-spacing-icd',
      label: 'Intercanthal / Eye Width',
      value: round(icdRatio, 2),
      displayValue: icdRatio !== null ? `${icdRatio.toFixed(2)}×` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.88 – 1.12×',
      confidence,
      available: icdRatio !== null,
      landmarksUsed: 'Inner corners (133, 362) vs eye width',
      explanation: 'Checks whether spacing between the inner corners roughly matches one eye width.',
    },
    {
      id: 'eye-ipd-ratio',
      label: 'IPD / Face Width',
      value: round(ipdRatio, 3),
      displayValue: ipdRatio !== null ? `${(ipdRatio * 100).toFixed(1)}%` : 'N/A',
      unit: '% width',
      referenceRange: '42% – 49%',
      confidence: pupils.usedIris ? confidence : 'medium',
      available: ipdRatio !== null,
      landmarksUsed: pupils.usedIris ? 'Iris centers (468, 473) / bizygomatic (234, 454)' : 'Corner midpoints / bizygomatic',
      explanation: 'Relative horizontal separation between pupils compared to facial width.',
    },
    {
      id: 'eye-brow-gap',
      label: 'Brow-to-Lid / Eye Height',
      value: round(browToEyeRatio, 2),
      displayValue: browToEyeRatio !== null ? `${browToEyeRatio.toFixed(2)}×` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.9 – 1.8×',
      confidence: 'medium',
      available: browToEyeRatio !== null,
      landmarksUsed: 'Lower brow (52, 282) & upper lid (159, 386)',
      explanation: 'Vertical space between the lower eyebrow edge and the upper eyelid relative to eye height.',
      caveat: 'Relax eyebrows; raising brows substantially inflates this reading.',
    },
  ];

  return {
    score,
    canthalTiltDeg: round(avgTilt, 1),
    canthalTiltRightDeg: round(tiltRight, 1),
    canthalTiltLeftDeg: round(tiltLeft, 1),
    canthalTiltClass: tiltClass,
    eyeWidthToHeightRatio: round(whRatio, 2),
    intercanthalToEyeWidthRatio: round(icdRatio, 2),
    ipdToFaceWidthRatio: round(ipdRatio, 3),
    browToEyeRatio: round(browToEyeRatio, 2),
    eyelidVisibilityNote,
    eyeSymmetryScore: eyeSymScore,
    browEyeHarmonyScore: browScore,
    confidence,
    metrics,
  };
}

function computeMidface(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  sym: SymmetryAnalysis,
  yawDeg: number
): MidfaceAnalysis {
  const pupils = getPupilCenters(landmarks, aspectRatio);
  const upperLip = getPoint(landmarks, LM.UPPER_LIP_TOP, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!pupils.right || !pupils.left || !upperLip || !glabella || !subnasale || !menton) {
    return {
      score: null,
      midfaceRatio: null,
      facialWidthToHeightRatio: null,
      noseToMidfaceRatio: null,
      cheekboneWidthRatio: null,
      midfaceSymmetryScore: null,
      profileRequiredNote: 'Forward growth requires a lateral profile view.',
      confidence: 'unavailable',
      metrics: [],
    };
  }

  const eyeMid = midpoint2D(pupils.right, pupils.left);
  const ipd = distance2D(pupils.right, pupils.left);
  const pupilToLip = distance2D(eyeMid, upperLip);
  const browToLip = distance2D(glabella, upperLip);
  const noseLen = distance2D(glabella, subnasale);
  const totalFaceH = distance2D(glabella, menton);

  // Classic midface ratio: IPD / pupil-to-upper-lip height (heuristic ~0.95 - 1.08)
  const midfaceRatio = safeRatio(ipd, pupilToLip);
  // Facial width-to-height ratio (bizygomatic / brow-to-upper-lip)
  const fWHR = safeRatio(faceWidth, browToLip);
  const noseToMidface = safeRatio(noseLen, pupilToLip);
  const cheekToHeight = safeRatio(faceWidth, totalFaceH);

  const cheekSym = sym.areas.find((a) => a.id === 'cheekbones')?.score ?? null;

  const sMid = scoreAroundTarget(midfaceRatio, 1.0, 0.1, 0.24, 9.3);
  const sFwhr = scoreAroundTarget(fWHR, 1.85, 0.22, 0.45, 9.2);
  const sNoseMid = scoreAroundTarget(noseToMidface, 0.85, 0.1, 0.22, 9.2);

  const score = round(meanDefined([sMid, sFwhr, sNoseMid, cheekSym]), 1);
  const confidence = confidenceFromPose(yawDeg, 'medium');

  const profileRequiredNote =
    'Forward growth, maxillary projection, and infraorbital bone support cannot be reliably assessed from a frontal 2D webcam image; those require a calibrated side-profile view or clinical imaging.';

  const metrics: MetricEstimate[] = [
    {
      id: 'midface-ratio',
      label: 'Midface Ratio (IPD / Height)',
      value: round(midfaceRatio, 2),
      displayValue: midfaceRatio !== null ? `${midfaceRatio.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.90 – 1.10 : 1',
      confidence,
      available: midfaceRatio !== null,
      landmarksUsed: 'Iris centers (468, 473) to upper lip top (0)',
      explanation: 'Interpupillary distance divided by vertical pupil-to-upper-lip height.',
      caveat: 'Sensitive to camera focal length (wide lenses close up elongate center features) and head pitch.',
    },
    {
      id: 'midface-fwhr',
      label: 'Upper Facial W:H Ratio (fWHR)',
      value: round(fWHR, 2),
      displayValue: fWHR !== null ? `${fWHR.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '1.65 – 2.08 : 1',
      confidence,
      available: fWHR !== null,
      landmarksUsed: 'Bizygomatic (234, 454) / Glabella (9) to Upper Lip (0)',
      explanation: 'Describes horizontal midface width relative to upper facial height.',
    },
    {
      id: 'midface-forward-growth',
      label: 'Forward Growth / Projection',
      value: null,
      displayValue: 'Requires profile view',
      unit: 'depth',
      referenceRange: 'Not measurable in 2D frontal view',
      confidence: 'unavailable',
      available: false,
      landmarksUsed: 'Unavailable in frontal 2D webcam image',
      explanation: profileRequiredNote,
    },
  ];

  return {
    score,
    midfaceRatio: round(midfaceRatio, 2),
    facialWidthToHeightRatio: round(fWHR, 2),
    noseToMidfaceRatio: round(noseToMidface, 2),
    cheekboneWidthRatio: round(cheekToHeight, 2),
    midfaceSymmetryScore: cheekSym,
    profileRequiredNote,
    confidence,
    metrics,
  };
}

function computeJawlineChin(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  sym: SymmetryAnalysis,
  viewMode: ViewMode,
  yawDeg: number
): JawlineChinAnalysis {
  const rGon = getPoint(landmarks, LM.RIGHT_GONION, aspectRatio);
  const lGon = getPoint(landmarks, LM.LEFT_GONION, aspectRatio);
  const rChin = getPoint(landmarks, LM.RIGHT_CHIN_SIDE, aspectRatio);
  const lChin = getPoint(landmarks, LM.LEFT_CHIN_SIDE, aspectRatio);
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const lipBot = getPoint(landmarks, LM.LOWER_LIP_BOTTOM, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!rGon || !lGon || !rChin || !lChin || !subnasale || !lipBot || !menton) {
    return {
      score: null,
      jawlineScore: null,
      chinScore: null,
      jawSymmetryScore: null,
      jawToCheekboneRatio: null,
      chinToLowerThirdRatio: null,
      chinWidthToJawRatio: null,
      gonialAngleEstimateDeg: null,
      gonialAngleAvailable: false,
      profileRequiredNote: 'Gonial angle and chin projection require a lateral profile view.',
      confidence: 'unavailable',
      metrics: [],
    };
  }

  const jawWidth = distance2D(rGon, lGon);
  const chinWidth = distance2D(rChin, lChin);
  const lowerThird = distance2D(subnasale, menton);
  const chinHeight = distance2D(lipBot, menton);

  const jawToCheek = safeRatio(jawWidth, faceWidth);
  const chinToLower = safeRatio(chinHeight, lowerThird);
  const chinToJaw = safeRatio(chinWidth, jawWidth);

  const jawSym = sym.areas.find((a) => a.id === 'jawline')?.score ?? null;
  const chinSym = sym.areas.find((a) => a.id === 'chin')?.score ?? null;

  const jawRatioScore = scoreAroundTarget(jawToCheek, 0.81, 0.08, 0.16, 9.2);
  const chinPropScore = scoreAroundTarget(chinToLower, 0.44, 0.08, 0.16, 9.2);
  const chinWidthScore = scoreAroundTarget(chinToJaw, 0.38, 0.08, 0.16, 9.1);

  const jawlineScore = round(meanDefined([jawRatioScore, jawSym]), 1);
  const chinScore = round(meanDefined([chinPropScore, chinWidthScore, chinSym]), 1);
  const overallJaw = round(meanDefined([jawlineScore, chinScore]), 1);

  // Only estimate 2D gonial angle in lateral profile mode; frontal projection distorts 3D angle!
  let gonialAngleEstimateDeg: number | null = null;
  let gonialAngleAvailable = false;
  if (viewMode === 'profile') {
    const useRight = yawDeg > 0;
    const ramus = getPoint(landmarks, useRight ? LM.RIGHT_RAMUS_UPPER : LM.LEFT_RAMUS_UPPER, aspectRatio);
    const gon = useRight ? rGon : lGon;
    if (ramus) {
      const ang = angleBetweenDeg(ramus, gon, menton);
      if (ang !== null && ang > 95 && ang < 155) {
        gonialAngleEstimateDeg = round(ang, 1);
        gonialAngleAvailable = true;
      }
    }
  }

  const profileRequiredNote =
    'True gonial angle, mandibular ramus height, jawline definition, and chin projection depend strongly on profile view, camera lens height, lighting, facial hair, and soft tissue — never infer bone structure confidently from a single 2D frontal frame.';

  const confidence: ConfidenceLevel = confidenceFromPose(yawDeg, 'medium');

  const metrics: MetricEstimate[] = [
    {
      id: 'jaw-to-cheek',
      label: 'Bigonial / Bizygomatic Ratio',
      value: round(jawToCheek, 2),
      displayValue: jawToCheek !== null ? `${(jawToCheek * 100).toFixed(1)}%` : 'N/A',
      unit: '% cheek width',
      referenceRange: '74% – 88%',
      confidence,
      available: jawToCheek !== null,
      landmarksUsed: 'Gonion proxy (172, 397) / Bizygomatic (234, 454)',
      explanation: 'Measures lower jaw width relative to cheekbone width in frontal view.',
      caveat: 'Beards, lighting shadows, and lens distance alter perceived jaw width.',
    },
    {
      id: 'chin-to-lower',
      label: 'Chin / Lower Third Height',
      value: round(chinToLower, 2),
      displayValue: chinToLower !== null ? `${(chinToLower * 100).toFixed(1)}%` : 'N/A',
      unit: '% lower third',
      referenceRange: '36% – 52%',
      confidence,
      available: chinToLower !== null,
      landmarksUsed: 'Lower lip (17) → Menton (152) / Subnasale (2) → Menton (152)',
      explanation: 'Proportion of the lower third occupied by the chin below the lower lip.',
    },
    {
      id: 'jaw-gonial-angle',
      label: 'Gonial Angle',
      value: gonialAngleEstimateDeg,
      displayValue:
        gonialAngleAvailable && gonialAngleEstimateDeg !== null
          ? `${gonialAngleEstimateDeg.toFixed(1)}° (profile est.)`
          : 'Requires profile view',
      unit: 'deg',
      referenceRange: '115° – 132° (profile view)',
      confidence: gonialAngleAvailable ? 'low' : 'unavailable',
      available: gonialAngleAvailable,
      landmarksUsed: 'Ramus upper (132/361), Gonion (172/397), Menton (152)',
      explanation: 'Angle between the mandibular ramus and lower jaw body.',
      caveat: profileRequiredNote,
    },
  ];

  return {
    score: overallJaw,
    jawlineScore,
    chinScore,
    jawSymmetryScore: meanDefined([jawSym, chinSym]) !== null ? round(meanDefined([jawSym, chinSym]), 1) : null,
    jawToCheekboneRatio: round(jawToCheek, 2),
    chinToLowerThirdRatio: round(chinToLower, 2),
    chinWidthToJawRatio: round(chinToJaw, 2),
    gonialAngleEstimateDeg,
    gonialAngleAvailable,
    profileRequiredNote,
    confidence,
    metrics,
  };
}

function computeCheekboneBalance(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  sym: SymmetryAnalysis,
  yawDeg: number
): CheekboneBalanceAnalysis {
  const rGon = getPoint(landmarks, LM.RIGHT_GONION, aspectRatio);
  const lGon = getPoint(landmarks, LM.LEFT_GONION, aspectRatio);
  const rTmp = getPoint(landmarks, LM.RIGHT_TEMPLE, aspectRatio);
  const lTmp = getPoint(landmarks, LM.LEFT_TEMPLE, aspectRatio);

  if (!rGon || !lGon || !rTmp || !lTmp || faceWidth < 1e-5) {
    return {
      score: null,
      cheekToJawRatio: null,
      cheekToTempleRatio: null,
      cheekSymmetryScore: null,
      zygomaticNote: 'Lateral cheek and temple landmarks unavailable.',
      confidence: 'unavailable',
      metrics: [],
    };
  }

  const jawW = distance2D(rGon, lGon);
  const templeW = distance2D(rTmp, lTmp);

  const cheekToJaw = safeRatio(faceWidth, jawW);
  const cheekToTemple = safeRatio(faceWidth, templeW);
  const cheekSym = sym.areas.find((a) => a.id === 'cheekbones')?.score ?? null;

  const sJaw = scoreAroundTarget(cheekToJaw, 1.24, 0.14, 0.28, 9.2);
  const sTemple = scoreAroundTarget(cheekToTemple, 1.13, 0.12, 0.24, 9.1);
  const score = round(meanDefined([sJaw, sTemple, cheekSym]), 1);
  const confidence = confidenceFromPose(yawDeg, 'medium');

  const zygomaticNote =
    'Frontal landmarks measure lateral cheek width balance relative to the temples and jaw. Three-dimensional zygomatic projection and ogee curve contour depend on lighting and side/3/4 angles.';

  const metrics: MetricEstimate[] = [
    {
      id: 'cheek-to-jaw',
      label: 'Cheekbone : Jaw Ratio',
      value: round(cheekToJaw, 2),
      displayValue: cheekToJaw !== null ? `${cheekToJaw.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '1.12 – 1.38 : 1',
      confidence,
      available: cheekToJaw !== null,
      landmarksUsed: 'Bizygomatic (234, 454) / Bigonial (172, 397)',
      explanation: 'Indicates upper-to-lower lateral width taper from cheekbones down to the jaw.',
    },
    {
      id: 'cheek-to-temple',
      label: 'Cheekbone : Temple Ratio',
      value: round(cheekToTemple, 2),
      displayValue: cheekToTemple !== null ? `${cheekToTemple.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '1.03 – 1.25 : 1',
      confidence,
      available: cheekToTemple !== null,
      landmarksUsed: 'Bizygomatic (234, 454) / Temples (54, 284)',
      explanation: 'Compares cheek prominence width against upper forehead/temple width.',
    },
  ];

  return {
    score,
    cheekToJawRatio: round(cheekToJaw, 2),
    cheekToTempleRatio: round(cheekToTemple, 2),
    cheekSymmetryScore: cheekSym,
    zygomaticNote,
    confidence,
    metrics,
  };
}

function computeNose(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  faceWidth: number,
  sym: SymmetryAnalysis,
  viewMode: ViewMode,
  yawDeg: number
): NoseAnalysis {
  const rAlar = getPoint(landmarks, LM.RIGHT_ALAR, aspectRatio);
  const lAlar = getPoint(landmarks, LM.LEFT_ALAR, aspectRatio);
  const rEyeIn = getPoint(landmarks, LM.RIGHT_EYE_INNER, aspectRatio);
  const lEyeIn = getPoint(landmarks, LM.LEFT_EYE_INNER, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const nasion = getPoint(landmarks, LM.NASION, aspectRatio);
  const noseTip = getPoint(landmarks, LM.NOSE_TIP, aspectRatio);
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const upperLip = getPoint(landmarks, LM.UPPER_LIP_TOP, aspectRatio);
  const mouthR = getPoint(landmarks, LM.MOUTH_RIGHT, aspectRatio);
  const mouthL = getPoint(landmarks, LM.MOUTH_LEFT, aspectRatio);

  if (!rAlar || !lAlar || !rEyeIn || !lEyeIn || !glabella || !nasion || !subnasale || !mouthR || !mouthL) {
    return {
      score: null,
      noseToFaceWidthRatio: null,
      alarToIntercanthalRatio: null,
      noseLengthToMidfaceRatio: null,
      noseToLipWidthRatio: null,
      noseSymmetryScore: null,
      nasolabialAngleDeg: null,
      profileViewNote: 'Nose landmarks unavailable.',
      confidence: 'unavailable',
      metrics: [],
    };
  }

  const noseWidth = distance2D(rAlar, lAlar);
  const icd = distance2D(rEyeIn, lEyeIn);
  const noseLen = distance2D(nasion, subnasale);
  const midThirdLen = distance2D(glabella, subnasale);
  const mouthWidth = distance2D(mouthR, mouthL);

  const noseFaceRatio = safeRatio(noseWidth, faceWidth);
  const alarToIcd = safeRatio(noseWidth, icd);
  const noseMidRatio = safeRatio(noseLen, midThirdLen);
  const noseToLip = safeRatio(noseWidth, mouthWidth);

  const noseSym = sym.areas.find((a) => a.id === 'nose')?.score ?? null;

  const sAlar = scoreAroundTarget(alarToIcd, 1.02, 0.14, 0.28, 9.3);
  const sWidth = scoreAroundTarget(noseFaceRatio, 0.24, 0.04, 0.08, 9.2);
  const sLip = scoreAroundTarget(noseToLip, 0.72, 0.1, 0.22, 9.2);
  const score = round(meanDefined([sAlar, sWidth, sLip, noseSym]), 1);

  let nasolabialAngleDeg: number | null = null;
  if (viewMode === 'profile' && noseTip && upperLip) {
    const ang = angleBetweenDeg(noseTip, subnasale, upperLip);
    if (ang !== null && ang > 65 && ang < 135) {
      nasolabialAngleDeg = round(ang, 1);
    }
  }

  const profileViewNote =
    'Nasolabial angle, dorsal hump profile, and nasal tip projection require a clean lateral profile view.';
  const confidence = confidenceFromPose(yawDeg, 'high');

  const metrics: MetricEstimate[] = [
    {
      id: 'nose-alar-icd',
      label: 'Alar Width / Intercanthal Distance',
      value: round(alarToIcd, 2),
      displayValue: alarToIcd !== null ? `${alarToIcd.toFixed(2)}×` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.88 – 1.16×',
      confidence,
      available: alarToIcd !== null,
      landmarksUsed: 'Alar base (48, 278) / Inner eye corners (133, 362)',
      explanation: 'Compares nostril wing width against inner eye corner spacing.',
    },
    {
      id: 'nose-to-face-width',
      label: 'Nose / Face Width Ratio',
      value: round(noseFaceRatio, 3),
      displayValue: noseFaceRatio !== null ? `${(noseFaceRatio * 100).toFixed(1)}%` : 'N/A',
      unit: '% width',
      referenceRange: '20% – 28%',
      confidence,
      available: noseFaceRatio !== null,
      landmarksUsed: 'Alar base (48, 278) / Bizygomatic (234, 454)',
      explanation: 'Horizontal share of face width occupied by the nasal base.',
    },
    {
      id: 'nose-to-mouth',
      label: 'Nose / Mouth Width Ratio',
      value: round(noseToLip, 2),
      displayValue: noseToLip !== null ? `${noseToLip.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.62 – 0.82 : 1',
      confidence,
      available: noseToLip !== null,
      landmarksUsed: 'Alar base (48, 278) / Mouth corners (61, 291)',
      explanation: 'Describes proportional balance between the nasal base and mouth width.',
    },
    {
      id: 'nose-nasolabial',
      label: 'Nasolabial Angle',
      value: nasolabialAngleDeg,
      displayValue:
        nasolabialAngleDeg !== null ? `${nasolabialAngleDeg.toFixed(1)}° (profile)` : 'Requires profile view',
      unit: 'deg',
      referenceRange: '90° – 110° (profile view)',
      confidence: nasolabialAngleDeg !== null ? 'low' : 'unavailable',
      available: nasolabialAngleDeg !== null,
      landmarksUsed: 'Nasal tip (4), Subnasale (2), Upper lip (0)',
      explanation: profileViewNote,
    },
  ];

  return {
    score,
    noseToFaceWidthRatio: round(noseFaceRatio, 3),
    alarToIntercanthalRatio: round(alarToIcd, 2),
    noseLengthToMidfaceRatio: round(noseMidRatio, 2),
    noseToLipWidthRatio: round(noseToLip, 2),
    noseSymmetryScore: noseSym,
    nasolabialAngleDeg,
    profileViewNote,
    confidence,
    metrics,
  };
}

function computeLipsPhiltrum(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number,
  sym: SymmetryAnalysis,
  yawDeg: number
): LipsPhiltrumAnalysis {
  const subnasale = getPoint(landmarks, LM.SUBNASALE, aspectRatio);
  const upOut = getPoint(landmarks, LM.UPPER_LIP_TOP, aspectRatio);
  const upIn = getPoint(landmarks, LM.UPPER_LIP_INNER, aspectRatio);
  const lowIn = getPoint(landmarks, LM.LOWER_LIP_INNER, aspectRatio);
  const lowOut = getPoint(landmarks, LM.LOWER_LIP_BOTTOM, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);
  const mouthR = getPoint(landmarks, LM.MOUTH_RIGHT, aspectRatio);
  const mouthL = getPoint(landmarks, LM.MOUTH_LEFT, aspectRatio);
  const rAlar = getPoint(landmarks, LM.RIGHT_ALAR, aspectRatio);
  const lAlar = getPoint(landmarks, LM.LEFT_ALAR, aspectRatio);
  const pupils = getPupilCenters(landmarks, aspectRatio);

  if (!subnasale || !upOut || !upIn || !lowIn || !lowOut || !menton || !mouthR || !mouthL || !rAlar || !lAlar) {
    return {
      score: null,
      upperToLowerLipRatio: null,
      philtrumToChinRatio: null,
      mouthToNoseWidthRatio: null,
      mouthToInterpupillaryRatio: null,
      lipSymmetryScore: null,
      confidence: 'unavailable',
      metrics: [],
    };
  }

  const upThick = distance2D(upOut, upIn);
  const lowThick = distance2D(lowIn, lowOut);
  const philtrum = distance2D(subnasale, upOut);
  const chin = distance2D(lowOut, menton);
  const mouthW = distance2D(mouthR, mouthL);
  const noseW = distance2D(rAlar, lAlar);
  const ipd = pupils.right && pupils.left ? distance2D(pupils.right, pupils.left) : null;

  const lipRatio = safeRatio(upThick, lowThick);
  const philRatio = safeRatio(philtrum, chin);
  const mouthNose = safeRatio(mouthW, noseW);
  const mouthIpd = ipd !== null ? safeRatio(mouthW, ipd) : null;
  const lipSym = sym.areas.find((a) => a.id === 'mouth')?.score ?? null;

  const sLip = scoreAroundTarget(lipRatio, 0.65, 0.16, 0.35, 9.2);
  const sPhil = scoreAroundTarget(philRatio, 0.45, 0.1, 0.22, 9.2);
  const sMouth = scoreAroundTarget(mouthNose, 1.42, 0.18, 0.38, 9.2);
  const score = round(meanDefined([sLip, sPhil, sMouth, lipSym]), 1);
  const confidence = confidenceFromPose(yawDeg, 'high');

  const metrics: MetricEstimate[] = [
    {
      id: 'lips-vermilion-ratio',
      label: 'Upper : Lower Lip Ratio',
      value: round(lipRatio, 2),
      displayValue: lipRatio !== null ? `${lipRatio.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.50 – 0.85 : 1',
      confidence,
      available: lipRatio !== null,
      landmarksUsed: 'Upper vermilion (0–13) / Lower vermilion (14–17)',
      explanation: 'Compares visible upper lip thickness to lower lip thickness.',
      caveat: 'Keep lips closed and relaxed; speaking or smiling invalidates vermilion ratio.',
    },
    {
      id: 'lips-philtrum-chin',
      label: 'Philtrum : Chin Ratio',
      value: round(philRatio, 2),
      displayValue: philRatio !== null ? `${philRatio.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '0.35 – 0.56 : 1',
      confidence,
      available: philRatio !== null,
      landmarksUsed: 'Subnasale (2) → Upper lip (0) vs Lower lip (17) → Menton (152)',
      explanation: 'Evaluates upper-lip skin length (philtrum) relative to chin height.',
    },
    {
      id: 'lips-mouth-nose',
      label: 'Mouth : Nose Width Ratio',
      value: round(mouthNose, 2),
      displayValue: mouthNose !== null ? `${mouthNose.toFixed(2)} : 1` : 'N/A',
      unit: 'ratio',
      referenceRange: '1.25 – 1.62 : 1',
      confidence,
      available: mouthNose !== null,
      landmarksUsed: 'Mouth corners (61, 291) / Alar base (48, 278)',
      explanation: 'Describes horizontal lip width relative to the width of the nose.',
    },
  ];

  return {
    score,
    upperToLowerLipRatio: round(lipRatio, 2),
    philtrumToChinRatio: round(philRatio, 2),
    mouthToNoseWidthRatio: round(mouthNose, 2),
    mouthToInterpupillaryRatio: round(mouthIpd, 2),
    lipSymmetryScore: lipSym,
    confidence,
    metrics,
  };
}

export function analyzeGeometry(
  landmarks: readonly NormalizedLandmark[],
  options: GeometryOptions
): GeometricAnalysis | null {
  if (!landmarks || landmarks.length < 468) return null;
  const aspectRatio = options.aspectRatio > 0 ? options.aspectRatio : 16 / 9;
  const yawDeg = options.yawDeg ?? 0;
  const viewMode: ViewMode =
    options.viewMode ?? (Math.abs(yawDeg) >= 38 ? 'profile' : Math.abs(yawDeg) >= 14 ? 'oblique' : 'frontal');

  const rZyg = getPoint(landmarks, LM.RIGHT_ZYGOMA, aspectRatio);
  const lZyg = getPoint(landmarks, LM.LEFT_ZYGOMA, aspectRatio);
  const glabella = getPoint(landmarks, LM.GLABELLA, aspectRatio);
  const menton = getPoint(landmarks, LM.MENTON, aspectRatio);

  if (!rZyg || !lZyg || !glabella || !menton) return null;

  const faceWidth = distance2D(rZyg, lZyg);
  const faceHeight = distance2D(glabella, menton);
  if (faceWidth < 1e-4 || faceHeight < 1e-4) return null;

  const symmetry = computeSymmetry(landmarks, aspectRatio, faceWidth, faceHeight, yawDeg);
  const thirds = computeFacialThirds(
    landmarks,
    aspectRatio,
    options.hairlineVisibleOverride ?? 'auto',
    yawDeg
  );
  const fifths = computeFacialFifths(landmarks, aspectRatio, yawDeg);
  const eyes = computeEyeArea(landmarks, aspectRatio, faceWidth, yawDeg);
  const midface = computeMidface(landmarks, aspectRatio, faceWidth, symmetry, yawDeg);
  const jawline = computeJawlineChin(landmarks, aspectRatio, faceWidth, symmetry, viewMode, yawDeg);
  const nose = computeNose(landmarks, aspectRatio, faceWidth, symmetry, viewMode, yawDeg);
  const lips = computeLipsPhiltrum(landmarks, aspectRatio, symmetry, yawDeg);
  const cheekbones = computeCheekboneBalance(landmarks, aspectRatio, faceWidth, symmetry, yawDeg);

  return {
    aspectRatio,
    viewMode,
    symmetry,
    thirds,
    fifths,
    eyes,
    midface,
    jawline,
    nose,
    lips,
    cheekbones,
    harmonyNote:
      'Overall feature harmony combines inter-region balance (consistency across measured zones) with lip-philtrum proportion harmony. It is a transparent geometric heuristic, not a universal standard of attractiveness.',
  };
}
