import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SRC_PATH = path.resolve(process.cwd(), 'public/club-logo.png');
const OUT_PATH = path.resolve(process.cwd(), 'public/club-logo-pdf.png');
const TARGET_SIZE = 192; // ~358 DPI when drawn at 13.6 mm x 13.6 mm on A4 PDF

const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Precompute CRC-32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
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

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbaPng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error('Input file is not a valid PNG.');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}). Expected 8-bit non-interlaced RGBA.`,
    );
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * bpp);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const filt = raw[rowStart + 1 + x];
      const left = x >= bpp ? rgba[dstRow + x - bpp] : 0;
      const up = y > 0 ? rgba[prevRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? rgba[prevRow + x - bpp] : 0;

      let recon = filt;
      if (filter === 1) {
        recon = (filt + left) & 0xff;
      } else if (filter === 2) {
        recon = (filt + up) & 0xff;
      } else if (filter === 3) {
        recon = (filt + ((left + up) >> 1)) & 0xff;
      } else if (filter === 4) {
        recon = (filt + paethPredictor(left, up, upLeft)) & 0xff;
      } else if (filter !== 0) {
        throw new Error(`Unsupported PNG scanline filter: ${filter}`);
      }
      rgba[dstRow + x] = recon;
    }
  }

  return { width, height, rgba };
}

function downsampleAndFlattenOnWhite(src, dstSize) {
  const { width: srcW, height: srcH, rgba } = src;
  const rgb = new Uint8Array(dstSize * dstSize * 3);

  const scaleX = srcW / dstSize;
  const scaleY = srcH / dstSize;

  for (let dy = 0; dy < dstSize; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(srcH, Math.ceil(sy1));

    for (let dx = 0; dx < dstSize; dx++) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(srcW, Math.ceil(sx1));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;

      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(sy1, sy + 1) - Math.max(sy0, sy);
        if (wy <= 0) continue;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(sx1, sx + 1) - Math.max(sx0, sx);
          if (wx <= 0) continue;
          const weight = wx * wy;
          const idx = (sy * srcW + sx) * 4;
          const alpha = rgba[idx + 3] / 255;

          // Composite onto solid #FFFFFF before averaging so semi-transparent edges stay clean
          const compR = rgba[idx] * alpha + 255 * (1 - alpha);
          const compG = rgba[idx + 1] * alpha + 255 * (1 - alpha);
          const compB = rgba[idx + 2] * alpha + 255 * (1 - alpha);

          sumR += compR * weight;
          sumG += compG * weight;
          sumB += compB * weight;
          sumW += weight;
        }
      }

      const outIdx = (dy * dstSize + dx) * 3;
      rgb[outIdx] = Math.round(sumR / sumW);
      rgb[outIdx + 1] = Math.round(sumG / sumW);
      rgb[outIdx + 2] = Math.round(sumB / sumW);
    }
  }

  return rgb;
}

function encodeRgbPng(width, height, rgb) {
  const stride = width * 3;
  const filtered = Buffer.alloc((stride + 1) * height);

  // Use Sub filter (1) or None (0) per row, picking the smaller byte diff heuristic
  for (let y = 0; y < height; y++) {
    const outRow = y * (stride + 1);
    const inRow = y * stride;
    filtered[outRow] = 1; // Sub filter compresses crisp high-contrast crests very well
    for (let x = 0; x < stride; x++) {
      const left = x >= 3 ? rgb[inRow + x - 3] : 0;
      filtered[outRow + 1 + x] = (rgb[inRow + x] - left) & 0xff;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (opaque, no alpha / no SMask!)
  ihdr[10] = 0; // compression deflate
  ihdr[11] = 0; // filter adaptive
  ihdr[12] = 0; // non-interlaced

  const idat = zlib.deflateSync(filtered, { level: 9 });
  return Buffer.concat([
    PNG_MAGIC,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const inputBuf = fs.readFileSync(SRC_PATH);
const decoded = decodeRgbaPng(inputBuf);
const flattenedRgb = downsampleAndFlattenOnWhite(decoded, TARGET_SIZE);
const outputBuf = encodeRgbPng(TARGET_SIZE, TARGET_SIZE, flattenedRgb);
fs.writeFileSync(OUT_PATH, outputBuf);

console.log(
  `Generated ${path.relative(process.cwd(), OUT_PATH)}: ${TARGET_SIZE}x${TARGET_SIZE} opaque RGB PNG (${outputBuf.length} bytes, down from ${inputBuf.length} bytes).`,
);
