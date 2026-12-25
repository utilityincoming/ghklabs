// Rasterizes the mark and the optical favicon into the committed icon set.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const folders = [site, join(site, "media/glass")];

const MIDNIGHT = [0x07, 0x13, 0x32, 255];

export function parseSvg(svg) {
  const box = svg.match(/viewBox="([^"]+)"/);
  const [, , vw, vh] = box[1].trim().split(/\s+/).map(Number);
  const paths = [...svg.matchAll(/<path\b([^>]*)\/?>/g)].map(match => {
    const attrs = Object.fromEntries([...match[1].matchAll(/([\w:-]+)="([^"]*)"/g)].map(a => [a[1], a[2]]));
    return {
      points: pathPoints(attrs.d),
      fill: attrs.fill && attrs.fill !== "none" ? hex(attrs.fill) : null,
      stroke: attrs.stroke ? hex(attrs.stroke) : null,
      width: attrs["stroke-width"] ? Number(attrs["stroke-width"]) : 1
    };
  });
  return { vw, vh, paths };
}

function pathPoints(d) {
  const tokens = d.match(/[MLHVZmlhvz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  const points = [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  let start = null;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    let op = tokens[i];
    if (!/[MLHVZ]/i.test(op)) op = "L";
    else i++;
    if (op === "Z" || op === "z") {
      if (start) points.push([...start]);
      continue;
    }
    if (op === "M" || op === "m") {
      cx = (op === "m" ? cx : 0) + num();
      cy = (op === "m" ? cy : 0) + num();
      start = [cx, cy];
      points.push([cx, cy]);
      while (i < tokens.length && !/[MLHVZ]/i.test(tokens[i])) {
        cx += op === "m" ? num() : 0;
        if (op === "M") cx = num();
        cy = op === "m" ? cy + num() : num();
        points.push([cx, cy]);
      }
      continue;
    }
    if (op === "L" || op === "l") {
      cx = op === "l" ? cx + num() : num();
      cy = op === "l" ? cy + num() : num();
    } else if (op === "H" || op === "h") {
      cx = op === "h" ? cx + num() : num();
    } else if (op === "V" || op === "v") {
      cy = op === "v" ? cy + num() : num();
    }
    points.push([cx, cy]);
  }
  return points;
}

function hex(value) {
  if (value === "currentColor") return null;
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function inside(x, y, points) {
  let winding = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) winding = !winding;
  }
  return winding;
}

function segmentDistance(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function sample(doc, ux, uy) {
  let color = [0, 0, 0, 0];
  for (const path of doc.paths) {
    if (path.fill && inside(ux, uy, path.points)) color = path.fill;
    if (path.stroke && path.points.length >= 2) {
      for (let i = 1; i < path.points.length; i++) {
        const [ax, ay] = path.points[i - 1];
        const [bx, by] = path.points[i];
        if (segmentDistance(ux, uy, ax, ay, bx, by) <= path.width / 2) color = path.stroke;
      }
    }
  }
  return color;
}

/** Rasterize an SVG mark. `scale` < 1 centers it; the uncovered field is `background`. */
export function rasterize(svg, size, { scale = 1, background = null } = {}) {
  const doc = parseSvg(svg);
  const box = size * scale;
  const origin = (size - box) / 2;
  const samples = 8;
  const pixels = Buffer.alloc(size * size * 4);
  const field = background ?? [0, 0, 0, 0];
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = px + (sx + 0.5) / samples;
          const y = py + (sy + 0.5) / samples;
          let color = field;
          if (x >= origin && y >= origin && x < origin + box && y < origin + box) {
            const ux = ((x - origin) / box) * doc.vw;
            const uy = ((y - origin) / box) * doc.vh;
            const painted = sample(doc, ux, uy);
            color = painted[3] === 0 ? field : painted;
          }
          for (let c = 0; c < 4; c++) acc[c] += color[c];
        }
      }
      const offset = (py * size + px) * 4;
      const count = samples * samples;
      for (let c = 0; c < 4; c++) pixels[offset + c] = Math.round(acc[c] / count);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

export function encodePng(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function writePng(name, pixels, size) {
  for (const folder of folders) writePngBuffer(join(folder, name), pixels, size);
}

function writePngBuffer(file, pixels, size) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, encodePng(size, pixels));
}

export function main() {
  const mark = readFileSync(join(site, "brand/mark.svg"), "utf8");
  const favicon = readFileSync(join(site, "brand/favicon.svg"), "utf8");
  copyFileSync(join(site, "brand/favicon.svg"), join(site, "favicon.svg"));
  // Pages use media/glass. Older pages and saved shortcuts still use the root paths.
  for (const folder of folders) copyFileSync(join(site, "brand/mask-icon.svg"), join(folder, "mask-icon.svg"));
  copyFileSync(join(site, "brand/mark.svg"), join(site, "media/glass/mark.svg"));
  writePng("favicon-16.png", rasterize(favicon, 16), 16);
  writePng("favicon-32.png", rasterize(favicon, 32), 32);
  writePng("icon-192.png", rasterize(mark, 192), 192);
  writePng("icon-512.png", rasterize(mark, 512), 512);
  writePng("icon-maskable-512.png", rasterize(mark, 512, { scale: 0.6, background: MIDNIGHT }), 512);
  writePng("apple-touch-icon.png", rasterize(mark, 180, { scale: 0.7, background: MIDNIGHT }), 180);
  const retired = join(site, "favicon.ico");
  if (existsSync(retired)) unlinkSync(retired);
  const digest = createHash("sha256").update(readFileSync(join(site, "favicon-16.png"))).digest("hex").slice(0, 12);
  console.log(`icons written (${digest})`);
}

if (process.argv[1] && process.argv[1].endsWith("icons.mjs")) main();
