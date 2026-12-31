// Generates the GAMEHUB Store application icon (original artwork) without any
// external image library: build/icon.png (512x512) and build/icon.ico (256x256 PNG entry).

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "build");
fs.mkdirSync(outDir, { recursive: true });

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function drawIcon(size) {
  const rgba = new Uint8Array(size * size * 4);
  const S = size;

  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const u = (x + 0.5) / S;
      const v = (y + 0.5) / S;

      // Rounded square mask.
      const radius = 0.22;
      const dx = Math.max(Math.abs(u - 0.5) - (0.5 - radius), 0);
      const dy = Math.max(Math.abs(v - 0.5) - (0.5 - radius), 0);
      const edge = Math.sqrt(dx * dx + dy * dy) - radius;
      const alpha = clamp(0.5 - edge * S, 0, 1);
      if (alpha <= 0) continue;

      // Background gradient.
      let r = mix(10, 27, v);
      let g = mix(6, 13, v);
      let b = mix(22, 54, v);

      // Neon glows (fuchsia top-right, violet bottom-left).
      const glow1 = Math.exp(-(((u - 0.76) ** 2 + (v - 0.2) ** 2) / 0.075));
      r = mix(r, 236, glow1 * 0.82);
      g = mix(g, 72, glow1 * 0.82);
      b = mix(b, 200, glow1 * 0.82);
      const glow2 = Math.exp(-(((u - 0.2) ** 2 + (v - 0.84) ** 2) / 0.1));
      r = mix(r, 124, glow2 * 0.8);
      g = mix(g, 58, glow2 * 0.8);
      b = mix(b, 237, glow2 * 0.8);

      // Thin inner border highlight.
      const border = smooth(0.028, 0.0, Math.abs(edge));
      r = mix(r, 255, border * 0.22);
      g = mix(g, 255, border * 0.22);
      b = mix(b, 255, border * 0.22);

      // Glyph: stylised "G" ring with a bar.
      const gx = u - 0.5;
      const gy = v - 0.52;
      const rad = Math.sqrt(gx * gx + gy * gy);
      const angle = (Math.atan2(gy, gx) * 180) / Math.PI;
      const ring = rad > 0.168 && rad < 0.292;
      const inGap = angle > -68 && angle < -14;
      const bar = u > 0.5 && u < 0.735 && Math.abs(v - 0.53) < 0.043;
      const stub = u > 0.662 && u < 0.735 && v > 0.5 && v < 0.675;
      const glyph = (ring && !inGap) || bar || stub;
      const glyphGlow = Math.exp(-(((rad - 0.33) / 0.085) ** 2)) * 0.38;

      if (glyphGlow > 0.01 && !glyph) {
        r = mix(r, 233, glyphGlow);
        g = mix(g, 100, glyphGlow);
        b = mix(b, 240, glyphGlow);
      }
      if (glyph) {
        const shade = mix(1, 0.78, (v - 0.2) / 0.6);
        r = mix(r, 250, 0.97);
        g = mix(g, 244 * shade + 10, 0.97);
        b = mix(b, 255, 0.97);
      }

      // Small aqua accent dot.
      const dot = Math.exp(-(((u - 0.285) ** 2 + (v - 0.285) ** 2) / 0.0016));
      if (dot > 0.02 && !glyph) {
        r = mix(r, 46, dot * 0.85);
        g = mix(g, 230, dot * 0.85);
        b = mix(b, 214, dot * 0.85);
      }

      const index = (y * S + x) * 4;
      rgba[index] = clamp(Math.round(r), 0, 255);
      rgba[index + 1] = clamp(Math.round(g), 0, 255);
      rgba[index + 2] = clamp(Math.round(b), 0, 255);
      rgba[index + 3] = clamp(Math.round(alpha * 255), 0, 255);
    }
  }
  return rgba;
}

const png512 = encodePng(512, drawIcon(512));
fs.writeFileSync(path.join(outDir, "icon.png"), png512);

const png256 = encodePng(256, drawIcon(256));
const header = Buffer.from([0, 0, 1, 0, 1, 0]);
const entry = Buffer.alloc(16);
entry[0] = 0; // 256 px
entry[1] = 0; // 256 px
entry[2] = 0;
entry[3] = 0;
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png256.length, 8);
entry.writeUInt32LE(22, 12);
fs.writeFileSync(path.join(outDir, "icon.ico"), Buffer.concat([header, entry, png256]));

console.log("Icons written: build/icon.png (512x512) and build/icon.ico (256x256)");
