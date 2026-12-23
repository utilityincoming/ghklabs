import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const read = (file) => readFileSync("site/" + file, "utf8");
const pages = new Map();
for (const file of readdirSync("site", { recursive: true })) {
  if (!file.endsWith(".html")) continue;
  const html = read(file);
  if (!html.includes("data-liquid")) continue;
  pages.set(file === "index.html" ? "/" : "/" + file.slice(0, -5), html);
}
const origin = "https://ghklabs.com";
const mainPages = [
  "/",
  "/shop",
  "/shop/serum",
  "/shop/powder",
  "/materials",
  "/quality",
  "/science",
  "/launch",
  "/about",
  "/cart",
];

test("storefront pages have distinct share cards, canonical links and local assets", () => {
  const cards = new Set();
  for (const route of mainPages) {
    const html = pages.get(route);
    assert.ok(html, route);
    assert.ok(html.includes(`rel="canonical" href="${origin}${route}"`), route);
    const image = html.match(/property="og:image" content="([^"]+)"/)?.[1];
    assert.ok(image?.startsWith(origin + "/media/"), route);
    assert.ok(html.includes(`name="twitter:image" content="${image}"`), route);
    assert.ok(existsSync("site" + new URL(image).pathname), image);
    cards.add(image);
  }
  assert.equal(cards.size, mainPages.length);
  for (const [route, html] of pages) {
    for (const [, path] of html.matchAll(
      /(?:href|src)="(\/[^"]+\.(?:svg|js|jpg|png|webp|css|woff2|webmanifest))(?:\?rev=[a-f0-9]+)?"/g,
    )) {
      if (path.startsWith("/_vercel/")) continue;
      assert.ok(
        existsSync(path.startsWith("/site/") ? path.slice(1) : "site" + path),
        route + " " + path,
      );
    }
  }
});

test("storefront links, fragment targets and accessible control references resolve", () => {
  for (const [route, html] of pages) {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(ids.length, new Set(ids).size, "Duplicate id on " + route);
    for (const [, id] of html.matchAll(/aria-controls="([^"]+)"/g)) {
      assert.ok(ids.includes(id), route + " controls " + id);
    }
    for (const [, href] of html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)) {
      assert.ok(
        href && href !== "#" && !href.startsWith("mailto:?"),
        route + " empty link",
      );
      const { pathname, hash, origin: host } = new URL(href, origin + route);
      if (host !== origin || pathname.startsWith("/coa/")) continue;
      const aliases = { "/raw": "/shop/powder", "/alerts": "/cart" };
      const target = pages.get(aliases[pathname] ?? pathname);
      assert.ok(target, route + " links to " + href);
      if (hash)
        assert.ok(
          target.includes(`id="${hash.slice(1)}"`),
          route + " links to missing " + href,
        );
    }
  }
});

test("ordering alerts keep native form submission and explicit choices", () => {
  for (const route of ["/shop/serum", "/shop/powder", "/cart"]) {
    const form = pages.get(route).match(/<form class="order".*?<\/form>/s)?.[0];
    assert.match(form, /action="\/api\/notify" method="post"/);
    assert.match(form, /type="email" required/);
    assert.match(form, /role="status"/);
  }
  const cart = pages.get("/cart");
  const options = [...cart.matchAll(/<option value="([^"]*)"/g)];
  assert.deepEqual(
    options.map((match) => match[1]),
    ["", "P1", "R1", "R2"],
  );
  assert.doesNotMatch(cart, /<option value="[^"]+"[^>]* selected/);
});

test("bag starts hidden and launch alerts have a separate entry point", () => {
  const { rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.ok(rewrites.some(route => route.source === "/alerts" && route.destination === "/site/cart"));
  for (const [route, html] of pages) {
    const basket = html.match(/<a [^>]*href="\/cart"[^>]*>/g);
    assert.equal(basket?.length, 1, route);
    assert.match(basket[0], /\shidden\b/, route);
    assert.match(html, /<footer [\s\S]*href="\/alerts" data-alert>Get updates/, route);
  }
  assert.match(pages.get("/cart"), /<h1>Launch <em>alerts\.<\/em><\/h1>/);
  assert.match(pages.get("/launch"), /href="\/alerts\?item=P1"/);
});
