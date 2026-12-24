import type { TermCategory, TerminologyEntry } from '../types/analysis';

export const TERM_CATEGORY_LABELS: Record<TermCategory, string> = {
  anatomy: 'Anatomy',
  proportion: 'Proportion Metric',
  'internet-slang': 'Internet Slang',
  'rating-convention': 'Rating Convention',
};

export const TERMINOLOGY_DATABASE: readonly TerminologyEntry[] = [
  {
    id: 'psl-scale',
    term: 'PSL Scale',
    category: 'rating-convention',
    scientificStatus: 'unvalidated-convention',
    shortDefinition: 'An informal online rating scale used in internet looksmaxxing communities.',
    detailedExplanation:
      'Originating in online imageboards, the PSL scale ranks subjective facial aesthetics numerically (often compressed around average values). It has no clinical, biometric, or scientific validation and reflects niche internet preferences rather than universal human attraction.',
    caveat: 'Treat PSL strictly as internet community jargon, never as an objective measure of attractiveness or self-worth.',
  },
  {
    id: 'facial-harmony',
    term: 'Facial Harmony',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'How coherently individual facial features relate to one another in size, spacing, and alignment.',
    detailedExplanation:
      'Rather than isolating one feature, facial harmony evaluates how the eyes, nose, lips, cheekbones, jaw, and vertical thirds work together as a unified whole. Faces with distinct individual features can still display strong overall harmony.',
    relatedMetrics: ['Overall Feature Harmony', 'Facial Thirds', 'Facial Fifths'],
  },
  {
    id: 'facial-symmetry',
    term: 'Facial Symmetry',
    category: 'proportion',
    scientificStatus: 'anatomical',
    shortDefinition: 'The degree of left-to-right mirroring across the vertical facial midline.',
    detailedExplanation:
      'Measured by comparing paired landmarks (eye corners, eyebrows, nostril wings, mouth corners, cheekbones, jaw corners) reflected across the roll-corrected midline. Virtually every human face exhibits minor natural asymmetry.',
    relatedMetrics: ['Mean Midline Deviation', 'Symmetry Score'],
    caveat: 'Symmetry alone does not guarantee visual harmony, and lighting or mild camera angle can exaggerate perceived offset.',
  },
  {
    id: 'golden-ratio',
    term: 'Golden Ratio (Phi, 1.618)',
    category: 'rating-convention',
    scientificStatus: 'unvalidated-convention',
    shortDefinition: 'A mathematical proportion (~1.618) popularly claimed to describe ideal facial beauty.',
    detailedExplanation:
      'While phi appears in classical art theory and certain popular masks, empirical perception research consistently finds that no single fixed mathematical constant universally defines human attractiveness across cultures, sexes, or age groups.',
    caveat: 'ASCEND does NOT enforce the golden ratio as a universal beauty template.',
  },
  {
    id: 'facial-thirds',
    term: 'Facial Thirds',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Classical division of vertical face height into upper, middle, and lower segments.',
    detailedExplanation:
      'Upper third runs from hairline (trichion) to glabella; middle third from glabella to subnasale; lower third from subnasale to menton (chin bottom). Classical artistic canons place each near one-third (~33%), though balanced variations are common.',
    relatedMetrics: ['Upper Third', 'Middle Third', 'Lower Third'],
    caveat: 'Standard 2D landmarkers cannot directly detect hairlines covered by hair or shifted upward, so upper-third readings are flagged as low-confidence proxies.',
  },
  {
    id: 'facial-fifths',
    term: 'Facial Fifths',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Classical division of horizontal face width into five roughly equal eye-width zones.',
    detailedExplanation:
      'Across bizygomatic width, classical drawing guides divide the face into: outer right cheek, right eye, intercanthal distance (between inner eye corners), left eye, and outer left cheek — each near 20% of total width.',
    relatedMetrics: ['Center Fifth', 'Mean Fifths Deviation'],
  },
  {
    id: 'canthal-tilt',
    term: 'Canthal Tilt',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The angle between the inner (endocanthion) and outer (exocanthion) corners of the eye.',
    detailedExplanation:
      'Measured relative to the upright facial midline: positive tilt means the outer corner sits higher than the inner corner; neutral means roughly level; negative means the outer corner sits lower. All three occur naturally across attractive faces.',
    relatedMetrics: ['Canthal Tilt (Mean)'],
    caveat: 'Head pitch, camera elevation, and smiling can shift apparent tilt by several degrees.',
  },
  {
    id: 'hunter-eyes',
    term: 'Hunter Eyes',
    category: 'internet-slang',
    scientificStatus: 'informal-slang',
    shortDefinition: 'Informal internet slang for deep-set, horizontally narrow eyes with low upper-eyelid visibility and neutral-to-positive tilt.',
    detailedExplanation:
      'Frequently referenced in looksmaxxing forums to describe a specific eye-area look (often paired with lower eyebrows and a wider palpebral fissure ratio). It is NOT a recognized medical, anthropometric, or scientific classification.',
    caveat: 'Informal slang only — eye shapes vary widely, and squinting for photos is not indicative of bone structure.',
  },
  {
    id: 'prey-eyes',
    term: 'Prey Eyes',
    category: 'internet-slang',
    scientificStatus: 'informal-slang',
    shortDefinition: 'Informal internet slang contrasting with "hunter eyes," referring to rounder eyes, visible upper eyelids, or slight downward tilt.',
    detailedExplanation:
      'This term is online slang rather than an objective anatomical label or aesthetic verdict. Many widely admired actors and models have round or neutral/negatively tilted eyes with expressive upper lids.',
    caveat: 'Do not interpret slang labels as objective flaws or scientific categories.',
  },
  {
    id: 'midface-ratio',
    term: 'Midface Ratio',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Ratio of interpupillary distance (IPD) to vertical pupil-to-upper-lip height.',
    detailedExplanation:
      'A common facial-analysis heuristic describing how compact or elongated the central face appears. Ratios near 0.90–1.10 are frequently cited in online guides, though wide-angle webcam lenses close to the face distort this metric substantially.',
    relatedMetrics: ['Midface Ratio (IPD / Height)', 'fWHR'],
  },
  {
    id: 'forward-growth',
    term: 'Forward Growth',
    category: 'internet-slang',
    scientificStatus: 'informal-slang',
    shortDefinition: 'Online shorthand for anterior (forward) positioning of the maxilla and mandible in profile view.',
    detailedExplanation:
      'Originating in craniofacial and orthodontic discussions, the phrase refers to how far forward the midface and lower jaw sit relative to the cranial base. It CANNOT be reliably measured from a frontal 2D webcam feed.',
    caveat: 'Requires calibrated lateral imaging or clinical evaluation; ASCEND explicitly marks this unavailable in frontal scans.',
  },
  {
    id: 'maxilla',
    term: 'Maxilla',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The paired upper jaw bone forming the central midface, lower eye socket rim, and upper dental arch.',
    detailedExplanation:
      'The maxilla supports the cheeks, nasal base, upper teeth, and part of the orbital floor. In adults, maxillary skeletal position is fixed unless altered clinically or skeletally — tongue-posture habits ("mewing") have no rigorous evidence showing adult bone remodeling.',
  },
  {
    id: 'mandible',
    term: 'Mandible',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The lower jawbone containing the lower teeth, chin, mandibular body, and vertical ramus.',
    detailedExplanation:
      'Its contour defines the lower facial outline, chin balance, and jaw width relative to the cheekbones. Soft tissue, facial hair, posture, and lighting strongly affect its visible appearance.',
    relatedMetrics: ['Bigonial / Bizygomatic Ratio', 'Jawline & Chin Score'],
  },
  {
    id: 'gonial-angle',
    term: 'Gonial Angle',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The anatomical angle where the vertical ramus meets the horizontal body of the lower jaw.',
    detailedExplanation:
      'Properly measured on a lateral profile photograph or radiograph, typical adult ranges often fall between roughly 115° and 132°. In frontal 2D webcams, perspective foreshortening hides the true angle.',
    relatedMetrics: ['Gonial Angle (Profile only)'],
    caveat: 'ASCEND disables gonial angle estimates in frontal mode to prevent misleading readings.',
  },
  {
    id: 'ramus',
    term: 'Mandibular Ramus',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The vertical rear section of the mandible ascending toward the ear and temporomandibular joint.',
    detailedExplanation:
      'Ramus height helps establish the vertical position of the jaw corner (gonion) relative to the mouth and lower facial profile. Reliable assessment requires a side profile rather than a frontal frame.',
  },
  {
    id: 'zygomatic-bones',
    term: 'Zygomatic Bones (Cheekbones)',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The paired cheek bones that form facial width and outer orbital structure.',
    detailedExplanation:
      'Bizygomatic width is measured horizontally across the widest lateral expanse of the cheekbones and serves as the reference baseline for many facial-proportion ratios (nose-to-face width, jaw-to-cheek ratio, facial fifths).',
    relatedMetrics: ['Cheekbone : Jaw Ratio', 'Cheekbone : Temple Ratio'],
  },
  {
    id: 'zygomatic-projection',
    term: 'Zygomatic Projection',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'How prominently the cheekbones extend forward and laterally in three dimensions.',
    detailedExplanation:
      'True three-dimensional projection cannot be isolated from lighting and soft tissue in a single frontal webcam view. Three-quarter (45°) lighting reveals surface cheek contours far better than flat frontal video.',
  },
  {
    id: 'orbital-support',
    term: 'Orbital Support',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'Structural framing of the eye socket formed by surrounding maxillary, zygomatic, and frontal bones.',
    detailedExplanation:
      'Commonly discussed in aesthetic circles regarding the under-eye region (infraorbital rim) and brow area. Skin thickness, sleep, hydration, allergies, and overhead shadows easily mimic or obscure underlying contours.',
    caveat: 'Cannot be reliably diagnosed via webcam landmarks.',
  },
  {
    id: 'chin-projection',
    term: 'Chin Projection',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'How far forward the soft-tissue chin (pogonion) sits relative to the lips and facial profile plane.',
    detailedExplanation:
      'Evaluated in true lateral profile view rather than head-on. Dental bite alignment, chin pad soft tissue, neck posture, and beard styling all influence perceived chin projection.',
  },
  {
    id: 'jawline-definition',
    term: 'Jawline Definition',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Visual clarity of the shadow and edge separating the lower jaw from the neck.',
    detailedExplanation:
      'Heavily influenced by overhead lighting direction, posture (avoiding forward head tilt), camera elevation, beard line grooming, hydration, and overall body composition — not purely skeletal shape.',
  },
  {
    id: 'philtrum-ratio',
    term: 'Philtrum Ratio',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Length of the upper lip skin groove (subnasale to upper lip) compared to chin height.',
    detailedExplanation:
      'A classic artistic proportion compares philtrum length against chin height (from lower lip vermilion edge to menton), often near 1:2 to 1:2.6. Facial hair (mustache styling) and relaxed lip posture dramatically alter its reading.',
    relatedMetrics: ['Philtrum : Chin Ratio'],
  },
  {
    id: 'nasolabial-angle',
    term: 'Nasolabial Angle',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'Profile angle formed between the underside of the nose (columella) and the upper lip.',
    detailedExplanation:
      'Typical adult aesthetic literature commonly cites ~90°–110° depending on individual facial context. It can only be estimated when a clean side-profile view is provided.',
    relatedMetrics: ['Nasolabial Angle (Profile only)'],
  },
  {
    id: 'facial-leanness',
    term: 'Facial Leanness',
    category: 'internet-slang',
    scientificStatus: 'informal-slang',
    shortDefinition: 'Term describing lower subcutaneous facial fullness and more visible surface contours.',
    detailedExplanation:
      'Affected by genetics, age, sodium/water balance, sleep, and overall health. Extreme dieting or dehydration is unsafe and counterproductive — focus on sustainable health habits, sleep, and balanced nutrition.',
  },
  {
    id: 'hollow-cheeks',
    term: 'Hollow Cheeks',
    category: 'internet-slang',
    scientificStatus: 'informal-slang',
    shortDefinition: 'Online aesthetic phrase for a subtle concave contour beneath the cheekbone.',
    detailedExplanation:
      'Driven largely by lighting angle, cheek anatomy, and age-related facial volume distribution. Dramatic overhead lighting exaggerates cheek shadows in photography without reflecting a requirement for attractive looks.',
  },
  {
    id: 'ogee-curve',
    term: 'Ogee Curve',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'An S-shaped facial curve seen from a 3/4 view flowing from temple, outward across the cheek, and inward below.',
    detailedExplanation:
      'Referenced frequently in dermatology and aesthetic portraiture to describe smooth transitions between upper, mid, and lower facial volume in oblique lighting.',
  },
  {
    id: 'brow-ridge',
    term: 'Brow Ridge (Supraorbital Ridge)',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The bony contour of the frontal bone directly above the eye sockets.',
    detailedExplanation:
      'Depth varies naturally among adults. Groomed eyebrow shape and balanced overhead lighting can frame the brow region cleanly regardless of ridge prominence.',
  },
  {
    id: 'facial-proportions',
    term: 'Facial Proportions',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Mathematical ratios comparing widths, heights, and spacing across facial regions.',
    detailedExplanation:
      'Using normalized ratios rather than raw pixel distances makes measurements invariant to camera resolution and distance from the lens, though focal-length perspective distortion can still shift center-to-outer ratios.',
  },
  {
    id: 'lower-third',
    term: 'Lower Third',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'Vertical facial segment from the base of the nose (subnasale) to the bottom of the chin (menton).',
    detailedExplanation:
      'Contains the philtrum, mouth, lips, and chin. Its visual balance relates closely to both middle-third height and beard/hairline framing.',
    relatedMetrics: ['Lower Third', 'Chin / Lower Third Height'],
  },
  {
    id: 'eye-spacing',
    term: 'Eye Spacing (Intercanthal / IPD)',
    category: 'proportion',
    scientificStatus: 'anatomical',
    shortDefinition: 'Horizontal distance between the inner corners of the eyes or between pupil centers.',
    detailedExplanation:
      'Evaluated relative to individual eye width (classical heuristic ~1.0 eye width between inner corners) or total bizygomatic width (~42%–49% IPD/width). Frame width of eyeglasses can dramatically complement eye spacing.',
    relatedMetrics: ['Intercanthal / Eye Width', 'IPD / Face Width'],
  },
  {
    id: 'palpebral-fissure',
    term: 'Palpebral Fissure',
    category: 'anatomy',
    scientificStatus: 'anatomical',
    shortDefinition: 'The elliptical opening between the upper and lower eyelids.',
    detailedExplanation:
      'Width-to-height ratio describes how almond-shaped or rounded the visible eye opening appears when relaxed and looking straight ahead. Blinking, fatigue, or expression rapidly alters aperture height.',
    relatedMetrics: ['Palpebral Fissure Ratio (W:H)'],
  },
  {
    id: 'eyelid-exposure',
    term: 'Upper Eyelid Exposure',
    category: 'proportion',
    scientificStatus: 'geometric-heuristic',
    shortDefinition: 'The visible vertical area of upper eyelid skin above the lash line when facing forward.',
    detailedExplanation:
      'Often discussed online alongside brow-to-eye distance. Natural variation is completely normal; camera angle from below increases apparent upper lid visibility, while relaxing slightly downward changes the reading.',
    relatedMetrics: ['Brow-to-Lid / Eye Height'],
  },
];
