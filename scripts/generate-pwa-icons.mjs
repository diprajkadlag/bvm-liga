#!/usr/bin/env node
/**
 * Pure-Node PNG icon generator for BVM Liga PWA (zero external dependencies).
 * Renders a 4x supersampled anti-aliased rasterization of the original
 * 1. BV Mülheim geometric shuttlecock crest.
 *
 * Outputs:
 *   public/icons/icon-192.png           (192x192, rounded slate icon)
 *   public/icons/icon-512.png           (512x512, rounded slate icon)
 *   public/icons/icon-maskable-512.png  (512x512, full-bleed safe-zone icon)
 *   public/icons/apple-touch-icon-180.png (180x180, full-bleed iOS icon)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/icons');

// CRC32 table for valid PNG chunk encoding
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0 (None)
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Geometry helpers in canonical 64x64 viewBox space
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function insideRoundedRect(x, y, rx, ry, w, h, r) {
  const qx = Math.abs(x - (rx + w / 2)) - (w / 2 - r);
  const qy = Math.abs(y - (ry + h / 2)) - (h / 2 - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside <= r;
}

// Smooth C1-continuous shuttlecock cork (zero notch):
// Disk centered at (24, 44) radius 7.5 + upper-right shoulder joining feathers cleanly.
function insideCork(x, y) {
  if (Math.hypot(x - 24, y - 44) <= 7.5) return true;
  if (x >= 24 && x <= 31.5 && y >= 36.5 && y <= 44) return true;
  return false;
}

// Quadratic Bezier distance sampling for the red accent arc:
// M36 17.5 Q42.8 21.8 47.5 29.2
function distToRedArc(px, py) {
  let minD = Infinity;
  const steps = 28;
  let prevX = 36;
  let prevY = 17.5;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const nx = mt * mt * 36 + 2 * mt * t * 42.6 + t * t * 47.5;
    const ny = mt * mt * 17.5 + 2 * mt * t * 21.9 + t * t * 29.2;
    const d = distToSegment(px, py, prevX, prevY, nx, ny);
    if (d < minD) minD = d;
    prevX = nx;
    prevY = ny;
  }
  return minD;
}

const SLATE_BG = [15, 23, 42, 255]; // #0F172A
const SLATE_RING = [51, 65, 85, 255]; // #334155
const WHITE = [248, 250, 252, 255]; // #F8FAFC
const BVM_RED = [220, 38, 38, 255]; // #DC2626
const TRANSPARENT = [0, 0, 0, 0];

function sampleCanonical(cx, cy, { fullBleed, innerScale }) {
  if (!fullBleed && !insideRoundedRect(cx, cy, 0, 0, 64, 64, 14)) {
    return TRANSPARENT;
  }

  let color = SLATE_BG;

  // Subtle inner frame on standard rounded icon
  if (!fullBleed) {
    const inOuter = insideRoundedRect(cx, cy, 1, 1, 62, 62, 13);
    const inInner = insideRoundedRect(cx, cy, 2.5, 2.5, 59, 59, 11.5);
    if (inOuter && !inInner) {
      color = SLATE_RING;
    }
  }

  // Transform into scaled shuttlecock artwork space centered at (32, 32)
  const sx = (cx - 32) / innerScale + 33;
  const sy = (cy - 32) / innerScale + 33;

  // White feathers (stroke-width 3.2 -> radius 1.6)
  if (
    distToSegment(sx, sy, 27.5, 34.5, 39.5, 14.5) <= 1.75 ||
    distToSegment(sx, sy, 30.5, 37.5, 47.5, 21) <= 1.75 ||
    distToSegment(sx, sy, 33, 41, 50.5, 31.5) <= 1.75
  ) {
    color = WHITE;
  }

  // Red feather binding arc (stroke-width 3.0 -> radius 1.5)
  if (distToRedArc(sx, sy) <= 1.65) {
    color = BVM_RED;
  }

  // White cork body
  if (insideCork(sx, sy)) {
    color = WHITE;
  }

  // Red center dot on cork
  if (Math.hypot(sx - 24, sy - 44) <= 3.1) {
    color = BVM_RED;
  }

  return color;
}

function renderIcon(size, options) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = 4; // 4x4 supersampling -> super crisp anti-aliased edges
  const invSamples = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = ((x + (sx + 0.5) / ss) / size) * 64;
          const v = ((y + (sy + 0.5) / ss) / size) * 64;
          const [r, g, b, a] = sampleCanonical(u, v, options);
          // Premultiply alpha for clean edge averaging
          const af = a / 255;
          rSum += r * af;
          gSum += g * af;
          bSum += b * af;
          aSum += a;
        }
      }

      const avgA = aSum * invSamples;
      const offset = (y * size + x) * 4;
      if (avgA > 0) {
        const invAf = 1 / (avgA / 255);
        rgba[offset] = Math.min(255, Math.round(rSum * invSamples * invAf));
        rgba[offset + 1] = Math.min(255, Math.round(gSum * invSamples * invAf));
        rgba[offset + 2] = Math.min(255, Math.round(bSum * invSamples * invAf));
        rgba[offset + 3] = Math.min(255, Math.round(avgA));
      } else {
        rgba[offset] = 0;
        rgba[offset + 1] = 0;
        rgba[offset + 2] = 0;
        rgba[offset + 3] = 0;
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const specs = [
  { name: 'icon-192.png', size: 192, fullBleed: false, innerScale: 1.0 },
  { name: 'icon-512.png', size: 512, fullBleed: false, innerScale: 1.0 },
  { name: 'icon-maskable-512.png', size: 512, fullBleed: true, innerScale: 0.68 },
  { name: 'apple-touch-icon-180.png', size: 180, fullBleed: true, innerScale: 0.84 },
];

for (const spec of specs) {
  const png = renderIcon(spec.size, spec);
  const outPath = path.join(OUT_DIR, spec.name);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${spec.name} (${spec.size}x${spec.size}, ${png.length} bytes)`);
}
