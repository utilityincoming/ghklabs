import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { rasterize } from "../scripts/icons.mjs";

const root = join(import.meta.dirname, "..");
const site = join(root, "site");

function walk(dir, out = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, name.name);
    if (name.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function pngSize(buf) {
  assert.equal(buf.toString("ascii", 12, 16), "IHDR");
  assert.equal(buf.readUInt32BE(8), 13);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function decodePng(buf) {
  const [width, height] = pngSize(buf);
  const idat = [];
  let offset = 8;
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === "IDAT") idat.push(data);
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(width * height * 4);
  const stride = width * 4;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    if (filter === 1) {
      for (let i = 4; i < stride; i++) row[i] = (row[i] + row[i - 4]) & 255;
    } else if (filter === 2) {
      for (let i = 0; i < stride; i++) row[i] = (row[i] + prev[i]) & 255;
    } else if (filter !== 0) {
      throw new Error(`unsupported png filter ${filter}`);
    }
    row.copy(pixels, y * stride);
    prev = row;
  }
  return pixels;
}

const iconSvgs = [
  "site/favicon.svg",
  "site/brand/favicon.svg",
  "site/mask-icon.svg",
  "site/brand/mark.svg",
  "site/brand/mark-16.svg"
];

test("icon svgs do not use a rounded root rect", () => {
  for (const file of iconSvgs) {
    const svg = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(svg, /<svg[^>]*>\s*<rect\b[^>]*\brx=/s, file);
    assert.equal([...svg.matchAll(/<rect\b[^>]*>/g)].some(rect => /\brx=/.test(rect[0]) && !/<g\b/.test(svg.slice(0, rect.index))), false, file);
  }
});

test("manifest icons resolve at their declared size", () => {
  const manifest = JSON.parse(readFileSync(join(site, "manifest.webmanifest"), "utf8"));
  assert.ok(manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    const file = join(site, new URL(icon.src, "https://ghklabs.com").pathname);
    const [width, height] = icon.sizes.split("x").map(Number);
    const actual = pngSize(readFileSync(file));
    assert.deepEqual(actual, [width, height], icon.src);
  }
});

test("mask icon is one fill and has no stroke", () => {
  const svg = readFileSync(join(site, "mask-icon.svg"), "utf8");
  assert.doesNotMatch(svg, /stroke/i);
  const fills = new Set([...svg.matchAll(/\bfill="([^"]*)"/g)].map(match => match[1]));
  assert.equal(fills.size, 1);
});

test("pages do not keep the retired touch icon or a cache-busted icon url", () => {
  const html = walk(site).filter(file => file.endsWith(".html"));
  assert.ok(html.length > 0);
  for (const file of html) {
    const text = readFileSync(file, "utf8");
    assert.equal(text.includes(["copper", "blue", "touch"].join("-")), false, file);
    assert.doesNotMatch(text, /rel="(?:icon|apple-touch-icon|mask-icon|manifest)"[^>]*\?v=/, file);
    assert.doesNotMatch(text, /\?v=[^"]*"[^>]*rel="(?:icon|apple-touch-icon|mask-icon)"/, file);
    const manifests = text.match(/rel="manifest"/g) ?? [];
    assert.ok(manifests.length <= 1, file);
  }
});

test("favicon is the optical size, not the page mark", () => {
  const source = readFileSync(join(site, "brand/favicon.svg"), "utf8");
  assert.equal(readFileSync(join(site, "favicon.svg"), "utf8"), source);
  assert.match(source, /#7D8B9C/);
  assert.match(source, /#E8A87C/);
  assert.match(source, /stroke-width="4"/);
  assert.doesNotMatch(source, /#C5CFDA/);
  const png16 = decodePng(readFileSync(join(site, "favicon-16.png")));
  const png32 = decodePng(readFileSync(join(site, "favicon-32.png")));
  assert.deepEqual(png16, rasterize(source, 16));
  assert.deepEqual(png32, rasterize(source, 32));
  assert.notDeepEqual(png16, rasterize(readFileSync(join(site, "brand/mark.svg"), "utf8"), 16));
});
