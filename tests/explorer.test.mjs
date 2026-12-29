import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atoms, bonds, donors, marker, project } from "../site/explorer.js";

test("GHK heavy atoms, peptide links, imidazole ring and nitrogen donors", () => {
  assert.deepEqual(["C","N","O","Cu"].map(e=>atoms.filter(a=>a[0]===e).length), [14,6,4,1]);
  assert.deepEqual(donors, [0,4,8]);
  for (const i of donors) assert.equal(atoms[i][0],"N");
  const edges = new Set(bonds.map(([a,b])=>[a,b].sort((x,y)=>x-y).join("-")));
  assert.equal(edges.size,24);
  for (const pair of ["2-4","12-14","7-8","8-9","9-10","10-11","7-11"]) assert.ok(edges.has(pair));
  const seen = new Set([0]);
  for (const i of seen) for (const [a,b] of bonds) {
    if (a===i) seen.add(b);
    if (b===i) seen.add(a);
  }
  assert.equal(seen.size,24);
  assert.ok(!seen.has(24));
});

test("rotation preserves every 3D distance and changes the projection", () => {
  const rotated = project(.9,-.4);
  assert.notDeepEqual(project(0,0),rotated);
  for (const a of rotated) for (const b of rotated) {
    const original = Math.hypot(...atoms[a.i].slice(1).map((n,i)=>n-atoms[b.i][i+1]));
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)-original)<1e-9);
  }
});

test("wavelength cursor matches the two ends and the cited solution peak", () => {
  assert.equal(marker(400),15);
  assert.equal(marker(700),345);
  assert.ok(Math.abs(marker(606)-241.6)<1e-9);
  const html = readFileSync("site/science.html","utf8");
  assert.match(html,/cx="241.6" cy="29"/);
  assert.match(html,/min="400" max="700" value="606"/);
  assert.match(html,/Illustrative band shape/);
  assert.match(html,/class="lineart"/);
});
