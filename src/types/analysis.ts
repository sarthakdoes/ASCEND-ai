export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'unavailable';

export type ViewMode = 'frontal' | 'oblique' | 'profile';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface MetricEstimate {
  id: string;
  label: string;
  value: number | null;
  displayValue: string;
  unit: string;
  referenceRange: string;
  confidence: ConfidenceLevel;
  available: boolean;
  landmarksUsed: string;
  explanation: string;
  caveat?: string;
}

export interface SymmetryArea {
  id: 'eyes' | 'eyebrows' | 'nose' | 'mouth' | 'cheekbones' | 'jawline' | 'chin';
  label: string;
  deviationPercent: number;
  score: number;
  status: 'balanced' | 'slight' | 'noticeable';
}

export interface SymmetryAnalysis {
  score: number | null;
  overallDeviationPercent: number | null;
  midlineTiltDeg: number | null;
  confidence: ConfidenceLevel;
  areas: SymmetryArea[];
  mostNoticeableAreas: string[];
  metrics: MetricEstimate[];
}

export interface FacialThirdsAnalysis {
  score: number | null;
  upperRatio: number | null;
  middleRatio: number | null;
  lowerRatio: number | null;
  upperEstimated: boolean;
  confidence: ConfidenceLevel;
  note: string;
  metrics: MetricEstimate[];
}

export interface FacialFifthsAnalysis {
  score: number | null;
  segments: {
    rightOuter: number;
    rightEye: number;
    intercanthal: number;
    leftEye: number;
    leftOuter: number;
  } | null;
  averageDeviationPercent: number | null;
  confidence: ConfidenceLevel;
  explanation: string;
  metrics: MetricEstimate[];
}

export interface EyeAreaAnalysis {
  score: number | null;
  canthalTiltDeg: number | null;
  canthalTiltRightDeg: number | null;
  canthalTiltLeftDeg: number | null;
  canthalTiltClass: 'positive' | 'neutral' | 'negative' | 'unavailable';
  eyeWidthToHeightRatio: number | null;
  intercanthalToEyeWidthRatio: number | null;
  ipdToFaceWidthRatio: number | null;
  browToEyeRatio: number | null;
  eyelidVisibilityNote: string;
  eyeSymmetryScore: number | null;
  browEyeHarmonyScore: number | null;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface MidfaceAnalysis {
  score: number | null;
  midfaceRatio: number | null;
  facialWidthToHeightRatio: number | null;
  noseToMidfaceRatio: number | null;
  cheekboneWidthRatio: number | null;
  midfaceSymmetryScore: number | null;
  profileRequiredNote: string;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface JawlineChinAnalysis {
  score: number | null;
  jawlineScore: number | null;
  chinScore: number | null;
  jawSymmetryScore: number | null;
  jawToCheekboneRatio: number | null;
  chinToLowerThirdRatio: number | null;
  chinWidthToJawRatio: number | null;
  gonialAngleEstimateDeg: number | null;
  gonialAngleAvailable: boolean;
  profileRequiredNote: string;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface NoseAnalysis {
  score: number | null;
  noseToFaceWidthRatio: number | null;
  alarToIntercanthalRatio: number | null;
  noseLengthToMidfaceRatio: number | null;
  noseToLipWidthRatio: number | null;
  noseSymmetryScore: number | null;
  nasolabialAngleDeg: number | null;
  profileViewNote: string;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface LipsPhiltrumAnalysis {
  score: number | null;
  upperToLowerLipRatio: number | null;
  philtrumToChinRatio: number | null;
  mouthToNoseWidthRatio: number | null;
  mouthToInterpupillaryRatio: number | null;
  lipSymmetryScore: number | null;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface CheekboneBalanceAnalysis {
  score: number | null;
  cheekToJawRatio: number | null;
  cheekToTempleRatio: number | null;
  cheekSymmetryScore: number | null;
  zygomaticNote: string;
  confidence: ConfidenceLevel;
  metrics: MetricEstimate[];
}

export interface GeometricAnalysis {
  aspectRatio: number;
  viewMode: ViewMode;
  symmetry: SymmetryAnalysis;
  thirds: FacialThirdsAnalysis;
  fifths: FacialFifthsAnalysis;
  eyes: EyeAreaAnalysis;
  midface: MidfaceAnalysis;
  jawline: JawlineChinAnalysis;
  nose: NoseAnalysis;
  lips: LipsPhiltrumAnalysis;
  cheekbones: CheekboneBalanceAnalysis;
  harmonyNote: string;
}

export type QualityIssueCode =
  | 'no-face'
  | 'multiple-faces'
  | 'too-far'
  | 'too-close'
  | 'off-center'
  | 'rotated-yaw'
  | 'tilted-pitch'
  | 'tilted-roll'
  | 'low-light'
  | 'overexposed'
  | 'low-contrast'
  | 'obstructed'
  | 'missing-landmarks';

export interface QualityAssessment {
  suitableForScoring: boolean;
  overallQualityScore: number; // 0..100
  faceCount: number;
  pose: {
    yawDeg: number;
    pitchDeg: number;
    rollDeg: number;
    orientation: 'frontal' | 'slight-turn' | 'rotated' | 'tilted' | 'profile';
  };
  framing: {
    faceHeightRatio: number;
    faceWidthRatio: number;
    centerOffsetX: number;
    centerOffsetY: number;
    status: 'optimal' | 'too-close' | 'too-far' | 'off-center';
  };
  lighting: {
    averageLuminance: number; // 0..255
    contrastStdDev: number;
    leftRightBalance: number; // 0..1
    status: 'good' | 'dim' | 'harsh' | 'uneven' | 'unknown';
  };
  obstructionDetected: boolean;
  issues: QualityIssueCode[];
  primaryPrompt: string;
  prompts: string[];
}

export type ScoreCategoryId =
  | 'symmetry'
  | 'thirds'
  | 'fifths'
  | 'eyes'
  | 'midface'
  | 'jawline'
  | 'cheekbones'
  | 'nose'
  | 'harmony';

export interface CategoryScore {
  id: ScoreCategoryId;
  label: string;
  weight: number; // fraction summing to 1.0
  weightPercent: number;
  score: number | null; // 0..10
  percentage: number | null; // 0..100
  weightedContribution: number;
  confidence: ConfidenceLevel;
  summary: string;
  formulaNote: string;
}

export interface CommunityTier {
  code: 'SUB4' | 'LTN' | 'MTN' | 'HTN' | 'CL' | 'CHAD' | 'CHAD+';
  label: string;
  shortLabel: string;
  pslApprox: string;
  minScore: number;
  maxScore: number;
  description: string;
}

export interface ScoreResult {
  ascendScore: number | null; // 0..10
  ascendPercent: number | null; // 0..100
  harmonyScore: number | null; // 0..10
  symmetryScore: number | null; // 0..10
  confidenceScore: number; // 0..100
  confidenceLevel: ConfidenceLevel;
  effectiveWeightCoverage: number; // 0..100%
  communityTier?: CommunityTier | null;
  categories: CategoryScore[];
  suppressed: boolean;
  suppressionReason?: string;
  disclaimer: string;
}

export interface RecommendationItem {
  id: string;
  category: 'grooming' | 'skincare' | 'styling' | 'photography' | 'professional';
  title: string;
  description: string;
  rationale: string;
  priority: 'recommended' | 'optional' | 'info';
}

export interface AnalysisReport {
  id: string;
  createdAt: string;
  source: 'live-webcam' | 'video-upload' | 'photo-upload';
  sourceLabel: string;
  framesAnalyzed: number;
  framesRejected: number;
  rejectionSummary: Record<string, number>;
  delegateUsed: 'GPU' | 'CPU' | 'unknown';
  quality: QualityAssessment;
  geometry: GeometricAnalysis;
  scores: ScoreResult;
  strengths: { title: string; detail: string; categoryId: ScoreCategoryId }[];
  refinementAreas: { title: string; detail: string; categoryId: ScoreCategoryId }[];
  recommendations: RecommendationItem[];
  limitations: string[];
  snapshotDataUrl?: string; // ONLY populated if user explicitly opted in
}

export interface FrameAnalysisResult {
  timestampMs: number;
  quality: QualityAssessment;
  geometry: GeometricAnalysis | null;
  scores: ScoreResult | null;
}

export type AppRoute =
  | 'dashboard'
  | 'scanner'
  | 'video'
  | 'report'
  | 'terminology'
  | 'history'
  | 'settings';

export type TermCategory =
  | 'anatomy'
  | 'proportion'
  | 'internet-slang'
  | 'rating-convention';

export interface TerminologyEntry {
  id: string;
  term: string;
  category: TermCategory;
  scientificStatus: 'anatomical' | 'geometric-heuristic' | 'informal-slang' | 'unvalidated-convention';
  shortDefinition: string;
  detailedExplanation: string;
  relatedMetrics?: string[];
  caveat?: string;
}

export interface OverlaySettings {
  showMesh: boolean;
  showContours: boolean;
  showMidline: boolean;
  showThirds: boolean;
  showFifths: boolean;
  mirrorCamera: boolean;
}

export interface AppSettings {
  ageConfirmed18Plus: boolean;
  privacyAcknowledged: boolean;
  saveHistoryOptIn: boolean;
  saveSnapshotOptIn: boolean;
  hairlineVisibleOverride: 'auto' | 'visible' | 'covered';
  preferredDelegate: 'GPU' | 'CPU';
  preferredCameraId: string;
  overlays: OverlaySettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  ageConfirmed18Plus: false,
  privacyAcknowledged: false,
  saveHistoryOptIn: false,
  saveSnapshotOptIn: false,
  hairlineVisibleOverride: 'auto',
  preferredDelegate: 'GPU',
  preferredCameraId: '',
  overlays: {
    showMesh: true,
    showContours: true,
    showMidline: true,
    showThirds: false,
    showFifths: false,
    mirrorCamera: true,
  },
};

export interface SavedSessionMeta {
  id: string;
  createdAt: string;
  source: AnalysisReport['source'];
  sourceLabel: string;
  ascendScore: number | null;
  symmetryScore: number | null;
  confidenceScore: number;
  framesAnalyzed: number;
  report: AnalysisReport;
}
