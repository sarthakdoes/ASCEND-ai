import type { AnalysisReport, RecommendationItem } from '../types/analysis';
import { COMMUNITY_TIER_SCALE, getCommunityTier } from './scoring';

const REC_LABELS: Record<RecommendationItem['category'], string> = {
  grooming: '1. Grooming',
  skincare: '2. Skincare',
  styling: '3. Styling',
  photography: '4. Photography & Presentation',
  professional: '5. Professional Advice',
};

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageDataUrl(url: string | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url;
  }
  return null;
}

/**
 * Generates a self-contained dark metallic A4 HTML document with zero JavaScript
 * so Electron's sandboxed printToPDF (javascript: false) produces a crisp multi-page PDF.
 */
export function buildPrintableReportHtml(report: AnalysisReport): string {
  const score = report.scores.ascendScore;
  const scoreStr = score !== null ? score.toFixed(1) : '—';
  const tier = report.scores.communityTier ?? getCommunityTier(score);
  const safeSnapshot = sanitizeImageDataUrl(report.snapshotDataUrl);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const progress = score !== null ? Math.max(0, Math.min(1, score / 10)) : 0;
  const dashOffset = circumference * (1 - progress);

  const tierCards = COMMUNITY_TIER_SCALE.map((t) => {
    const active = tier?.code === t.code;
    return `
      <div class="tier-cell ${active ? 'tier-active' : ''}">
        <div class="tier-name">${escapeHtml(t.shortLabel)}</div>
        <div class="tier-range">${t.minScore.toFixed(1)}–${t.maxScore === 10 ? '10' : t.maxScore.toFixed(1)}</div>
        <div class="tier-psl">${escapeHtml(t.pslApprox.replace(' PSL', ''))}</div>
      </div>
    `;
  }).join('');

  const categoryRows = report.scores.categories
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.label)}</strong></td>
        <td class="mono">${c.weightPercent}%</td>
        <td class="mono">${c.score !== null ? `${c.score.toFixed(1)} / 10` : 'N/A'}</td>
        <td class="mono accent">+${c.weightedContribution.toFixed(2)}</td>
        <td class="mono upper">${escapeHtml(c.confidence)}</td>
        <td class="muted">${escapeHtml(c.summary)}</td>
      </tr>
    `
    )
    .join('');

  const strengthsHtml = report.strengths.length
    ? report.strengths
        .map(
          (s) => `
        <div class="mini-card green-border">
          <div class="mini-title green">${escapeHtml(s.title)}</div>
          <div class="mini-body">${escapeHtml(s.detail)}</div>
        </div>
      `
        )
        .join('')
    : '<div class="muted">No standout categories crossed the high-balance threshold.</div>';

  const refineHtml = report.refinementAreas
    .map(
      (a) => `
      <div class="mini-card violet-border">
        <div class="mini-title">${escapeHtml(a.title)}</div>
        <div class="mini-body">${escapeHtml(a.detail)}</div>
      </div>
    `
    )
    .join('');

  const recGroups = (
    ['grooming', 'skincare', 'styling', 'photography', 'professional'] as RecommendationItem['category'][]
  )
    .map((cat) => {
      const items = report.recommendations
        .filter((r) => r.category === cat)
        .map(
          (r) => `
          <div class="rec-card">
            <div class="rec-head">
              <strong>${escapeHtml(r.title)}</strong>
              <span class="badge">${escapeHtml(r.priority)}</span>
            </div>
            <p>${escapeHtml(r.description)}</p>
          </div>
        `
        )
        .join('');
      return `
        <div class="rec-group">
          <h4>${escapeHtml(REC_LABELS[cat])}</h4>
          <div class="rec-grid">${items}</div>
        </div>
      `;
    })
    .join('');

  const thirds = report.geometry.thirds;
  const fifths = report.geometry.fifths.segments;
  const thirdsBar =
    thirds.upperRatio !== null && thirds.middleRatio !== null && thirds.lowerRatio !== null
      ? `<div class="seg-bar">
          <div style="width:${(thirds.upperRatio * 100).toFixed(1)}%;background:#475569">U* ${(thirds.upperRatio * 100).toFixed(0)}%</div>
          <div style="width:${(thirds.middleRatio * 100).toFixed(1)}%;background:#2563eb">M ${(thirds.middleRatio * 100).toFixed(0)}%</div>
          <div style="width:${(thirds.lowerRatio * 100).toFixed(1)}%;background:#7c3aed">L ${(thirds.lowerRatio * 100).toFixed(0)}%</div>
        </div>`
      : `<div class="seg-bar">
          <div style="width:${((thirds.middleRatio ?? 0.5) * 100).toFixed(1)}%;background:#2563eb">Middle ${((thirds.middleRatio ?? 0.5) * 100).toFixed(0)}%</div>
          <div style="width:${((thirds.lowerRatio ?? 0.5) * 100).toFixed(1)}%;background:#7c3aed">Lower ${((thirds.lowerRatio ?? 0.5) * 100).toFixed(0)}%</div>
        </div>`;

  const fifthsBar = fifths
    ? `<div class="fifths-grid">
        <div><span>R Outer</span><strong>${fifths.rightOuter.toFixed(1)}%</strong></div>
        <div><span>R Eye</span><strong>${fifths.rightEye.toFixed(1)}%</strong></div>
        <div><span>Center</span><strong>${fifths.intercanthal.toFixed(1)}%</strong></div>
        <div><span>L Eye</span><strong>${fifths.leftEye.toFixed(1)}%</strong></div>
        <div><span>L Outer</span><strong>${fifths.leftOuter.toFixed(1)}%</strong></div>
      </div>`
    : '<div class="muted">Unavailable</div>';

  const limitationsHtml = report.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>ASCEND Analysis Report — ${escapeHtml(report.sourceLabel)}</title>
<style>
  @page { size: A4; margin: 11mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    background: #06070a;
    color: #f3f5f8;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 11px;
    line-height: 1.45;
  }
  .page { max-width: 100%; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(255,255,255,0.1);
    margin-bottom: 14px;
  }
  .brand { display: flex; align-items: center; gap: 10px; }
  .logo {
    width: 28px; height: 28px; border-radius: 7px;
    background: linear-gradient(135deg, #38bdf8, #3b82f6, #8b5cf6);
    display: flex; align-items: center; justify-content: center;
  }
  .brand-name { font-size: 15px; font-weight: 700; letter-spacing: 0.22em; }
  .brand-sub { font-size: 9px; color: #8b95a8; letter-spacing: 0.14em; text-transform: uppercase; }
  .meta { text-align: right; color: #8b95a8; font-family: Consolas, monospace; font-size: 9.5px; }
  .meta strong { color: #f3f5f8; font-family: "Segoe UI", sans-serif; font-size: 12px; display: block; margin-bottom: 2px; }
  .panel {
    background: #0f1218;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 14px;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  .hero { display: flex; gap: 16px; align-items: center; }
  .snapshot-box {
    width: 104px; height: 128px; border-radius: 10px; overflow: hidden;
    border: 1px solid rgba(255,255,255,0.14); background: #06070a; flex-shrink: 0;
  }
  .snapshot-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ring-wrap { width: 132px; height: 132px; position: relative; flex-shrink: 0; }
  .ring-center {
    position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; text-align: center;
  }
  .ring-label { font-size: 8px; letter-spacing: 0.15em; color: #646e82; font-family: Consolas, monospace; }
  .ring-score { font-size: 30px; font-weight: 700; line-height: 1.05; }
  .ring-sub { font-size: 9px; color: #38bdf8; font-family: Consolas, monospace; }
  .kpis { flex: 1; display: flex; flex-direction: column; gap: 10px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .kpi {
    background: #141820; border: 1px solid rgba(255,255,255,0.07);
    border-radius: 8px; padding: 9px 10px;
  }
  .kpi span { font-size: 8.5px; color: #646e82; font-family: Consolas, monospace; text-transform: uppercase; }
  .kpi strong { display: block; font-size: 16px; margin-top: 2px; }
  .disclaimer {
    font-size: 9.5px; color: #94a3b8; border-left: 2px solid #3b82f6; padding-left: 9px; margin: 0;
  }
  .tier-section { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.07); }
  .tier-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .tier-pill {
    display: inline-block; padding: 2px 10px; border-radius: 999px;
    background: rgba(59,130,246,0.18); border: 1px solid rgba(56,189,248,0.45);
    font-weight: 600; font-size: 10.5px; margin-left: 8px;
  }
  .tier-row { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
  .tier-cell {
    background: #090b10; border: 1px solid rgba(255,255,255,0.06);
    border-radius: 7px; padding: 6px 4px; text-align: center; opacity: 0.65;
  }
  .tier-active {
    opacity: 1; background: linear-gradient(180deg, rgba(59,130,246,0.28), rgba(139,92,246,0.22));
    border-color: rgba(56,189,248,0.75);
  }
  .tier-name { font-weight: 600; font-size: 9.5px; }
  .tier-range { font-family: Consolas, monospace; font-size: 8px; color: #94a3b8; }
  .tier-psl { font-family: Consolas, monospace; font-size: 8px; color: #38bdf8; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  h3 { margin: 0 0 8px 0; font-size: 12px; color: #fff; }
  h4 { margin: 10px 0 6px 0; font-size: 10.5px; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.08em; }
  .mini-card {
    background: #141820; border: 1px solid rgba(255,255,255,0.06);
    border-radius: 7px; padding: 8px 10px; margin-bottom: 6px;
  }
  .green-border { border-color: rgba(16,185,129,0.28); }
  .violet-border { border-color: rgba(139,92,246,0.28); }
  .mini-title { font-weight: 600; font-size: 10.5px; margin-bottom: 2px; }
  .green { color: #6ee7b7; }
  .mini-body { color: #94a3b8; font-size: 9.5px; }
  .seg-bar { display: flex; height: 26px; border-radius: 6px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); }
  .seg-bar div { display: flex; align-items: center; justify-content: center; font-family: Consolas, monospace; font-size: 9.5px; color: #fff; }
  .fifths-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
  .fifths-grid div { background: #141820; border: 1px solid rgba(255,255,255,0.06); border-radius: 6px; padding: 6px; text-align: center; }
  .fifths-grid span { display: block; font-size: 8.5px; color: #8b95a8; }
  .fifths-grid strong { font-family: Consolas, monospace; font-size: 11px; color: #38bdf8; }
  table { width: 100%; border-collapse: collapse; font-size: 9.8px; }
  th { text-align: left; font-family: Consolas, monospace; font-size: 8.5px; color: #646e82; text-transform: uppercase; padding: 6px 6px 6px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }
  td { padding: 6px 6px 6px 0; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: top; }
  .mono { font-family: Consolas, monospace; }
  .upper { text-transform: uppercase; font-size: 8.5px; color: #94a3b8; }
  .accent { color: #38bdf8; }
  .muted { color: #8b95a8; font-size: 9.5px; }
  .rec-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .rec-card { background: #141820; border: 1px solid rgba(255,255,255,0.06); border-radius: 7px; padding: 8px 10px; break-inside: avoid; }
  .rec-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; margin-bottom: 3px; font-size: 10px; }
  .rec-card p { margin: 0; font-size: 9.3px; color: #cbd5e1; }
  .badge { font-family: Consolas, monospace; font-size: 7.5px; text-transform: uppercase; padding: 1px 5px; border-radius: 4px; background: rgba(59,130,246,0.18); color: #7dd3fc; }
  ul.limits { margin: 4px 0 0 16px; padding: 0; color: #94a3b8; font-size: 9.3px; }
  .footer { text-align: center; font-size: 8.5px; color: #646e82; margin-top: 10px; font-family: Consolas, monospace; }
  .page-break { break-before: page; }
</style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div class="brand">
        <div class="logo">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <path d="M5 18L12 4L19 18" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M8.5 14L12 11.4L15.5 14" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div>
          <div class="brand-name">ASCEND</div>
          <div class="brand-sub">Biometric Harmony Studio • Local Analysis Report</div>
        </div>
      </div>
      <div class="meta">
        <strong>${escapeHtml(report.sourceLabel)}</strong>
        ${escapeHtml(new Date(report.createdAt).toLocaleString())} • ${report.framesAnalyzed} valid frame(s) • ${escapeHtml(report.delegateUsed)}
      </div>
    </div>

    <div class="panel">
      <div class="hero">
        ${
          safeSnapshot
            ? `<div class="snapshot-box"><img src="${safeSnapshot}" alt="Session snapshot" /></div>`
            : ''
        }
        <div class="ring-wrap">
          <svg width="132" height="132" viewBox="0 0 132 132" style="transform: rotate(-90deg)">
            <defs>
              <linearGradient id="rg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#38bdf8"/>
                <stop offset="55%" stop-color="#3b82f6"/>
                <stop offset="100%" stop-color="#8b5cf6"/>
              </linearGradient>
            </defs>
            <circle cx="66" cy="66" r="${radius}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="9"/>
            <circle cx="66" cy="66" r="${radius}" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}"/>
          </svg>
          <div class="ring-center">
            <div class="ring-label">ASCEND</div>
            <div class="ring-score">${scoreStr}<span style="font-size:11px;color:#646e82">/10</span></div>
            <div class="ring-sub">${report.scores.ascendPercent ?? 0}% HARMONY</div>
          </div>
        </div>
        <div class="kpis">
          <div class="kpi-grid">
            <div class="kpi"><span>Harmony</span><strong>${report.scores.harmonyScore?.toFixed(1) ?? '—'}/10</strong></div>
            <div class="kpi"><span>Symmetry</span><strong>${report.scores.symmetryScore?.toFixed(1) ?? '—'}/10</strong></div>
            <div class="kpi"><span>Confidence</span><strong class="accent">${report.scores.confidenceScore}%</strong></div>
            <div class="kpi"><span>Coverage</span><strong>${report.scores.effectiveWeightCoverage}%</strong></div>
          </div>
          <p class="disclaimer">${escapeHtml(report.scores.disclaimer)}</p>
        </div>
      </div>

      ${
        tier
          ? `<div class="tier-section">
              <div class="tier-head">
                <div>
                  <span class="mono upper">Community Tier (PSL Slang Equivalent)</span>
                  <span class="tier-pill">${escapeHtml(tier.label)} <span class="accent mono">${escapeHtml(tier.pslApprox)}</span></span>
                </div>
                <span class="muted">Informal internet jargon — not a validated scientific standard</span>
              </div>
              <div class="tier-row">${tierCards}</div>
            </div>`
          : ''
      }
    </div>

    <div class="two-col">
      <div class="panel">
        <h3>Your Strongest Features</h3>
        ${strengthsHtml}
      </div>
      <div class="panel">
        <h3>Areas to Refine (Presentation &amp; Styling)</h3>
        ${refineHtml}
      </div>
    </div>

    <div class="two-col">
      <div class="panel">
        <h3>Facial Thirds</h3>
        ${thirdsBar}
        <p class="muted" style="margin:6px 0 0 0">${escapeHtml(report.geometry.thirds.note)}</p>
      </div>
      <div class="panel">
        <h3>Facial Fifths</h3>
        ${fifthsBar}
        <p class="muted" style="margin:6px 0 0 0">Mean deviation from 20%: ${report.geometry.fifths.averageDeviationPercent?.toFixed(2) ?? 'N/A'}%</p>
      </div>
    </div>

    <div class="panel">
      <h3>Exact Weight Breakdown (Sum = 100%)</h3>
      <table>
        <thead>
          <tr><th>Category</th><th>Weight</th><th>Score</th><th>Weighted</th><th>Conf.</th><th>Summary</th></tr>
        </thead>
        <tbody>${categoryRows}</tbody>
      </table>
    </div>

    <div class="panel page-break">
      <h3>Personalized Non-Invasive Recommendations</h3>
      ${recGroups}
    </div>

    <div class="panel">
      <h3>Honest Limitations &amp; Responsible Use</h3>
      <ul class="limits">${limitationsHtml}</ul>
    </div>

    <div class="footer">Generated locally by ASCEND Desktop • Zero cloud uploads • ${escapeHtml(report.id)}</div>
  </div>
</body>
</html>`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  return lines;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Renders a high-resolution shareable summary card of the Analysis Report
 * directly to PNG or JPEG using HTML5 Canvas (100% offline, crisp vector rendering).
 */
export async function renderReportImageDataUrl(
  report: AnalysisReport,
  format: 'png' | 'jpeg'
): Promise<string> {
  const W = 1200;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Background
  ctx.fillStyle = '#06070a';
  ctx.fillRect(0, 0, W, H);
  const glow1 = ctx.createRadialGradient(W * 0.88, H * 0.08, 20, W * 0.88, H * 0.08, 560);
  glow1.addColorStop(0, 'rgba(59,130,246,0.16)');
  glow1.addColorStop(1, 'rgba(6,7,10,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);
  const glow2 = ctx.createRadialGradient(W * 0.12, H * 0.85, 20, W * 0.12, H * 0.85, 520);
  glow2.addColorStop(0, 'rgba(139,92,246,0.12)');
  glow2.addColorStop(1, 'rgba(6,7,10,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  const fontSans = '"Segoe UI", system-ui, sans-serif';
  const fontMono = 'Consolas, "Cascadia Code", monospace';

  // Header
  const logoGrad = ctx.createLinearGradient(56, 44, 100, 88);
  logoGrad.addColorStop(0, '#38bdf8');
  logoGrad.addColorStop(0.55, '#3b82f6');
  logoGrad.addColorStop(1, '#8b5cf6');
  drawRoundedRect(ctx, 56, 44, 44, 44, 11);
  ctx.fillStyle = logoGrad;
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(67, 77);
  ctx.lineTo(78, 55);
  ctx.lineTo(89, 77);
  ctx.stroke();

  ctx.fillStyle = '#f3f5f8';
  ctx.font = `700 24px ${fontSans}`;
  ctx.fillText('ASCEND', 114, 67);
  ctx.fillStyle = '#646e82';
  ctx.font = `500 12px ${fontMono}`;
  ctx.fillText('FACIAL HARMONY REPORT • LOCAL PROCESSING', 114, 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#dce1ea';
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText(report.sourceLabel, W - 56, 65);
  ctx.fillStyle = '#646e82';
  ctx.font = `500 12px ${fontMono}`;
  ctx.fillText(
    `${new Date(report.createdAt).toLocaleDateString()} • ${report.framesAnalyzed} valid frame(s) • ${report.delegateUsed}`,
    W - 56,
    86
  );
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 112);
  ctx.lineTo(W - 56, 112);
  ctx.stroke();

  // Hero Card
  drawRoundedRect(ctx, 56, 138, W - 112, 390, 20);
  ctx.fillStyle = 'rgba(15,18,24,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.stroke();

  // Snapshot portrait (optional)
  let xCursor = 90;
  const safeSnap = sanitizeImageDataUrl(report.snapshotDataUrl);
  if (safeSnap) {
    try {
      const img = await loadImage(safeSnap);
      const sx = xCursor;
      const sy = 170;
      const sw = 186;
      const sh = 224;
      ctx.save();
      drawRoundedRect(ctx, sx, sy, sw, sh, 14);
      ctx.clip();
      const imgRatio = img.width / Math.max(1, img.height);
      const boxRatio = sw / sh;
      let dw = sw;
      let dh = sh;
      let dx = sx;
      let dy = sy;
      if (imgRatio > boxRatio) {
        dw = sh * imgRatio;
        dx = sx - (dw - sw) / 2;
      } else {
        dh = sw / imgRatio;
        dy = sy - (dh - sh) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      drawRoundedRect(ctx, sx, sy, sw, sh, 14);
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      xCursor += sw + 34;
    } catch {
      // Skip snapshot gracefully if decode fails
    }
  }

  // Score Ring
  const score = report.scores.ascendScore;
  const rcx = xCursor + 102;
  const rcy = 282;
  const rr = 88;
  ctx.beginPath();
  ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 14;
  ctx.stroke();

  if (score !== null) {
    const ringGrad = ctx.createLinearGradient(rcx - rr, rcy - rr, rcx + rr, rcy + rr);
    ringGrad.addColorStop(0, '#38bdf8');
    ringGrad.addColorStop(0.55, '#3b82f6');
    ringGrad.addColorStop(1, '#8b5cf6');
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (Math.min(10, Math.max(0, score)) / 10));
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#646e82';
  ctx.font = `600 12px ${fontMono}`;
  ctx.fillText('ASCEND SCORE', rcx, rcy - 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 54px ${fontSans}`;
  ctx.fillText(score !== null ? score.toFixed(1) : '--', rcx - 10, rcy + 18);
  ctx.fillStyle = '#646e82';
  ctx.font = `500 18px ${fontMono}`;
  ctx.fillText('/10', rcx + 48, rcy + 16);
  ctx.fillStyle = '#38bdf8';
  ctx.font = `600 13px ${fontMono}`;
  ctx.fillText(`${report.scores.ascendPercent ?? 0}% HARMONY`, rcx, rcy + 44);
  ctx.textAlign = 'left';

  // KPI Tiles to right of ring
  const kx = rcx + 124;
  const kw = W - 86 - kx;
  const kTileW = (kw - 16) / 2;
  const kpis = [
    ['HARMONY', `${report.scores.harmonyScore?.toFixed(1) ?? '—'} /10`, '#f3f5f8'],
    ['SYMMETRY', `${report.scores.symmetryScore?.toFixed(1) ?? '—'} /10`, '#f3f5f8'],
    ['CONFIDENCE', `${report.scores.confidenceScore}% ${report.scores.confidenceLevel.toUpperCase()}`, '#38bdf8'],
    ['COVERAGE', `${report.scores.effectiveWeightCoverage}% active`, '#dce1ea'],
  ];
  kpis.forEach(([label, val, color], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = kx + col * (kTileW + 16);
    const ty = 178 + row * 106;
    drawRoundedRect(ctx, tx, ty, kTileW, 88, 12);
    ctx.fillStyle = '#141820';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#646e82';
    ctx.font = `600 12px ${fontMono}`;
    ctx.fillText(label, tx + 18, ty + 30);
    ctx.fillStyle = color;
    ctx.font = `700 26px ${fontSans}`;
    ctx.fillText(val, tx + 18, ty + 66);
  });

  // Community Tier Ladder
  const tier = report.scores.communityTier ?? getCommunityTier(score);
  if (tier) {
    ctx.fillStyle = '#646e82';
    ctx.font = `600 11px ${fontMono}`;
    ctx.fillText('COMMUNITY TIER (PSL SLANG EQUIVALENT) — INFORMAL, UNVALIDATED', 90, 434);
    const cellGap = 10;
    const cellW = (W - 180 - cellGap * 6) / 7;
    COMMUNITY_TIER_SCALE.forEach((t, i) => {
      const cx = 90 + i * (cellW + cellGap);
      const cy = 448;
      const active = t.code === tier.code;
      drawRoundedRect(ctx, cx, cy, cellW, 56, 10);
      if (active) {
        const tg = ctx.createLinearGradient(cx, cy, cx, cy + 56);
        tg.addColorStop(0, 'rgba(59,130,246,0.34)');
        tg.addColorStop(1, 'rgba(139,92,246,0.24)');
        ctx.fillStyle = tg;
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
      } else {
        ctx.fillStyle = 'rgba(9,11,16,0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
      }
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#ffffff' : '#8b95a8';
      ctx.font = `600 14px ${fontSans}`;
      ctx.fillText(t.shortLabel, cx + cellW / 2, cy + 25);
      ctx.fillStyle = active ? '#38bdf8' : '#525b6e';
      ctx.font = `500 11px ${fontMono}`;
      ctx.fillText(t.pslApprox.replace(' PSL', ''), cx + cellW / 2, cy + 44);
    });
    ctx.textAlign = 'left';
  }

  // Category Breakdown Card
  drawRoundedRect(ctx, 56, 558, W - 112, 466, 20);
  ctx.fillStyle = 'rgba(15,18,24,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText('Weighted Feature Breakdown (Total = 100%)', 90, 602);

  report.scores.categories.forEach((cat, i) => {
    const ry = 634 + i * 41;
    ctx.fillStyle = '#dce1ea';
    ctx.font = `500 15px ${fontSans}`;
    ctx.fillText(cat.label, 90, ry + 15);
    ctx.fillStyle = '#646e82';
    ctx.font = `500 13px ${fontMono}`;
    ctx.fillText(`${cat.weightPercent}%`, 316, ry + 15);

    const barX = 376;
    const barW = 600;
    drawRoundedRect(ctx, barX, ry + 4, barW, 14, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    if (cat.score !== null) {
      const fillW = Math.max(12, barW * (Math.min(10, Math.max(0, cat.score)) / 10));
      const bg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      bg.addColorStop(0, '#38bdf8');
      bg.addColorStop(0.6, '#3b82f6');
      bg.addColorStop(1, '#8b5cf6');
      drawRoundedRect(ctx, barX, ry + 4, fillW, 14, 7);
      ctx.fillStyle = bg;
      ctx.fill();
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 15px ${fontMono}`;
    ctx.fillText(cat.score !== null ? `${cat.score.toFixed(1)}/10` : 'N/A', W - 90, ry + 15);
    ctx.textAlign = 'left';
  });

  // Strengths & Refinement Cards
  const cardW = (W - 132) / 2;
  drawRoundedRect(ctx, 56, 1054, cardW, 336, 20);
  ctx.fillStyle = 'rgba(15,18,24,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,185,129,0.22)';
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = `600 18px ${fontSans}`;
  ctx.fillText('Your Strongest Features', 86, 1096);

  report.strengths.slice(0, 3).forEach((s, i) => {
    const sy = 1122 + i * 82;
    drawRoundedRect(ctx, 84, sy, cardW - 56, 70, 10);
    ctx.fillStyle = '#141820';
    ctx.fill();
    ctx.fillStyle = '#f3f5f8';
    ctx.font = `600 14px ${fontSans}`;
    ctx.fillText(s.title, 100, sy + 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 12px ${fontSans}`;
    wrapText(ctx, s.detail, cardW - 88, 2).forEach((line, li) => {
      ctx.fillText(line, 100, sy + 44 + li * 16);
    });
  });

  const rx = 76 + cardW;
  drawRoundedRect(ctx, rx, 1054, cardW, 336, 20);
  ctx.fillStyle = 'rgba(15,18,24,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(139,92,246,0.22)';
  ctx.stroke();

  ctx.fillStyle = '#c4b5fd';
  ctx.font = `600 18px ${fontSans}`;
  ctx.fillText('Areas to Refine', rx + 30, 1096);

  report.refinementAreas.slice(0, 3).forEach((a, i) => {
    const sy = 1122 + i * 82;
    drawRoundedRect(ctx, rx + 28, sy, cardW - 56, 70, 10);
    ctx.fillStyle = '#141820';
    ctx.fill();
    ctx.fillStyle = '#f3f5f8';
    ctx.font = `600 14px ${fontSans}`;
    ctx.fillText(a.title, rx + 44, sy + 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 12px ${fontSans}`;
    wrapText(ctx, a.detail, cardW - 88, 2).forEach((line, li) => {
      ctx.fillText(line, rx + 44, sy + 44 + li * 16);
    });
  });

  // Footer Disclaimer
  ctx.fillStyle = '#646e82';
  ctx.font = `400 12px ${fontSans}`;
  wrapText(ctx, report.scores.disclaimer, W - 112, 2).forEach((line, li) => {
    ctx.fillText(line, 56, 1430 + li * 18);
  });
  ctx.fillStyle = '#475569';
  ctx.font = `500 11px ${fontMono}`;
  ctx.fillText(`ASCEND Desktop • 100% Local Processing • Report ID: ${report.id}`, 56, 1482);

  return format === 'png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', 0.94);
}
