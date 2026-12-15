// Generates icons/icon{16,32,48,128}.png (Node standard library only; not loaded by the extension).
// Why a script: the icons can be regenerated without image tools, and the design stays free of trademarks (spec FR-003).
// Design: a rounded square with three horizontal lines (a short summary). Run: node tools/make-icons.mjs
import { deflateSync, crc32 } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SIZES = [16, 32, 48, 128];
const BACKGROUND = [79, 70, 229]; // indigo
const FOREGROUND = [255, 255, 255];
/** Samples per pixel edge, to smooth the edges. */
const SUPERSAMPLE = 4;

/**
 * Returns whether a point in the unit square (0..1) is inside a rounded rectangle.
 * @param {number} x horizontal position
 * @param {number} y vertical position
 * @param {{x0: number, y0: number, x1: number, y1: number, r: number}} rect rectangle and corner radius
 * @returns {boolean}
 */
function inRoundedRect(x, y, { x0, y0, x1, y1, r }) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

const TILE = { x0: 0.02, y0: 0.02, x1: 0.98, y1: 0.98, r: 0.2 };
const LINES = [
  { x0: 0.22, y0: 0.27, x1: 0.78, y1: 0.37, r: 0.05 },
  { x0: 0.22, y0: 0.45, x1: 0.78, y1: 0.55, r: 0.05 },
  { x0: 0.22, y0: 0.63, x1: 0.6, y1: 0.73, r: 0.05 },
];

/**
 * Renders the icon as RGBA rows, each prefixed with the PNG filter byte 0.
 * @param {number} size edge length in pixels
 * @returns {Buffer}
 */
function render(size) {
  const stride = size * 4 + 1;
  const rows = Buffer.alloc(size * stride);
  for (let py = 0; py < size; py++) {
    rows[py * stride] = 0;
    for (let px = 0; px < size; px++) {
      let tile = 0;
      let line = 0;
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const x = (px + (sx + 0.5) / SUPERSAMPLE) / size;
          const y = (py + (sy + 0.5) / SUPERSAMPLE) / size;
          if (!inRoundedRect(x, y, TILE)) continue;
          tile++;
          if (LINES.some((l) => inRoundedRect(x, y, l))) line++;
        }
      }
      const samples = SUPERSAMPLE * SUPERSAMPLE;
      const mix = tile === 0 ? 0 : line / tile;
      const offset = py * stride + 1 + px * 4;
      for (let c = 0; c < 3; c++) rows[offset + c] = Math.round(BACKGROUND[c] * (1 - mix) + FOREGROUND[c] * mix);
      rows[offset + 3] = Math.round((255 * tile) / samples);
    }
  }
  return rows;
}

/**
 * Builds one PNG chunk (length, type, data, CRC).
 * @param {string} type chunk type
 * @param {Buffer} data chunk data
 * @returns {Buffer}
 */
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

/**
 * Encodes an RGBA PNG of the given size.
 * @param {number} size edge length in pixels
 * @returns {Buffer}
 */
function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(render(size))), chunk("IEND", Buffer.alloc(0))]);
}

const outDir = fileURLToPath(new URL("../icons/", import.meta.url));
mkdirSync(outDir, { recursive: true });
for (const size of SIZES) writeFileSync(`${outDir}icon${size}.png`, png(size));
console.log(`wrote ${SIZES.map((s) => `icon${s}.png`).join(", ")} to ${outDir}`);
