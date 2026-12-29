import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pages, renderDiscovery } from "../scripts/discovery.mjs";

const read = p => readFileSync("site/" + p, "utf8");
const origin = "https://ghklabs.com";
const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);

test("sitemap URLs resolve to distinct, indexable pages with matching social and canonical URLs", () => {
  assert.ok(read("robots.txt").includes("Sitemap: " + origin + "/sitemap.xml"));
  assert.equal(urls.length, new Set(urls).size);
  for (const slug of pages) assert.ok(urls.includes(origin + "/" + (slug === "index" ? "" : slug)));
  for (const url of urls) {
    const { pathname } = new URL(url);
    assert.equal(url, origin + pathname);
    assert.doesNotMatch(pathname, /^\/(site\/|cart$|alerts$|thank-you$|404$)|\.html$/);
    const page = read((pathname.slice(1) || "index") + ".html");
    assert.deepEqual([...page.matchAll(/rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [url]);
    assert.ok(page.includes('property="og:url" content="' + url + '"'), pathname);
    assert.doesNotMatch(page, /name="robots"[^>]*noindex/i);
    assert.match(page, /<meta name="description" content="[^"]+"/);
  }
});

test("discovery data stays synchronized with the site and does not imply an offer", () => {
  for (const slug of pages) {
    const html = read(slug + ".html");
    assert.equal(renderDiscovery(html, slug), html);
    const records = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/g)]
      .map(m => JSON.parse(m[1]));
    const graph = records.find(r => r["@graph"])["@graph"];
    const page = graph.at(-1);
    assert.equal(page.publisher["@id"], records.find(r => r["@type"] === "Organization")["@id"]);
    assert.ok(html.includes('<title>' + page.name + '</title>'));
    assert.ok(html.includes('property="og:title" content="' + page.name + '"'));
    assert.ok(html.includes('name="twitter:description" content="' + page.description + '"'));
    assert.doesNotMatch(JSON.stringify(graph), /"Offer"|"Product"|"AggregateRating"/);
    if (slug === "index") assert.equal(graph[0]["@id"], page.isPartOf["@id"]);
    else assert.equal(page.breadcrumb.itemListElement.at(-1).item, page.url);
    if (!page.mainEntity) continue;
    const list = page.mainEntity;
    assert.equal(list.numberOfItems, list.itemListElement.length);
    for (const [i, item] of list.itemListElement.entries()) {
      assert.equal(item.position, i + 1);
      const link = new URL(item.url);
      assert.ok(urls.includes(link.origin + link.pathname));
      if (link.hash) assert.ok(html.includes('id="' + link.hash.slice(1) + '"'));
    }
  }
});
