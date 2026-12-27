import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SRC_PATH = path.resolve(process.cwd(), 'public/club-logo.png');
const OUT_DIR = path.resolve(process.cwd(), 'public/icons');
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

function renderCrestIcon(src, size, crestRatio) {
  const { width: srcW, height: srcH, rgba } = src;
  const rgb = new Uint8Array(size * size * 3);
  rgb.fill(255); // Solid pure white #FFFFFF background for Android & iOS

  const crestSize = Math.round(size * crestRatio);
  const pad = Math.floor((size - crestSize) / 2);
  const scaleX = srcW / crestSize;
  const scaleY = srcH / crestSize;

  for (let dy = 0; dy < crestSize; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(srcH, Math.ceil(sy1));

    for (let dx = 0; dx < crestSize; dx++) {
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

          // Composite alpha onto pure white before area-averaging so edges stay crisp
          const compR = rgba[idx] * alpha + 255 * (1 - alpha);
          const compG = rgba[idx + 1] * alpha + 255 * (1 - alpha);
          const compB = rgba[idx + 2] * alpha + 255 * (1 - alpha);

          sumR += compR * weight;
          sumG += compG * weight;
          sumB += compB * weight;
          sumW += weight;
        }
      }

      const outIdx = ((pad + dy) * size + (pad + dx)) * 3;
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

  for (let y = 0; y < height; y++) {
    const outRow = y * (stride + 1);
    const inRow = y * stride;
    filtered[outRow] = 1; // Sub filter compresses crisp high-contrast crests tightly
    for (let x = 0; x < stride; x++) {
      const left = x >= 3 ? rgb[inRow + x - 3] : 0;
      filtered[outRow + 1 + x] = (rgb[inRow + x] - left) & 0xff;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB opaque (no alpha channel)
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // non-interlaced

  const idat = zlib.deflateSync(filtered, { level: 9 });
  return Buffer.concat([
    PNG_MAGIC,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const ICONS = [
  { file: 'icon-192.png', size: 192, crestRatio: 0.74 },
  { file: 'icon-512.png', size: 512, crestRatio: 0.74 },
  // Maskable keeps entire crest strictly inside Android's W3C 80% safe circle
  { file: 'icon-maskable-512.png', size: 512, crestRatio: 0.58 },
  // Opaque white background prevents iOS from turning transparent areas black
  { file: 'apple-touch-icon-180.png', size: 180, crestRatio: 0.74 },
];

fs.mkdirSync(OUT_DIR, { recursive: true });
const inputBuf = fs.readFileSync(SRC_PATH);
const decoded = decodeRgbaPng(inputBuf);

for (const spec of ICONS) {
  const rgb = renderCrestIcon(decoded, spec.size, spec.crestRatio);
  const outBuf = encodeRgbPng(spec.size, spec.size, rgb);
  const outPath = path.join(OUT_DIR, spec.file);
  fs.writeFileSync(outPath, outBuf);
  console.log(
    `Generated ${path.relative(process.cwd(), outPath)}: ${spec.size}x${spec.size} opaque RGB PNG (crestRatio=${spec.crestRatio}, ${outBuf.length} bytes).`,
  );
}
