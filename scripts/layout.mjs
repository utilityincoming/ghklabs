// Generate checked-in markup so navigation, policies and product links survive without JS.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { strict as assert } from "node:assert";

const layout = runInNewContext(
  readFileSync("site/layout.js", "utf8") + "\nlayout",
);
// The CDN caches CSS independently of HTML. Keep each shell paired with its styles.
const revisions = new Map(["facets.css", "frame.css", "production.css", "notebook.css", "products.css", "ui.js"].map(name => {
  const path = `/media/glass/${name}`;
  const revision = createHash("sha256")
    .update(readFileSync("site" + path))
    .digest("hex")
    .slice(0, 12);
  return [path, revision];
}));

// The homepage dialog uses the same accessible, static cards as the Shop.
const cards = readFileSync("site/shop.html", "utf8").match(/<div class="format-cards">[\s\S]*?<\/div>\n(?=<\/section>)/);
assert(cards, "Missing Shop comparison");

for (const file of readdirSync("site", { recursive: true })) {
  if (!file.endsWith(".html")) continue;
  const original = readFileSync("site/" + file, "utf8");
  if (!original.includes("data-liquid")) continue;
  const route = original.match(/data-route="([^"]+)"/)[1];
  let html = original;
  if (file === "index.html") {
    const comparison = /<template id="comparison">[\s\S]*?<\/template>/;
    assert.match(html, comparison);
    html = html.replace(comparison, `<template id="comparison">\n${cards[0]}</template>`);
  }
  for (const [path, revision] of revisions) {
    // Home and serum use the notebook sheet in place of the glass stack.
    const notebook = route === "/" || route === "/shop/serum";
    if (path.endsWith("/notebook.css") && !notebook) continue;
    if (/\/(facets|production|products)\.css$/.test(path) && notebook) continue;
    if (path.endsWith("/facets.css") && route === "/cart") continue;
    if (path.endsWith("/products.css") && !route.startsWith("/shop/")) continue;
    const attr = path.endsWith(".js") ? "src" : "href";
    const style = new RegExp(`${attr}="${path.replace(".", "\\.")}(?:\\?rev=[a-f0-9]+)?"`);
    assert.match(html, style, "Missing " + path + " in " + file);
    html = html.replace(style, `${attr}="${path}?rev=${revision}"`);
  }
  for (const [tag, body] of Object.entries(layout(route))) {
    const pattern = new RegExp(
      "(<" + tag + " [^>]*data-site-" + tag + "[^>]*>)[\\s\\S]*?</" + tag + ">",
      "g",
    );
    assert.equal(html.match(pattern)?.length, 1, file);
    html = html.replace(
      pattern,
      (_, start) => start + "\n" + body + "\n</" + tag + ">",
    );
  }
  if (original !== html) {
    assert(
      process.argv.includes("--write"),
      "Stale layout in " + file + ". Run node scripts/layout.mjs --write",
    );
    writeFileSync("site/" + file, html);
  }
}

// Vercel resolves unknown paths with the static 404 at the project root.
const missing = readFileSync("site/404.html", "utf8");
if (process.argv.includes("--write")) writeFileSync("404.html", missing);
else
  assert.equal(
    readFileSync("404.html", "utf8"),
    missing,
    "Regenerate 404.html with node scripts/layout.mjs --write",
  );
