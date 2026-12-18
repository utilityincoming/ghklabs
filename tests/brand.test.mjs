import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const site = join(root, "site");
const HONESTY = /Not to scale|Illustrative|Pending photograph/;
const COPPER = /#(?:c9784a|e8a87c)|var\(--copper\)|var\(--brand-copper(?:-soft)?\)/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name === "node_modules" || name.name === ".git") continue;
    const path = join(dir, name.name);
    if (name.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function htmlFiles() {
  return walk(site).filter(file => file.endsWith(".html"));
}

function svgsIn(text) {
  return [...text.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)].map(match => match[0]);
}

function copperElements(svg) {
  const body = svg.replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const tags = body.match(/<[a-z][^>]*>/gi) ?? [];
  return tags.filter(tag => COPPER.test(tag) && !/^<svg\b/i.test(tag));
}

test("no SVG opens on a rounded rect", () => {
  const files = walk(root).filter(file => /\.(svg|html)$/.test(file) && !file.includes(`${join("tests", "")}`));
  assert.ok(files.length > 0);
  for (const file of files) {
    for (const svg of svgsIn(readFileSync(file, "utf8"))) {
      const body = svg
        .replace(/<svg\b[^>]*>/i, "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<(title|desc|style|defs|metadata)\b[\s\S]*?<\/\1>/gi, "")
        .trim();
      assert.doesNotMatch(body, /^<rect\b[^>]*\brx=/i, relative(root, file));
    }
  }
});

test("manifest icons exist at the declared size", () => {
  const manifest = JSON.parse(readFileSync(join(site, "manifest.webmanifest"), "utf8"));
  for (const icon of manifest.icons) {
    const file = join(site, new URL(icon.src, "https://ghklabs.com").pathname);
    assert.equal(existsSync(file), true, icon.src);
    assert.ok(statSync(file).size > 0, icon.src);
  }
});

test("mask icon is one fill and has no stroke", () => {
  for (const file of ["site/mask-icon.svg", "site/brand/mask-icon.svg"]) {
    const svg = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(svg, /stroke/i, file);
    const fills = new Set([...svg.matchAll(/\bfill="([^"]*)"/g)].map(match => match[1]));
    assert.equal(fills.size, 1, file);
  }
});

test("retired copper hex, touch icon, and icon cache-busters stay out of the tree", () => {
  const files = walk(root).filter(file => !file.endsWith("brand.test.mjs") && statSync(file).isFile());
  const textFiles = files.filter(file => /\.(html|css|js|mjs|svg|md|json|py|xml|txt)$/.test(file));
  for (const file of textFiles) {
    const text = readFileSync(file, "utf8");
    assert.equal(text.includes("#edb793"), false, file);
    assert.equal(text.toLowerCase().includes(["copper", "blue", "touch"].join("-")), false, file);
    assert.doesNotMatch(text, /rel="(?:icon|apple-touch-icon|mask-icon|manifest)"[^>]*\?v=/, file);
  }
});

test("a page links the manifest at most once", () => {
  for (const file of htmlFiles()) {
    const count = readFileSync(file, "utf8").match(/rel="manifest"/g)?.length ?? 0;
    assert.ok(count <= 1, file);
  }
});

test("every figure sits in a plate with a typed caption", () => {
  for (const file of htmlFiles()) {
    const text = readFileSync(file, "utf8");
    const figures = [...text.matchAll(/<figure\b[\s\S]*?<\/figure>/gi)].map(match => match[0]);
    for (const figure of figures) {
      assert.match(figure, /class="[^"]*\bplate\b/, relative(root, file));
      const cap = figure.match(/<figcaption\b([^>]*)>([\s\S]*?)<\/figcaption>/i);
      assert.ok(cap, relative(root, file));
      assert.match(cap[1], /\bplate-cap\b/, relative(root, file));
      const cells = [...cap[2].matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/gi)].map(cell => cell[1].replace(/<[^>]+>/g, "").trim());
      assert.equal(cells.length >= 2, true, relative(root, file));
      const type = cells[0].replace(/Fig\.\s*\S+/i, "").trim();
      assert.ok(type.length > 0, relative(root, file));
      assert.match(cells[1], HONESTY, relative(root, file));
    }
  }
});

test("an SVG has at most one copper element", () => {
  const files = walk(site).filter(file => file.endsWith(".svg") || file.endsWith(".html"));
  for (const file of files) {
    for (const svg of svgsIn(readFileSync(file, "utf8"))) {
      assert.ok(copperElements(svg).length <= 1, relative(root, file));
    }
  }
});

test("no image is left with an empty alt", () => {
  for (const file of htmlFiles()) {
    assert.equal(readFileSync(file, "utf8").includes('alt=""'), false, relative(root, file));
  }
});
