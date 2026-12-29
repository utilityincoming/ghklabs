import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { strict as assert } from "node:assert";
import { materials } from "../site/material-catalog.js";

const origin = "https://ghklabs.com";
export const pages = ["index", "shop", "science", "formulators", "quality"];
const read = path => readFileSync(path, "utf8");
const organization = origin + "/#organization";
const website = origin + "/#website";

export function renderDiscovery(html, slug) {
  const home = slug === "index";
  const url = origin + "/" + (home ? "" : slug);
  assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
  const name = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/name="description" content="([^"]+)"/)[1];
  const collection = ["science", "shop", "formulators"].includes(slug);
  const page = {
    "@type": collection ? "CollectionPage" : "WebPage", "@id": url + "#webpage",
    url, name, description, inLanguage: "en", isPartOf: { "@id": website },
    publisher: { "@id": organization }
  };
  const graph = [];
  if (home) graph.push({
    "@type": "WebSite", "@id": website, name: "GHK Labs", url, publisher: { "@id": organization }
  });
  if (!home) page.breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "GHK Labs", item: origin + "/" },
      { "@type": "ListItem", position: 2, name: name.split(" · ")[0], item: url }
    ]
  };
  if (slug === "science" || slug === "formulators") {
    const studies = slug === "science";
    const entries = studies
      ? JSON.parse(read("docs/studies.json")).map(r => [r.question, "#" + r.anchor])
      : materials.map(m => [m.name, "/materials/" + m.id]);
    page.mainEntity = {
      "@type": "ItemList", name: studies ? "Evidence library" : "Copper peptide materials",
      numberOfItems: entries.length,
      itemListElement: entries.map(([label, href], index) => {
        assert.ok(html.includes('href="' + href + '"'), "Missing visible link " + href);
        return { "@type": "ListItem", position: index + 1, name: label, url: new URL(href, url).href };
      })
    };
  }
  graph.push(page);
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c");
  const tag = '  <script type="application/ld+json" id="discovery">' + json + '</script>';
  const clean = html.replace(/  <script type="application\/ld\+json" id="discovery">.*?<\/script>\n/, "");
  return clean.replace('"@type": "Organization", "name"', '"@type": "Organization", "@id": "' + organization + '", "name"')
    .replace("</head>", () => tag + "\n</head>");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const slug of pages) {
    const path = "site/" + slug + ".html";
    const html = read(path);
    const next = renderDiscovery(html, slug);
    if (next === html) continue;
    assert.ok(process.argv.includes("--write"), "Run node scripts/discovery.mjs --write for " + path);
    writeFileSync(path, next);
  }
}
