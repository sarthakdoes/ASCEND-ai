import type { NormalizedLandmark, Point2D } from '../types/analysis';

/**
 * Canonical MediaPipe Face Landmarker (478-point) landmark indices.
 * Coordinate convention in unmirrored image space:
 *  - "right*" refers to the subject's anatomical right (viewer's left in frontal unmirrored view).
 *  - "left*" refers to the subject's anatomical left (viewer's right in frontal unmirrored view).
 */
export const LM = {
  // Midline
  FOREHEAD_TOP: 10, // Approximate upper forehead proxy (not guaranteed true trichion/hairline)
  FOREHEAD_UPPER: 151,
  GLABELLA: 9,
  NASION: 168,
  NOSE_BRIDGE_MID: 6,
  NOSE_TIP: 4,
  NOSE_TIP_LOWER: 1,
  SUBNASALE: 2,
  UPPER_LIP_TOP: 0,
  UPPER_LIP_INNER: 13,
  LOWER_LIP_INNER: 14,
  LOWER_LIP_BOTTOM: 17,
  LABIOMENTAL: 18,
  CHIN_UPPER: 200,
  MENTON: 152,

  // Eyes (outer/inner corners + vertical eyelids)
  RIGHT_EYE_OUTER: 33,
  RIGHT_EYE_INNER: 133,
  RIGHT_EYE_UPPER: 159,
  RIGHT_EYE_LOWER: 145,
  LEFT_EYE_INNER: 362,
  LEFT_EYE_OUTER: 263,
  LEFT_EYE_UPPER: 386,
  LEFT_EYE_LOWER: 374,

  // Irises (468..477 when refined iris model is active)
  RIGHT_IRIS_CENTER: 468,
  LEFT_IRIS_CENTER: 473,

  // Eyebrows
  RIGHT_BROW_OUTER: 70,
  RIGHT_BROW_ARCH: 105,
  RIGHT_BROW_MID: 66,
  RIGHT_BROW_INNER: 107,
  RIGHT_BROW_LOWER: 52,
  LEFT_BROW_INNER: 336,
  LEFT_BROW_MID: 296,
  LEFT_BROW_ARCH: 334,
  LEFT_BROW_OUTER: 300,
  LEFT_BROW_LOWER: 282,

  // Nose
  RIGHT_ALAR: 48,
  LEFT_ALAR: 278,
  RIGHT_NOSTRIL_SILL: 98,
  LEFT_NOSTRIL_SILL: 327,
  RIGHT_ALAR_CREASE: 129,
  LEFT_ALAR_CREASE: 358,

  // Mouth / Lips
  MOUTH_RIGHT: 61,
  MOUTH_LEFT: 291,
  CUPID_BOW_RIGHT: 37,
  CUPID_BOW_LEFT: 267,

  // Face width / Zygomatic / Temples / Mandible / Chin
  RIGHT_ZYGOMA: 234, // Lateral cheek/ear-side bizygomatic extreme
  LEFT_ZYGOMA: 454,
  RIGHT_MALAR: 123, // Mid-cheek prominence contour
  LEFT_MALAR: 352,
  RIGHT_TEMPLE: 54,
  LEFT_TEMPLE: 284,
  RIGHT_RAMUS_UPPER: 132,
  LEFT_RAMUS_UPPER: 361,
  RIGHT_GONION: 172, // Jaw corner (gonial angle proxy)
  LEFT_GONION: 397,
  RIGHT_JAW_MID: 136,
  LEFT_JAW_MID: 365,
  RIGHT_CHIN_SIDE: 176,
  LEFT_CHIN_SIDE: 400,
} as const;

export const CONTOURS = {
  RIGHT_EYE: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 33],
  LEFT_EYE: [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382, 362],
  RIGHT_BROW: [70, 63, 105, 66, 107],
  LEFT_BROW: [336, 296, 334, 293, 300],
  NOSE_BRIDGE: [168, 6, 197, 195, 5, 4, 2],
  NOSE_BASE: [48, 64, 98, 2, 327, 294, 278],
  LIPS_OUTER: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61],
  LIPS_INNER: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78],
  JAWLINE: [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454],
  FACE_OVAL: [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
    152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
  ],
  RIGHT_IRIS: [469, 470, 471, 472, 469],
  LEFT_IRIS: [474, 475, 476, 477, 474],
} as const;

export const SYMMETRY_PAIRS: ReadonlyArray<{
  area: 'eyes' | 'eyebrows' | 'nose' | 'mouth' | 'cheekbones' | 'jawline' | 'chin';
  right: number;
  left: number;
}> = [
  { area: 'eyes', right: LM.RIGHT_EYE_OUTER, left: LM.LEFT_EYE_OUTER },
  { area: 'eyes', right: LM.RIGHT_EYE_INNER, left: LM.LEFT_EYE_INNER },
  { area: 'eyes', right: LM.RIGHT_EYE_UPPER, left: LM.LEFT_EYE_UPPER },
  { area: 'eyebrows', right: LM.RIGHT_BROW_OUTER, left: LM.LEFT_BROW_OUTER },
  { area: 'eyebrows', right: LM.RIGHT_BROW_ARCH, left: LM.LEFT_BROW_ARCH },
  { area: 'eyebrows', right: LM.RIGHT_BROW_INNER, left: LM.LEFT_BROW_INNER },
  { area: 'nose', right: LM.RIGHT_ALAR, left: LM.LEFT_ALAR },
  { area: 'nose', right: LM.RIGHT_NOSTRIL_SILL, left: LM.LEFT_NOSTRIL_SILL },
  { area: 'mouth', right: LM.MOUTH_RIGHT, left: LM.MOUTH_LEFT },
  { area: 'cheekbones', right: LM.RIGHT_ZYGOMA, left: LM.LEFT_ZYGOMA },
  { area: 'cheekbones', right: LM.RIGHT_MALAR, left: LM.LEFT_MALAR },
  { area: 'jawline', right: LM.RIGHT_GONION, left: LM.LEFT_GONION },
  { area: 'jawline', right: LM.RIGHT_JAW_MID, left: LM.LEFT_JAW_MID },
  { area: 'chin', right: LM.RIGHT_CHIN_SIDE, left: LM.LEFT_CHIN_SIDE },
];

export function isValidLandmark(lm: NormalizedLandmark | undefined): lm is NormalizedLandmark {
  if (!lm) return false;
  if (!Number.isFinite(lm.x) || !Number.isFinite(lm.y) || !Number.isFinite(lm.z)) return false;
  return true;
}

export function getPoint(
  landmarks: readonly NormalizedLandmark[],
  index: number,
  aspectRatio: number
): Point2D | null {
  const lm = landmarks[index];
  if (!isValidLandmark(lm)) return null;
  return { x: lm.x * aspectRatio, y: lm.y };
}

export function distance2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint2D(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

export function angleBetweenDeg(a: Point2D, vertex: Point2D, b: Point2D): number | null {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = b.x - vertex.x;
  const v2y = b.y - vertex.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return null;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Signed distance of a point from a line defined by point p0 and unit normal n.
 */
export function signedDistFromLine(p: Point2D, p0: Point2D, nx: number, ny: number): number {
  return (p.x - p0.x) * nx + (p.y - p0.y) * ny;
}

/**
 * Compute eye centers using iris centers (468, 473) when available, else corner midpoints.
 */
export function getPupilCenters(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): { right: Point2D | null; left: Point2D | null; usedIris: boolean } {
  const rIris = landmarks.length > LM.LEFT_IRIS_CENTER ? getPoint(landmarks, LM.RIGHT_IRIS_CENTER, aspectRatio) : null;
  const lIris = landmarks.length > LM.LEFT_IRIS_CENTER ? getPoint(landmarks, LM.LEFT_IRIS_CENTER, aspectRatio) : null;
  if (rIris && lIris) {
    return { right: rIris, left: lIris, usedIris: true };
  }
  const rOuter = getPoint(landmarks, LM.RIGHT_EYE_OUTER, aspectRatio);
  const rInner = getPoint(landmarks, LM.RIGHT_EYE_INNER, aspectRatio);
  const lInner = getPoint(landmarks, LM.LEFT_EYE_INNER, aspectRatio);
  const lOuter = getPoint(landmarks, LM.LEFT_EYE_OUTER, aspectRatio);
  return {
    right: rOuter && rInner ? midpoint2D(rOuter, rInner) : null,
    left: lInner && lOuter ? midpoint2D(lInner, lOuter) : null,
    usedIris: false,
  };
}

/**
 * MediaPipe Tasks Vision declares `visibility: number` as required on every
 * NormalizedLandmark, yet FaceLandmarker defaults it to 0 across the entire
 * mesh when per-landmark visibility scores are not produced. Only treat
 * visibility as meaningful when a substantial fraction of landmarks report > 0.
 */
export function hasPopulatedVisibility(landmarks: readonly NormalizedLandmark[]): boolean {
  if (!landmarks.length) return false;
  let populated = 0;
  for (let i = 0; i < landmarks.length; i++) {
    const v = landmarks[i]?.visibility;
    if (typeof v === 'number' && v > 0) populated += 1;
  }
  return populated > 0;
}

export function hasRequiredLandmarks(
  landmarks: readonly NormalizedLandmark[],
  indices: readonly number[]
): boolean {
  const checkVisibility = hasPopulatedVisibility(landmarks);
  return indices.every((idx) => {
    const lm = landmarks[idx];
    return isValidLandmark(lm) && (!checkVisibility || lm.visibility === undefined || lm.visibility > 0.35);
  });
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function safeRatio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || Math.abs(denominator) < 1e-6) {
    return null;
  }
  const r = numerator / denominator;
  return Number.isFinite(r) ? r : null;
}
