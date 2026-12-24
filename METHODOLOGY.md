# ASCEND — Facial Analysis & Scoring Methodology

## 1. Design Philosophy

ASCEND is a **computer-vision geometry tool first**: MediaPipe Face Landmarker extracts 478 normalized `(x, y, z)` landmarks locally, and deterministic TypeScript mathematics converts those coordinates into normalized aspect-ratio-corrected ratios, angles, and symmetry offsets. No random numbers, fake placeholders, or opaque black-box attractiveness classifiers are used.

---

## 2. Coordinate Normalization

MediaPipe emits normalized coordinates `(x, y, z)` in `[0, 1]`. Because webcams and videos commonly use non-square aspect ratios (e.g., `16:9` or `4:3`), raw normalized coordinates would stretch horizontal measurements relative to vertical ones.

Every distance and angle in `src/engine/geometry.ts` operates in **aspect-corrected metric space**:

- `X = landmark.x × (frameWidth / frameHeight)`
- `Y = landmark.y`

Canthal tilt and symmetry comparisons are further projected onto a **roll-normalized facial midline basis** defined from the outer eye midpoint `(33, 263)` to the jaw corner midpoint `(172, 397)`. This compensates for mild camera roll without erasing true bilateral tilt.

---

## 3. Quality Gating (Before Any Score Is Emitted)

A frame is **suppressed** (`ascendScore: null`) if any blocking issue is detected:

- No face detected (`faceCount === 0`)
- Multiple faces detected (`faceCount > 1` — single consenting adult policy)
- Missing or low-visibility core landmarks (`< 468` points or visibility `< 0.45`)
- Framing too far (`faceHeightRatio < 0.24`) or too close (`faceHeightRatio > 0.88`)
- Head yaw rotation (`|yaw| > 13°`), pitch tilt (`|pitch| > 15°`), or roll tilt (`|roll| > 11°`)
- Rec.709 face-region luminance too dim (`< 52`) or overexposed (`> 224`)
- Heuristic obstruction detection (collapsed eye span, low landmark visibility, or edge clipping)

---

## 4. Heuristic Category Weights (Total = 100%)

| Category | Weight | Primary Geometric Measurements |
|---|---:|---|
| Facial Symmetry | 15% | Normalized horizontal + vertical offset across 14 bilateral pairs |
| Facial Thirds | 10% | Upper (forehead proxy), middle, and lower vertical shares |
| Facial Fifths | 10% | Bizygomatic width divided into 5 eye-width zones (`~20%` ref.) |
| Eye Area | 15% | Canthal tilt, palpebral fissure W:H, intercanthal/eye width, IPD/face width, brow-to-lid gap, eye symmetry |
| Midface Proportions | 10% | Midface ratio (`IPD / pupil-to-lip`), fWHR, nose-to-midface proportion, cheek symmetry |
| Jawline & Chin | 15% | Bigonial/bizygomatic width, chin/lower-third height, chin/jaw width, lower-face symmetry |
| Cheekbone Balance | 10% | Cheek:jaw taper, cheek:temple width balance, malar symmetry |
| Nose Proportions | 10% | Alar/intercanthal width, nose/face width, nose/mouth width, nasal symmetry |
| Overall Feature Harmony | 5% | Lip-philtrum harmony (55%) + inter-region score consistency (45%) |

> **Important:** These weights are transparent starting heuristics, **not** scientifically validated coefficients of universal human attractiveness.

Missing or unavailable categories (e.g., when hairline is excluded) are never silently coerced to `0` or `10`; active weights are re-normalized and `effectiveWeightCoverage` is reported honestly.

Scores use a bounded smooth bell curve capped below `9.7` so neither symmetry alone nor heuristic ratios falsely claim objective perfection.

---

## 5. Stability & Video Aggregation

- **Live Webcam (`TemporalScoreSmoother`):** Combines a sliding-window median (default 9 frames) with an exponential moving average (`α = 0.18`) to prevent distracting frame-to-frame jumps while remaining responsive.
- **Video Uploads (`aggregateAnalyses`):** Samples up to 36 evenly spaced frames across the clip, excludes failed-quality frames with explicit reason counts, and aggregates numeric results using the **median** so blinks, micro-expressions, or brief motion blur cannot skew the final report.

---

## 6. Explicit 2D Webcam Limitations

ASCEND intentionally marks the following metrics as **unavailable / requiring profile view or clinical imaging** during frontal 2D analysis:

- **Forward growth & maxillary projection** (3D skeletal depth)
- **Gonial angle** (foreshortened in frontal view; estimated only in lateral profile view)
- **Nasolabial angle** (requires lateral profile view)
- **True hairline / trichion** (MediaPipe landmark `10` tracks forehead skin rather than hair follicles — flagged as low-confidence proxy unless adjusted in Settings)
- **Orbital rim depth & eyelid crease anatomy**
