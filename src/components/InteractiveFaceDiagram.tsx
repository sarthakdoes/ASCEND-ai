import { useState } from 'react';
import type { ConfidenceLevel, GeometricAnalysis, MetricEstimate, ScoreResult } from '../types/analysis';

type RegionId =
  | 'symmetry'
  | 'thirds'
  | 'eyes'
  | 'eyebrows'
  | 'cheekbones'
  | 'nose'
  | 'lips'
  | 'jawline'
  | 'chin';

interface RegionInfo {
  id: RegionId;
  title: string;
  landmarks: string;
  measurementSummary: string;
  score: number | null;
  confidence: ConfidenceLevel;
  contribution: string;
  metrics: MetricEstimate[];
}

interface InteractiveFaceDiagramProps {
  geometry: GeometricAnalysis;
  scores: ScoreResult;
}

const CONF_BADGE: Record<ConfidenceLevel, string> = {
  high: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  medium: 'bg-accent-blue/15 text-accent-cyan border-accent-blue/30',
  low: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  unavailable: 'bg-white/[0.05] text-silver-400 border-white/[0.1]',
};

export function InteractiveFaceDiagram({ geometry, scores }: InteractiveFaceDiagramProps) {
  const [selected, setSelected] = useState<RegionId>('eyes');
  const [showThirds, setShowThirds] = useState(true);
  const [showMidline, setShowMidline] = useState(true);
  const [showFifths, setShowFifths] = useState(false);

  const cat = (id: string) => scores.categories.find((c) => c.id === id);

  const regions: Record<RegionId, RegionInfo> = {
    eyes: {
      id: 'eyes',
      title: 'Eye Area',
      landmarks: '33, 133, 159, 145 (R) • 362, 263, 386, 374 (L) • Iris 468, 473',
      measurementSummary:
        geometry.eyes.canthalTiltDeg !== null
          ? `Tilt ${geometry.eyes.canthalTiltDeg >= 0 ? '+' : ''}${geometry.eyes.canthalTiltDeg.toFixed(1)}° (${geometry.eyes.canthalTiltClass}), W:H ${geometry.eyes.eyeWidthToHeightRatio?.toFixed(2) ?? 'N/A'}`
          : 'Unavailable',
      score: cat('eyes')?.score ?? null,
      confidence: geometry.eyes.confidence,
      contribution:
        'Carries 15% of the initial ASCEND rubric weight. Evaluates tilt, aperture proportions, intercanthal spacing, IPD balance, and bilateral alignment.',
      metrics: geometry.eyes.metrics,
    },
    eyebrows: {
      id: 'eyebrows',
      title: 'Eyebrows & Brow-Eye Frame',
      landmarks: '70, 63, 105, 66, 107, 52 (R) • 336, 296, 334, 293, 300, 282 (L)',
      measurementSummary:
        geometry.eyes.browToEyeRatio !== null
          ? `Brow-to-lid spacing ${geometry.eyes.browToEyeRatio.toFixed(2)}× eye height`
          : 'Unavailable',
      score: geometry.eyes.browEyeHarmonyScore,
      confidence: geometry.eyes.confidence,
      contribution:
        'Contributes inside the Eye Area (15%) and Symmetry (15%) categories. Relaxed brow posture yields the most consistent estimate.',
      metrics: geometry.eyes.metrics.filter((m) => m.id === 'eye-brow-gap'),
    },
    nose: {
      id: 'nose',
      title: 'Nose & Alar Base',
      landmarks: '168 (nasion), 6, 4 (tip), 2 (subnasale), 48 & 278 (alar wings)',
      measurementSummary:
        geometry.nose.alarToIntercanthalRatio !== null
          ? `Alar/ICD ${geometry.nose.alarToIntercanthalRatio.toFixed(2)}× • Width ${(geometry.nose.noseToFaceWidthRatio! * 100).toFixed(1)}% of face`
          : 'Unavailable',
      score: cat('nose')?.score ?? null,
      confidence: geometry.nose.confidence,
      contribution:
        'Carries 10% weight. Evaluates base width relative to intercanthal distance, total facial width, and mouth width. Profile nasolabial angle requires a side view.',
      metrics: geometry.nose.metrics,
    },
    lips: {
      id: 'lips',
      title: 'Lips & Philtrum',
      landmarks: '2 (subnasale), 0, 13, 14, 17, 61, 291, 37, 267 (Cupid’s bow)',
      measurementSummary:
        geometry.lips.upperToLowerLipRatio !== null
          ? `Lip ratio ${geometry.lips.upperToLowerLipRatio.toFixed(2)}:1 • Philtrum:chin ${geometry.lips.philtrumToChinRatio?.toFixed(2) ?? 'N/A'}:1`
          : 'Unavailable',
      score: geometry.lips.score,
      confidence: geometry.lips.confidence,
      contribution:
        'Drives 55% of the Overall Feature Harmony (5%) category and contributes to midline lip symmetry.',
      metrics: geometry.lips.metrics,
    },
    chin: {
      id: 'chin',
      title: 'Chin & Lower Anchor',
      landmarks: '17 (lower lip), 200, 176, 400, 152 (menton)',
      measurementSummary:
        geometry.jawline.chinToLowerThirdRatio !== null
          ? `Chin height ${(geometry.jawline.chinToLowerThirdRatio * 100).toFixed(1)}% of lower third`
          : 'Unavailable',
      score: geometry.jawline.chinScore,
      confidence: geometry.jawline.confidence,
      contribution:
        'Combines with mandibular contour inside Jawline & Chin (15%). Chin projection depth requires a calibrated profile photograph.',
      metrics: geometry.jawline.metrics.filter((m) => m.id === 'chin-to-lower'),
    },
    jawline: {
      id: 'jawline',
      title: 'Jawline & Mandibular Contour',
      landmarks: '132/361 (ramus proxy), 172/397 (gonion proxy), 136/365, 152',
      measurementSummary:
        geometry.jawline.jawToCheekboneRatio !== null
          ? `Bigonial/Bizygomatic ${(geometry.jawline.jawToCheekboneRatio * 100).toFixed(1)}%`
          : 'Unavailable',
      score: geometry.jawline.jawlineScore,
      confidence: geometry.jawline.confidence,
      contribution:
        'Part of Jawline & Chin (15%). Gonial angle is intentionally marked unavailable in frontal 2D scans to avoid perspective error.',
      metrics: geometry.jawline.metrics,
    },
    cheekbones: {
      id: 'cheekbones',
      title: 'Cheekbones & Midface Width',
      landmarks: '234 & 454 (bizygomatic width), 123 & 352 (malar), 54 & 284 (temples)',
      measurementSummary:
        geometry.cheekbones.cheekToJawRatio !== null
          ? `Cheek:Jaw ${geometry.cheekbones.cheekToJawRatio.toFixed(2)}:1 • Cheek:Temple ${geometry.cheekbones.cheekToTempleRatio?.toFixed(2) ?? 'N/A'}:1`
          : 'Unavailable',
      score: cat('cheekbones')?.score ?? null,
      confidence: geometry.cheekbones.confidence,
      contribution:
        'Carries 10% Cheekbone Balance weight and serves as the horizontal denominator across fifths, midface fWHR, and nose ratios.',
      metrics: [...geometry.cheekbones.metrics, ...geometry.midface.metrics],
    },
    thirds: {
      id: 'thirds',
      title: 'Facial Thirds (Vertical)',
      landmarks: '10 (forehead proxy) → 9 (glabella) → 2 (subnasale) → 152 (menton)',
      measurementSummary:
        geometry.thirds.middleRatio !== null && geometry.thirds.lowerRatio !== null
          ? geometry.thirds.upperRatio !== null
            ? `U ${(geometry.thirds.upperRatio * 100).toFixed(0)}% / M ${(geometry.thirds.middleRatio * 100).toFixed(0)}% / L ${(geometry.thirds.lowerRatio * 100).toFixed(0)}%`
            : `M ${(geometry.thirds.middleRatio * 100).toFixed(0)}% / L ${(geometry.thirds.lowerRatio * 100).toFixed(0)}% (hairline excluded)`
          : 'Unavailable',
      score: cat('thirds')?.score ?? null,
      confidence: geometry.thirds.confidence,
      contribution:
        'Carries 10% weight. Because MediaPipe cannot detect hairlines reliably, upper third is clearly marked as estimated/low-confidence.',
      metrics: geometry.thirds.metrics,
    },
    symmetry: {
      id: 'symmetry',
      title: 'Vertical Facial Midline',
      landmarks: 'Eye outer midpoint (33, 263) → Jaw corner midpoint (172, 397)',
      measurementSummary:
        geometry.symmetry.overallDeviationPercent !== null
          ? `Mean offset ${geometry.symmetry.overallDeviationPercent.toFixed(2)}% across 14 pairs`
          : 'Unavailable',
      score: cat('symmetry')?.score ?? null,
      confidence: geometry.symmetry.confidence,
      contribution:
        'Carries 15% weight. Evaluates left-right reflection balance across all major anatomical regions after roll normalization.',
      metrics: geometry.symmetry.metrics,
    },
  };

  const active = regions[selected];
  const isSel = (id: RegionId) => selected === id;
  const strokeFor = (id: RegionId) => (isSel(id) ? '#38bdf8' : 'rgba(148,163,184,0.42)');
  const fillFor = (id: RegionId) => (isSel(id) ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.025)');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-6 glass-card p-4 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Interactive Facial Diagram</h3>
            <p className="text-[11px] text-silver-500">Click any anatomical zone or reference line to inspect.</p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['Midline', showMidline, () => setShowMidline((v) => !v)],
                ['Thirds', showThirds, () => setShowThirds((v) => !v)],
                ['Fifths', showFifths, () => setShowFifths((v) => !v)],
              ] as const
            ).map(([label, on, toggle]) => (
              <button
                key={label}
                type="button"
                onClick={toggle}
                className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                  on
                    ? 'bg-accent-blue/20 border-accent-blue/40 text-accent-cyan'
                    : 'bg-white/[0.02] border-white/[0.07] text-silver-500 hover:text-silver-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center bg-obsidian/60 rounded-lg border border-white/[0.05] p-3 min-h-[340px]">
          <svg viewBox="0 0 320 390" className="w-full max-w-[300px] h-auto select-none">
            <defs>
              <radialGradient id="diag-glow" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="rgba(59,130,246,0.16)" />
                <stop offset="100%" stopColor="rgba(6,7,10,0)" />
              </radialGradient>
            </defs>
            <ellipse cx="160" cy="195" rx="135" ry="175" fill="url(#diag-glow)" />

            {/* Facial Fifths vertical guides */}
            {showFifths &&
              [66, 104, 142, 178, 216, 254].map((x) => (
                <line
                  key={x}
                  x1={x}
                  y1="38"
                  x2={x}
                  y2="352"
                  stroke="rgba(139,92,246,0.38)"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
              ))}

            {/* Facial Thirds clickable horizontal guides */}
            {showThirds && (
              <g onClick={() => setSelected('thirds')} className="cursor-pointer">
                {[
                  { y: 58, t: '1/3 UPPER' },
                  { y: 148, t: '2/3 MID' },
                  { y: 244, t: '3/3 LOW' },
                  { y: 336, t: 'MENTON' },
                ].map((line) => (
                  <g key={line.y}>
                    <line
                      x1="36"
                      y1={line.y}
                      x2="280"
                      y2={line.y}
                      stroke={isSel('thirds') ? '#38bdf8' : 'rgba(59,130,246,0.35)'}
                      strokeWidth={isSel('thirds') ? '1.5' : '1'}
                      strokeDasharray="4 4"
                    />
                    <text
                      x="278"
                      y={line.y - 4}
                      textAnchor="end"
                      fill={isSel('thirds') ? '#7dd3fc' : 'rgba(148,163,184,0.65)'}
                      fontSize="7.5"
                      fontFamily="Consolas, monospace"
                    >
                      {line.t}
                    </text>
                  </g>
                ))}
              </g>
            )}

            {/* Outer Cranial / Face Silhouette */}
            <path
              d="M 160 44 C 228 44, 258 96, 254 166 C 251 218, 236 266, 214 300 C 194 328, 178 337, 160 338 C 142 337, 126 328, 106 300 C 84 266, 69 218, 66 166 C 62 96, 92 44, 160 44 Z"
              fill="rgba(15,18,24,0.88)"
              stroke="rgba(148,163,184,0.34)"
              strokeWidth="1.4"
            />

            {/* Cheekbones (bizygomatic zones) */}
            <g onClick={() => setSelected('cheekbones')} className="cursor-pointer">
              <ellipse cx="92" cy="204" rx="22" ry="18" fill={fillFor('cheekbones')} stroke={strokeFor('cheekbones')} strokeWidth={isSel('cheekbones') ? 1.8 : 1} />
              <ellipse cx="228" cy="204" rx="22" ry="18" fill={fillFor('cheekbones')} stroke={strokeFor('cheekbones')} strokeWidth={isSel('cheekbones') ? 1.8 : 1} />
            </g>

            {/* Jawline */}
            <g onClick={() => setSelected('jawline')} className="cursor-pointer">
              <path
                d="M 76 226 L 90 278 L 128 320 L 144 330 L 176 330 L 192 320 L 230 278 L 244 226"
                fill="none"
                stroke={strokeFor('jawline')}
                strokeWidth={isSel('jawline') ? 4 : 2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="90" cy="278" r="4" fill={isSel('jawline') ? '#38bdf8' : '#8b5cf6'} />
              <circle cx="230" cy="278" r="4" fill={isSel('jawline') ? '#38bdf8' : '#8b5cf6'} />
            </g>

            {/* Chin */}
            <g onClick={() => setSelected('chin')} className="cursor-pointer">
              <ellipse cx="160" cy="316" rx="28" ry="18" fill={fillFor('chin')} stroke={strokeFor('chin')} strokeWidth={isSel('chin') ? 1.8 : 1.1} />
            </g>

            {/* Eyebrows */}
            <g onClick={() => setSelected('eyebrows')} className="cursor-pointer">
              <path
                d="M 92 146 Q 116 131 142 142"
                fill="none"
                stroke={strokeFor('eyebrows')}
                strokeWidth={isSel('eyebrows') ? 5.5 : 4}
                strokeLinecap="round"
              />
              <path
                d="M 228 146 Q 204 131 178 142"
                fill="none"
                stroke={strokeFor('eyebrows')}
                strokeWidth={isSel('eyebrows') ? 5.5 : 4}
                strokeLinecap="round"
              />
            </g>

            {/* Eyes */}
            <g onClick={() => setSelected('eyes')} className="cursor-pointer">
              <path
                d="M 96 167 Q 119 152 142 167 Q 119 178 96 167 Z"
                fill={fillFor('eyes')}
                stroke={strokeFor('eyes')}
                strokeWidth={isSel('eyes') ? 2 : 1.3}
              />
              <circle cx="119" cy="166" r="5" fill={isSel('eyes') ? '#38bdf8' : '#64748b'} />
              <path
                d="M 178 167 Q 201 152 224 167 Q 201 178 178 167 Z"
                fill={fillFor('eyes')}
                stroke={strokeFor('eyes')}
                strokeWidth={isSel('eyes') ? 2 : 1.3}
              />
              <circle cx="201" cy="166" r="5" fill={isSel('eyes') ? '#38bdf8' : '#64748b'} />
            </g>

            {/* Nose */}
            <g onClick={() => setSelected('nose')} className="cursor-pointer">
              <path
                d="M 154 156 L 148 228 Q 140 238 147 242 Q 160 248 173 242 Q 180 238 172 228 L 166 156"
                fill={fillFor('nose')}
                stroke={strokeFor('nose')}
                strokeWidth={isSel('nose') ? 2 : 1.2}
                strokeLinejoin="round"
              />
            </g>

            {/* Lips & Philtrum */}
            <g onClick={() => setSelected('lips')} className="cursor-pointer">
              <path
                d="M 126 274 Q 146 263 160 268 Q 174 263 194 274 Q 178 291 160 291 Q 142 291 126 274 Z"
                fill={fillFor('lips')}
                stroke={strokeFor('lips')}
                strokeWidth={isSel('lips') ? 2 : 1.2}
              />
              <line x1="128" y1="274" x2="192" y2="274" stroke={strokeFor('lips')} strokeWidth="0.9" />
            </g>

            {/* Facial Midline (clickable for symmetry) */}
            {showMidline && (
              <g onClick={() => setSelected('symmetry')} className="cursor-pointer">
                <line x1="160" y1="26" x2="160" y2="358" stroke="transparent" strokeWidth="14" />
                <line
                  x1="160"
                  y1="26"
                  x2="160"
                  y2="358"
                  stroke={isSel('symmetry') ? '#38bdf8' : 'rgba(56,189,248,0.45)'}
                  strokeWidth={isSel('symmetry') ? 2 : 1.2}
                  strokeDasharray="4 4"
                />
              </g>
            )}
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.keys(regions) as RegionId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSelected(id)}
              className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                selected === id
                  ? 'bg-accent-blue/20 border-accent-blue/45 text-white'
                  : 'bg-white/[0.02] border-white/[0.06] text-silver-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {regions[id].title.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Inspection Side Panel */}
      <div className="lg:col-span-6 glass-card p-5 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono tracking-[0.16em] text-accent-cyan uppercase">
                Feature Inspection
              </div>
              <h4 className="text-lg font-semibold text-white mt-0.5">{active.title}</h4>
            </div>
            <div className="text-right">
              <div className="text-2xl font-semibold text-white tabular-nums">
                {active.score !== null ? active.score.toFixed(1) : '—'}
                <span className="text-xs font-mono text-silver-500"> /10</span>
              </div>
              <span
                className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase ${CONF_BADGE[active.confidence]}`}
              >
                {active.confidence} conf.
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-obsidian/60 border border-white/[0.06]">
              <div className="text-[10px] font-mono uppercase text-silver-500">Primary Estimate</div>
              <div className="text-silver-100 font-medium mt-1">{active.measurementSummary}</div>
            </div>

            <div className="p-3 rounded-lg bg-obsidian/60 border border-white/[0.06]">
              <div className="text-[10px] font-mono uppercase text-silver-500">MediaPipe Landmarks Used</div>
              <div className="text-silver-300 font-mono text-[11px] mt-1">{active.landmarks}</div>
            </div>

            <p className="text-silver-400 leading-relaxed">{active.contribution}</p>

            {active.metrics.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-mono uppercase text-silver-500">
                  Underlying Geometric Metrics
                </div>
                {active.metrics.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-lg bg-white/[0.025] border border-white/[0.05] flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-silver-200 font-medium">{m.label}</span>
                      <span className="font-mono text-accent-cyan">{m.displayValue}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-silver-500">
                      <span>Ref: {m.referenceRange}</span>
                      <span className="uppercase font-mono">{m.confidence}</span>
                    </div>
                    {m.caveat && (
                      <div className="text-[10px] text-amber-300/80 mt-0.5 leading-snug">{m.caveat}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="text-[10px] text-silver-500 border-t border-white/[0.06] pt-3">
          Tip: Toggle Midline, Thirds, and Fifths overlays on the left to inspect proportional framing.
        </div>
      </div>
    </div>
  );
}
