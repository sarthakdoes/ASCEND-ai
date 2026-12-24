import type { GeometricAnalysis, RecommendationItem, ScoreResult } from '../types/analysis';

/**
 * Generates grounded, non-invasive, safe recommendations strictly tied to measured
 * presentation/grooming opportunities. Never recommends dangerous dieting, steroids,
 * unregulated supplements, jaw-training devices, or claiming mewing remodels adult bone.
 */
export function buildRecommendations(
  geometry: GeometricAnalysis,
  scores: ScoreResult
): RecommendationItem[] {
  const items: RecommendationItem[] = [];

  // 1. Grooming
  const browScore = geometry.eyes.browEyeHarmonyScore;
  items.push({
    id: 'groom-brows',
    category: 'grooming',
    title: browScore !== null && browScore < 7.3 ? 'Structured Eyebrow Framing' : 'Maintain Clean Brow Symmetry',
    description:
      'Tidy stray hairs along the underside and center bridge while keeping the natural arch and density intact. Over-plucking narrows horizontal balance.',
    rationale:
      browScore !== null
        ? `Brow-to-eye proportion rated ${browScore.toFixed(1)}/10; subtle grooming enhances eye-area symmetry.`
        : 'Evenly framed brows naturally anchor the upper-to-middle third transition.',
    priority: browScore !== null && browScore < 7.3 ? 'recommended' : 'optional',
  });

  items.push({
    id: 'groom-facial-hair',
    category: 'grooming',
    title: 'Precision Beard & Neckline Styling',
    description:
      'If you wear facial hair, keep cheek lines clean and place the neckline slightly above the Adam’s apple following the curve between ears. A tailored stubble or short boxed beard can sharpen lower-third definition visually.',
    rationale:
      geometry.jawline.score !== null
        ? `Lower-third jawline & chin balance measured ${geometry.jawline.score.toFixed(1)}/10; grooming contrast shapes perceived edge clarity.`
        : 'Clean grooming lines frame the jaw and chin cleanly without invasive steps.',
    priority: geometry.jawline.score !== null && geometry.jawline.score < 7.4 ? 'recommended' : 'optional',
  });

  items.push({
    id: 'groom-hair-care',
    category: 'grooming',
    title: 'Regular Trims & Texture Control',
    description:
      'Schedule trims every 3–5 weeks to preserve clean silhouettes around the temples and ears, matching your natural hair texture with a lightweight matte product.',
    rationale: 'Tidy lateral volume supports balanced temple-to-cheekbone width proportions.',
    priority: 'optional',
  });

  // 2. Skincare
  items.push({
    id: 'skin-cleanser',
    category: 'skincare',
    title: 'Gentle Daily Cleanser (AM & PM)',
    description:
      'Use a mild, fragrance-free cleanser matched to your skin type (gel for oil-prone, cream for dry/sensitive) to reduce buildup without stripping the barrier.',
    rationale: 'Even skin clarity improves how light reflects across cheekbones and midface contours.',
    priority: 'recommended',
  });

  items.push({
    id: 'skin-moisturizer',
    category: 'skincare',
    title: 'Barrier-Supporting Moisturizer',
    description:
      'Apply a non-comedogenic moisturizer after cleansing while skin is slightly damp (ingredients like ceramides, glycerin, or niacinamide work gently for most adults).',
    rationale: 'Hydrated skin surface minimizes dullness and uneven harsh shadows in photography.',
    priority: 'recommended',
  });

  items.push({
    id: 'skin-sunscreen',
    category: 'skincare',
    title: 'Broad-Spectrum SPF 30+ Daily',
    description:
      'UV exposure drives uneven tone and premature photoaging. Daily broad-spectrum sunscreen is the highest-evidence skincare step for long-term skin health.',
    rationale: 'Protects skin texture and uniformity far more reliably than trend gadgets.',
    priority: 'recommended',
  });

  // 3. Styling
  const thirdUpper = geometry.thirds.upperRatio;
  const thirdLower = geometry.thirds.lowerRatio;
  const hairstyleAdvice =
    thirdUpper !== null && thirdUpper > 0.365
      ? 'A textured fringe, side-swept bang, or slightly forward volume can visually soften a taller upper third.'
      : thirdLower !== null && thirdLower < 0.30
        ? 'Height at the crown with tapered sides balances overall vertical proportions nicely.'
        : 'Mid-volume styles with balanced side taper preserve clean temple-to-cheekbone proportion.';

  items.push({
    id: 'style-haircut',
    category: 'styling',
    title: 'Proportion-Matched Haircut Framing',
    description: hairstyleAdvice,
    rationale:
      'Hairstyle acts as a movable visual frame around the upper third and bizygomatic width.',
    priority: 'recommended',
  });

  const fifthsCenter = geometry.fifths.segments?.intercanthal ?? 20;
  const eyewearAdvice =
    fifthsCenter > 22
      ? 'Darker or slightly thicker bridge accents visually draw focus toward the center and balance wider inner-eye spacing.'
      : fifthsCenter < 18
        ? 'Clear or thinner bridges with slightly wider outer frame corners create comfortable horizontal balance.'
        : 'Match frame width closely to your bizygomatic width so temples align vertically without pinching.';

  items.push({
    id: 'style-eyewear',
    category: 'styling',
    title: 'Eyewear Frame Balance',
    description: eyewearAdvice,
    rationale: `Measured intercanthal fifth is ${fifthsCenter.toFixed(1)}% of facial width (heuristic reference ~20%).`,
    priority: 'optional',
  });

  // 4. Photography & Presentation
  items.push({
    id: 'photo-lens',
    category: 'photography',
    title: 'Use Eye-Level Camera Distance (Avoid Wide-Angle Close-Ups)',
    description:
      'Position your webcam or camera at eye level and sit roughly an arm’s length away (50–85 mm equivalent on phones). Close wide-angle lenses disproportionately enlarge the nose and elongate the midface.',
    rationale:
      'Perspective distortion frequently skews facial fifths, nose-to-face width, and midface ratio estimates.',
    priority: 'recommended',
  });

  items.push({
    id: 'photo-lighting',
    category: 'photography',
    title: 'Diffused Front or 45° Soft Lighting',
    description:
      'Face a window or diffused key light slightly above eye level rather than harsh overhead bulbs or backlighting. Balanced soft light clarifies true contour without heavy under-eye shadows.',
    rationale: 'Consistent illumination directly increases facial landmark tracking stability and measurement confidence.',
    priority: 'recommended',
  });

  items.push({
    id: 'photo-posture',
    category: 'photography',
    title: 'Relaxed Neutral Expression & Upright Posture',
    description:
      'Roll shoulders back, elongate the neck neutrally, and look straight through the lens with relaxed eyes and lips for consistent baseline scans.',
    rationale: 'Neutral posture minimizes artificial roll/pitch offsets and jaw-neck shadow compression.',
    priority: 'info',
  });

  // 5. Professional Advice
  items.push({
    id: 'pro-dermatology',
    category: 'professional',
    title: 'Dermatology & Skin Concerns',
    description:
      'For persistent acne, eczema, rosacea, hyperpigmentation, or scarring, consult a licensed dermatologist rather than experimenting with harsh unregulated actives.',
    rationale: 'Evidence-based clinical care outperforms DIY online protocols safely.',
    priority: 'info',
  });

  const lowConfidenceCount = scores.categories.filter(
    (c) => c.confidence === 'low' || c.confidence === 'unavailable'
  ).length;
  items.push({
    id: 'pro-structural',
    category: 'professional',
    title: 'Dental, Bite, or Structural Questions',
    description:
      'If you have genuine functional concerns involving bite alignment, jaw discomfort, nasal breathing, or facial asymmetry, speak with a licensed orthodontist, dentist, ENT, or board-certified specialist. Avoid jaw-training chew gadgets, unregulated supplements, or extreme diets.',
    rationale:
      lowConfidenceCount > 0
        ? '2D webcam geometry cannot assess skeletal structure, bite occlusion, or airway function.'
        : 'Medical and structural questions belong with qualified licensed professionals, not online apps.',
    priority: 'info',
  });

  return items;
}
