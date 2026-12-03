// Draws the DebateRizz app icons (two overlapping speech bubbles in --prop and --opp) as PNG files.
// No dependencies. Run: node tools/make-icons.mjs. The output is committed; the design step may replace it.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [0xf8, 0xfa, 0xfc];
const PROP = [0x1d, 0x4e, 0xd8];
const OPP = [0xc2, 0x41, 0x0c];
const BRAND = [0x4f, 0x46, 0xe5];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

// Inside a rounded bubble: a circle plus a small tail triangle toward the bottom.
function inBubble(x, y, cx, cy, r, tailDir) {
  if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) return true;
  const ty = cy + r * 0.55;
  const tx = cx + tailDir * r * 0.55;
  // triangle (cx + dir*0.3r, cy+0.7r) (cx + dir*0.9r, cy+0.7r) (tx + dir*0.35r, cy+1.35r)
  const pts = [
    [cx + tailDir * r * 0.25, cy + r * 0.8],
    [cx + tailDir * r * 0.85, cy + r * 0.55],
    [tx + tailDir * r * 0.35, ty + r * 0.85],
  ];
  const s = (a, b, p) => (a[0] - p[0]) * (b[1] - p[1]) - (b[0] - p[0]) * (a[1] - p[1]);
  const d1 = s(pts[0], pts[1], [x, y]);
  const d2 = s(pts[1], pts[2], [x, y]);
  const d3 = s(pts[2], pts[0], [x, y]);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

function pixel(u, v, scale, rounded) {
  // u, v in 0..1. scale shrinks the artwork towards the centre (maskable safe zone).
  if (rounded) {
    const r = 0.18;
    const dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0);
    const dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0);
    if (dx * dx + dy * dy > r * r) return null; // transparent corner
  }
  const x = (u - 0.5) / scale;
  const y = (v - 0.5) / scale;
  const r = 0.26;
  const a = inBubble(x, y, -0.15, -0.08, r, -1);
  const b = inBubble(x, y, 0.15, 0.04, r, 1);
  if (a && b) return BRAND;
  if (a) return PROP;
  if (b) return OPP;
  return BG;
}

function png(size, scale, rounded) {
  const ss = 3;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let o = 0;
  for (let py = 0; py < size; py++) {
    raw[o++] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const c = pixel((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, scale, rounded);
          if (c) { r += c[0]; g += c[1]; b += c[2]; n++; }
        }
      const total = ss * ss;
      raw[o++] = n ? Math.round(r / n) : 0;
      raw[o++] = n ? Math.round(g / n) : 0;
      raw[o++] = n ? Math.round(b / n) : 0;
      raw[o++] = Math.round((255 * n) / total);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
for (const size of [192, 512]) {
  // "any": rounded corners, artwork fills the tile. "maskable": full bleed, artwork inside the central 80%.
  writeFileSync(new URL(`../public/icons/icon-${size}.png`, import.meta.url), png(size, 1.3, true));
  writeFileSync(new URL(`../public/icons/icon-${size}-maskable.png`, import.meta.url), png(size, 1.0, false));
}
// Favicon fallback (32 px) and Apple touch icon (180 px, full bleed: iOS rounds the corners itself).
writeFileSync(new URL('../public/icons/favicon-32.png', import.meta.url), png(32, 1.3, true));
writeFileSync(new URL('../public/icons/apple-touch-icon.png', import.meta.url), png(180, 1.15, false));
console.log('icons written');
