import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
const publicDir = path.join(rootDir, 'public');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sdRoundedRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function blendPixel(rgba, idx, r, g, b, a) {
  const srcA = clamp01(a);
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  const outR = (r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA;
  const outG = (g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA;
  const outB = (b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA;
  rgba[idx] = Math.round(outR);
  rgba[idx + 1] = Math.round(outG);
  rgba[idx + 2] = Math.round(outB);
  rgba[idx + 3] = Math.round(outA * 255);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = size >= 64 ? 2 : 3;
  const invSize = 1 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) * invSize;
          const v = (y + (sy + 0.5) / ss) * invSize;

          const bodySd = sdRoundedRect(u, v, 0.5, 0.5, 0.455, 0.455, 0.195);
          if (bodySd > 0.012) continue;

          const bodyAlpha = 1 - smoothstep(-0.004, 0.004, bodySd);
          const diag = clamp01(u * 0.55 + v * 0.65);

          // Obsidian-to-deep-indigo base surface
          let r = lerp(10, 18, diag);
          let g = lerp(12, 22, diag);
          let b = lerp(18, 34, diag);

          // Subtle radial blue/violet luminance aura near upper apex
          const glowBlue = Math.exp(-((u - 0.5) ** 2 + (v - 0.34) ** 2) * 14.0);
          const glowViolet = Math.exp(-((u - 0.68) ** 2 + (v - 0.66) ** 2) * 12.0);
          r += glowBlue * 18 + glowViolet * 30;
          g += glowBlue * 44 + glowViolet * 16;
          b += glowBlue * 96 + glowViolet * 74;

          // Subtle metallic border ring
          const borderDist = Math.abs(bodySd + 0.018);
          const borderMix = 1 - smoothstep(0.0, 0.012, borderDist);
          const borderLight = lerp(0.28, 0.72, 1 - v);
          r = lerp(r, 125 * borderLight + 35, borderMix * 0.55);
          g = lerp(g, 155 * borderLight + 40, borderMix * 0.55);
          b = lerp(b, 215 * borderLight + 50, borderMix * 0.55);

          // Precision biometric ring reticle
          const ringR = Math.hypot(u - 0.5, v - 0.5);
          const ringMask = 1 - smoothstep(0.002, 0.009, Math.abs(ringR - 0.325));
          r = lerp(r, 96, ringMask * 0.24);
          g = lerp(g, 165, ringMask * 0.24);
          b = lerp(b, 250, ringMask * 0.24);

          // Subtle midline axis
          const midline =
            v >= 0.16 && v <= 0.84 ? 1 - smoothstep(0.001, 0.007, Math.abs(u - 0.5)) : 0;
          r = lerp(r, 120, midline * 0.16);
          g = lerp(g, 185, midline * 0.16);
          b = lerp(b, 255, midline * 0.16);

          // Primary ascending "A" / delta chevron stroke
          const dLeft = distToSegment(u, v, 0.265, 0.735, 0.5, 0.22);
          const dRight = distToSegment(u, v, 0.5, 0.22, 0.735, 0.735);
          const dGlyph = Math.min(dLeft, dRight);
          const glyphAlpha = 1 - smoothstep(0.036, 0.044, dGlyph);

          // Soft electric halo under glyph
          const glyphGlow = (1 - smoothstep(0.025, 0.11, dGlyph)) * 0.32;
          r = lerp(r, 56, glyphGlow);
          g = lerp(g, 130, glyphGlow);
          b = lerp(b, 246, glyphGlow);

          // Inner crossbar chevron (electric blue -> violet gradient)
          const dBarL = distToSegment(u, v, 0.365, 0.59, 0.5, 0.505);
          const dBarR = distToSegment(u, v, 0.5, 0.505, 0.635, 0.59);
          const dBar = Math.min(dBarL, dBarR);
          const barAlpha = 1 - smoothstep(0.022, 0.029, dBar);

          // Paint primary glyph (metallic silver-white)
          const gGrad = clamp01(1 - (v - 0.2) / 0.55);
          const gr = lerp(195, 248, gGrad);
          const gg = lerp(212, 250, gGrad);
          const gb = lerp(240, 255, gGrad);
          r = lerp(r, gr, glyphAlpha);
          g = lerp(g, gg, glyphAlpha);
          b = lerp(b, gb, glyphAlpha);

          // Paint inner precision bar (electric cyan-blue to violet)
          const bGrad = clamp01((u - 0.35) / 0.3);
          const br = lerp(56, 139, bGrad);
          const bg = lerp(189, 92, bGrad);
          const bb = lerp(248, 246, bGrad);
          r = lerp(r, br, barAlpha);
          g = lerp(g, bg, barAlpha);
          b = lerp(b, bb, barAlpha);

          // Apex landmark dot
          const dDot = Math.hypot(u - 0.5, v - 0.22);
          const dotAlpha = 1 - smoothstep(0.018, 0.026, dDot);
          r = lerp(r, 255, dotAlpha);
          g = lerp(g, 255, dotAlpha);
          b = lerp(b, 255, dotAlpha);

          accR += clamp01(r / 255) * 255 * bodyAlpha;
          accG += clamp01(g / 255) * 255 * bodyAlpha;
          accB += clamp01(b / 255) * 255 * bodyAlpha;
          accA += bodyAlpha;
        }
      }

      const samples = ss * ss;
      const outIdx = (y * size + x) * 4;
      if (accA > 0) {
        const finalA = accA / samples;
        rgba[outIdx] = Math.round(accR / accA);
        rgba[outIdx + 1] = Math.round(accG / accA);
        rgba[outIdx + 2] = Math.round(accB / accA);
        rgba[outIdx + 3] = Math.round(clamp01(finalA) * 255);
      } else {
        blendPixel(rgba, outIdx, 0, 0, 0, 0);
      }
    }
  }
  return encodePng(size, size, rgba);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

function main() {
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const entries = sizes.map((size) => ({ size, png: renderIcon(size) }));
  const ico = buildIco(entries);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);

  const icon512 = renderIcon(512);
  fs.writeFileSync(path.join(buildDir, 'icon.png'), icon512);
  fs.writeFileSync(path.join(publicDir, 'icon.png'), entries.find((e) => e.size === 256).png);

  console.log(
    `Generated build/icon.ico (${(ico.length / 1024).toFixed(1)} KB), build/icon.png, public/icon.png`
  );
}

main();
