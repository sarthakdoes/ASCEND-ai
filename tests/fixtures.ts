import type { NormalizedLandmark } from '../src/types/analysis';
import { LM } from '../src/engine/landmarks';

export interface CanonicalFaceOptions {
  aspectRatio?: number;
  scale?: number;
  centerX?: number;
  centerY?: number;
  canthalTiltDeg?: number;
  asymmetryShiftX?: number; // applied to left mouth/brow/cheek
  rollDeg?: number;
  yawOffset?: number; // shifts midline features horizontally relative to outer face
  overrideUpperThird?: number; // multiplies forehead-to-glabella height
}

/**
 * Generates a realistic 478-point normalized MediaPipe landmark array whose
 * geometric ratios are well-balanced in physical metric space (after multiplying x by aspectRatio).
 */
export function buildCanonicalFace(options: CanonicalFaceOptions = {}): NormalizedLandmark[] {
  const aspect = options.aspectRatio ?? 16 / 9;
  const s = options.scale ?? 0.52; // face height ratio ~0.52
  const cx = options.centerX ?? 0.5;
  const cy = options.centerY ?? 0.5;
  const tiltRad = ((options.canthalTiltDeg ?? 2.5) * Math.PI) / 180;
  const asym = options.asymmetryShiftX ?? 0;
  const rollRad = ((options.rollDeg ?? 0) * Math.PI) / 180;
  const yawShift = options.yawOffset ?? 0;
  const upperScale = options.overrideUpperThird ?? 1;

  // Fill with valid baseline points near center so no index is undefined
  const lms: NormalizedLandmark[] = Array.from({ length: 478 }, () => ({
    x: cx,
    y: cy,
    z: 0,
    visibility: 0.99,
  }));

  // Work in metric coords centered at (0, 0) where face height ~ s
  const set = (idx: number, mx: number, my: number, mz = 0) => {
    const rx = mx * Math.cos(rollRad) - my * Math.sin(rollRad);
    const ry = mx * Math.sin(rollRad) + my * Math.cos(rollRad);
    lms[idx] = {
      x: cx + rx / aspect,
      y: cy + ry,
      z: mz / aspect,
      visibility: 0.99,
    };
  };

  // Vertical thirds: each ~ 0.175 * s/0.52 -> total height = 0.525 when s = 0.52
  const h = s / 3;
  const foreheadY = -1.5 * h * upperScale;
  const glabellaY = -0.5 * h;
  const subnasaleY = 0.5 * h;
  const mentonY = 1.5 * h;

  // Width scaled to face height (~0.77 * s bizygomatic width)
  const wHalf = s * 0.39; // total face width = 0.78 * s

  // Midline
  set(LM.FOREHEAD_TOP, yawShift, foreheadY);
  set(LM.FOREHEAD_UPPER, yawShift, foreheadY + h * 0.35);
  set(LM.GLABELLA, yawShift, glabellaY);
  set(LM.NASION, yawShift, glabellaY + h * 0.15);
  set(LM.NOSE_BRIDGE_MID, yawShift, glabellaY + h * 0.4);
  set(LM.NOSE_TIP, yawShift * 1.15, subnasaleY - h * 0.18, -0.05);
  set(LM.NOSE_TIP_LOWER, yawShift * 1.1, subnasaleY - h * 0.08, -0.04);
  set(LM.SUBNASALE, yawShift, subnasaleY);

  // Lips & philtrum (philtrum:chin ~ 0.44:1, upper:lower vermilion ~ 0.65:1)
  const philtrumH = h * 0.25;
  const upperLipTopY = subnasaleY + philtrumH;
  const upperLipThick = h * 0.1;
  const lowerLipThick = h * 0.155;
  const mouthY = upperLipTopY + upperLipThick;
  const lowerLipBotY = mouthY + lowerLipThick;

  set(LM.UPPER_LIP_TOP, yawShift, upperLipTopY);
  set(LM.UPPER_LIP_INNER, yawShift, mouthY);
  set(LM.LOWER_LIP_INNER, yawShift, mouthY);
  set(LM.LOWER_LIP_BOTTOM, yawShift, lowerLipBotY);
  set(LM.LABIOMENTAL, yawShift, lowerLipBotY + h * 0.12);
  set(LM.CHIN_UPPER, yawShift, lowerLipBotY + h * 0.28);
  set(LM.MENTON, yawShift, mentonY);

  // Eyes placed along horizontal fifths (each fifth = 0.20 * totalWidth = 0.4 * wHalf)
  const fifth = (wHalf * 2) / 5;
  const eyeY = glabellaY + h * 0.32;
  const eyeH = fifth / 3.05; // palpebral fissure ratio ~3.05:1
  const outerLift = Math.tan(tiltRad) * fifth;

  // Subject's right eye (viewer left, negative x)
  set(LM.RIGHT_EYE_INNER, -fifth * 0.5, eyeY);
  set(LM.RIGHT_EYE_OUTER, -fifth * 1.5, eyeY - outerLift);
  set(LM.RIGHT_EYE_UPPER, -fifth, eyeY - eyeH * 0.5 - outerLift * 0.5);
  set(LM.RIGHT_EYE_LOWER, -fifth, eyeY + eyeH * 0.5 - outerLift * 0.5);
  set(LM.RIGHT_IRIS_CENTER, -fifth, eyeY - outerLift * 0.5);

  // Subject's left eye (viewer right, positive x)
  set(LM.LEFT_EYE_INNER, fifth * 0.5, eyeY);
  set(LM.LEFT_EYE_OUTER, fifth * 1.5, eyeY - outerLift);
  set(LM.LEFT_EYE_UPPER, fifth, eyeY - eyeH * 0.5 - outerLift * 0.5);
  set(LM.LEFT_EYE_LOWER, fifth, eyeY + eyeH * 0.5 - outerLift * 0.5);
  set(LM.LEFT_IRIS_CENTER, fifth, eyeY - outerLift * 0.5);

  // Eyebrows (brow-to-lid gap ~ 1.3 * eyeH)
  const browGap = eyeH * 1.3;
  set(LM.RIGHT_BROW_OUTER, -fifth * 1.55, eyeY - eyeH * 0.5 - browGap * 0.8);
  set(LM.RIGHT_BROW_ARCH, -fifth * 1.15, eyeY - eyeH * 0.5 - browGap * 1.25);
  set(LM.RIGHT_BROW_MID, -fifth * 0.9, eyeY - eyeH * 0.5 - browGap * 1.15);
  set(LM.RIGHT_BROW_INNER, -fifth * 0.5, eyeY - eyeH * 0.5 - browGap * 0.95);
  set(LM.RIGHT_BROW_LOWER, -fifth, eyeY - eyeH * 0.5 - browGap);

  set(LM.LEFT_BROW_INNER, fifth * 0.5, eyeY - eyeH * 0.5 - browGap * 0.95);
  set(LM.LEFT_BROW_MID, fifth * 0.9, eyeY - eyeH * 0.5 - browGap * 1.15);
  set(LM.LEFT_BROW_ARCH, fifth * 1.15 + asym, eyeY - eyeH * 0.5 - browGap * 1.25);
  set(LM.LEFT_BROW_OUTER, fifth * 1.55 + asym, eyeY - eyeH * 0.5 - browGap * 0.8);
  set(LM.LEFT_BROW_LOWER, fifth, eyeY - eyeH * 0.5 - browGap);

  // Nose alar width (~0.24 * faceWidth ~ 0.96 * fifth)
  const alarHalf = fifth * 0.51;
  set(LM.RIGHT_ALAR, -alarHalf + yawShift, subnasaleY - h * 0.04);
  set(LM.LEFT_ALAR, alarHalf + yawShift, subnasaleY - h * 0.04);
  set(LM.RIGHT_NOSTRIL_SILL, -alarHalf * 0.65 + yawShift, subnasaleY);
  set(LM.LEFT_NOSTRIL_SILL, alarHalf * 0.65 + yawShift, subnasaleY);

  // Mouth corners (~1.42 * noseWidth)
  const mouthHalf = alarHalf * 1.42;
  set(LM.MOUTH_RIGHT, -mouthHalf, mouthY);
  set(LM.MOUTH_LEFT, mouthHalf + asym, mouthY);
  set(LM.CUPID_BOW_RIGHT, -mouthHalf * 0.25, upperLipTopY - h * 0.02);
  set(LM.CUPID_BOW_LEFT, mouthHalf * 0.25, upperLipTopY - h * 0.02);

  // Bizygomatic width, malar, temple, ramus, gonion, mid-jaw, chin sides
  set(LM.RIGHT_ZYGOMA, -wHalf, eyeY + h * 0.35);
  set(LM.LEFT_ZYGOMA, wHalf + asym, eyeY + h * 0.35);
  set(LM.RIGHT_MALAR, -wHalf * 0.78, eyeY + h * 0.42);
  set(LM.LEFT_MALAR, wHalf * 0.78 + asym, eyeY + h * 0.42);
  set(LM.RIGHT_TEMPLE, -wHalf * 0.89, glabellaY - h * 0.12);
  set(LM.LEFT_TEMPLE, wHalf * 0.89, glabellaY - h * 0.12);
  set(LM.RIGHT_RAMUS_UPPER, -wHalf * 0.92, eyeY + h * 0.7);
  set(LM.LEFT_RAMUS_UPPER, wHalf * 0.92, eyeY + h * 0.7);

  const jawHalf = wHalf * 0.81;
  set(LM.RIGHT_GONION, -jawHalf, subnasaleY + h * 0.45);
  set(LM.LEFT_GONION, jawHalf + asym, subnasaleY + h * 0.45);
  set(LM.RIGHT_JAW_MID, -jawHalf * 0.68, subnasaleY + h * 0.78);
  set(LM.LEFT_JAW_MID, jawHalf * 0.68 + asym, subnasaleY + h * 0.78);

  const chinHalf = jawHalf * 0.38;
  set(LM.RIGHT_CHIN_SIDE, -chinHalf, mentonY - h * 0.12);
  set(LM.LEFT_CHIN_SIDE, chinHalf, mentonY - h * 0.12);

  return lms;
}
