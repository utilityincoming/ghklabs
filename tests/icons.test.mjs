import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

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
  assert.equal(buf[24], 8, "8-bit samples");
  assert.equal(buf[25], 6, "RGBA favicon");
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    assert.ok(filter <= 4);
    for (let i = 0; i < stride; i++) {
      const left = row[i - 4] ?? 0;
      const up = prev[i];
      const corner = prev[i - 4] ?? 0;
      if (filter === 1) row[i] += left;
      if (filter === 2) row[i] += up;
      if (filter === 3) row[i] += (left + up) >> 1;
      if (filter === 4) {
        // PNG Paeth predictor
        const a = Math.abs(up - corner);
        const b = Math.abs(left - corner);
        const c = Math.abs(left + up - 2 * corner);
        row[i] += a <= b && a <= c ? left : b <= c ? up : corner;
      }
    }
    row.copy(pixels, y * stride);
    prev = row;
  }
  return (x, y) => {
    const offset = y * stride + x * 4;
    return [...pixels.subarray(offset, offset + 4)];
  };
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
  assert.notEqual(source, readFileSync(join(site, "brand/mark.svg"), "utf8"));
  assert.match(source, /viewBox="0 0 32 32"/);
  assert.doesNotMatch(source, /gradient/i);
  assert.match(source, /stroke-width="4"/);
  for (const size of [16, 32]) {
    const png = readFileSync(join(site, `favicon-${size}.png`));
    assert.deepEqual(pngSize(png), [size, size]);
    const pixel = decodePng(png);
    const last = size - 1;
    // Cobalt and silver facets stay distinct on either side of the copper crease.
    assert.deepEqual(pixel(0, 0), [16, 47, 196, 255]);
    assert.deepEqual(pixel(last, last), [125, 139, 156, 255]);
    assert.deepEqual(pixel(size / 2, size / 2 - 1), [232, 168, 124, 255]);
  }
});

test("legacy and storefront icons match", () => {
  const icons = ["mask-icon.svg", "apple-touch-icon.png", "favicon-16.png", "favicon-32.png",
    "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
  for (const icon of icons) {
    assert.deepEqual(readFileSync(join(site, "media/glass", icon)), readFileSync(join(site, icon)), icon);
  }
});

test("each storefront page uses compact and reverse wordmarks with a separate tab icon", () => {
  for (const file of walk(site).filter(name => name.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    if (!html.includes("data-liquid")) continue;
    assert.match(html, /<link rel="icon" href="\/favicon\.svg"/, file);
    for (const [tag, logo] of [["header", "logo-small"], ["footer", "logo-light"]]) {
      const section = html.split(`<${tag} `)[1]?.split(`</${tag}>`)[0];
      const size = tag === "header" ? 'width="120" height="28"' : 'width="171" height="40"';
      assert.ok(section?.includes(`src="/brand/${logo}.svg" ${size}`), file);
    }
  }
});

test("wordmarks carry the square mark with one copper crease", () => {
  for (const [name, text] of [["logo-small", "#071332"], ["logo", "#071332"], ["logo-light", "#FAFCFF"]]) {
    const svg = readFileSync(join(site, "brand", name + ".svg"), "utf8");
    const fills = [...svg.matchAll(/fill="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(fills, ["#102FC4", "#C9784A", "#C5CFDA", text], name);
  }
});

test("wordmarks have safe display dimensions without any stylesheet", () => {
  for (const [name, width, height] of [["logo-small", 120, 28], ["logo-light", 171, 40], ["logo", 273, 64]]) {
    const svg = readFileSync(join(site, "brand", name + ".svg"), "utf8");
    const rootTag = svg.match(/<svg\b[^>]*>/)[0];
    assert.ok(rootTag.includes(`width="${width}" height="${height}"`), name);
    const [, w, h] = rootTag.match(/viewBox="0 0 (\d+) (\d+)"/);
    assert.ok(Math.abs(width - height * w / h) < 1, name);
    assert.doesNotMatch(svg, /<script|<image|<text\b|<foreignObject|\bhref=|url\((?!#)/i, name);
  }
});
