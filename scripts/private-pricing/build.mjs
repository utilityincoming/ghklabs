// Emit a standalone tool to stdout. This builder never accepts private values.
import { readFileSync } from "node:fs";
import { materials } from "../../site/material-catalog.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const book = JSON.parse(read("../../site/pricebook.json"));
const { processingRate, processingFixed, platform, maxDiscount, laterPowder } = book;
const [serum, small, large] = ["P1", "R1", "R2"].map(id => book.products.find(p => p.sku === id));
const settings = {
  processingRate, processingFixed, platform, maxDiscount,
  choices: [...materials.map(({ id, name, alias }) => ({ id, name: alias ? name + " (" + alias + ")" : name })),
    { id: "serum", name: "Finished serum" }],
  powderFloor: small.floorGM, serumFloor: serum.floorGM,
  serum: { reference: serum.floorGM, price: serum.targetPrice, low: serum.floorPrice, high: serum.ceilingPrice },
  tiers: [small, large].map(p => ({ grams: p.grams, reference: p.floorGM, channel: "Pack", low: p.floorPrice, high: p.ceilingPrice, price: p.targetPrice }))
    .concat(laterPowder.map(p => ({ grams: p.grams, channel: p.channel, price: (p.grams * p.perGram).toFixed(2) })))
};
const model = read("model.mjs").replace("export function calculate", "function calculate");
process.stdout.write(read("template.html")
  .replace("/*MODEL*/", () => model)
  .replace("/*SETTINGS*/", () => JSON.stringify(settings).replaceAll("<", "\\u003c")));
