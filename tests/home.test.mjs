import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("site/index.html", "utf8");
const hero = html.match(/<section id="hero"[\s\S]+?<\/section>/)[0];

test("home offers the format before signup and preserves product attribution", () => {
  assert.match(hero, /class="formats"[\s\S]+<h1[\s\S]+data-hero-alert/);
  const alerts = hero.match(/<a [^>]*data-hero-alert[^>]*>/g);
  assert.equal(alerts.length, 2);
  for (const [i, format, item] of [[0, "serum", "P1"], [1, "powder", "R1"]]) {
    assert.ok(alerts[i].includes('data-format="' + format + '"'));
    assert.ok(alerts[i].includes('/alerts?item=' + item + '&amp;source=home'));
    assert.ok(alerts[i].includes('aria-describedby="alert-note"'));
    assert.ok(alerts[i].includes("preview-only"));
    assert.equal(alerts[i].includes(" hidden"), i === 1);
  }
  assert.match(hero, /id="alert-note" class="preview-only">One email when ordering opens/);
  assert.match(hero, /Never apply directly to skin/);
});

test("all three hero illustrations have paired captions and a default serum view", () => {
  const captions = hero.match(/<figcaption[^>]*>.*?<\/figcaption>/g);
  assert.equal(captions.length, 3);
  for (const caption of captions) {
    assert.match(caption, /<strong data-format="serum">[^<]+<\/strong>/);
    assert.match(caption, /<strong data-format="powder" hidden>[^<]+<\/strong>/);
    assert.match(caption, /Illustrative/);
  }
  assert.match(html, /href="\/site\/home.css"/);
  assert.ok(readFileSync("site/home.css", "utf8").includes(".specimen-grid"));
});
