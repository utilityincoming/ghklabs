// Check the lot register before a release: schema, certificate hashes, and that
// the ledger only grew compared with a base git ref. See docs/lot-release-runbook.md.
//
//   node scripts/lot-check.mjs                 # compare with origin/main
//   node scripts/lot-check.mjs --base HEAD~1   # compare with another ref
//   node scripts/lot-check.mjs --hash site/coa/file.pdf
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateRegister } from "../site/lots.js";

export function hashFile(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

const key = lot => `${lot.product}:${lot.lotCode}`;
const files = lot => [{ path: lot.coa.path, sha256: lot.coa.sha256 }, ...(lot.coa.history ?? [])];

/** Pure comparison: every lot and every recorded file in base is still in next. */
export function appendOnly(base, next) {
  const errors = [];
  const nextLots = new Map(next.map(lot => [key(lot), lot]));
  for (const old of base) {
    const lot = nextLots.get(key(old));
    if (!lot) {
      errors.push(`${key(old)}: lot was removed. Lots stay listed; recall it instead.`);
      continue;
    }
    if (old.status === "recalled" && lot.status !== "recalled") errors.push(`${key(old)}: a recall cannot be undone in place.`);
    const recorded = new Map(files(lot).map(file => [file.path, file.sha256]));
    for (const file of files(old)) {
      if (!recorded.has(file.path)) errors.push(`${key(old)}: ${file.path} left the ledger. Move a replaced file into coa.history.`);
      else if (recorded.get(file.path) !== file.sha256) errors.push(`${key(old)}: the hash recorded for ${file.path} changed. A new file needs a new path.`);
    }
  }
  return errors;
}

/** Check the register under root/site against base register text (or null). */
export function checkRegister({ root, baseText = null, today }) {
  const site = join(root, "site");
  const { lots, errors } = validateRegister(JSON.parse(readFileSync(join(site, "lots.json"), "utf8")), { today });
  if (errors.length) return { lots, errors };

  const referenced = new Set();
  for (const lot of lots) {
    for (const [n, file] of files(lot).entries()) {
      referenced.add(file.path);
      const disk = join(site, file.path);
      if (!existsSync(disk)) {
        // Replaced files may be withdrawn; the current certificate must be served.
        if (n === 0) errors.push(`${key(lot)}: ${file.path} is missing from site/coa/.`);
        continue;
      }
      const actual = hashFile(disk);
      if (actual !== file.sha256) errors.push(`${key(lot)}: ${file.path} hashes to ${actual}, not the recorded ${file.sha256}.`);
    }
  }
  const coaDir = join(site, "coa");
  if (existsSync(coaDir)) {
    for (const name of readdirSync(coaDir)) {
      if (!referenced.has("/coa/" + name)) errors.push(`site/coa/${name} is not recorded in lots.json.`);
    }
  }
  if (baseText !== null) {
    const base = validateRegister(JSON.parse(baseText), { today: "9999-12-31" });
    if (base.errors.length) errors.push("Base register is invalid; append-only check skipped.");
    else errors.push(...appendOnly(base.lots, lots));
  }
  return { lots, errors };
}

function baseRegister(root, ref) {
  try {
    return execFileSync("git", ["show", `${ref}:site/lots.json`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const args = process.argv.slice(2);
  const hashAt = args.indexOf("--hash");
  if (hashAt >= 0) {
    if (!args[hashAt + 1]) throw new Error("Usage: --hash <file>");
    console.log(hashFile(resolve(args[hashAt + 1])));
    process.exit(0);
  }
  const baseAt = args.indexOf("--base");
  const ref = baseAt >= 0 ? args[baseAt + 1] : "origin/main";
  const baseText = baseRegister(root, ref);
  if (baseText === null) console.warn(`No site/lots.json at ${ref}; append-only check skipped.`);
  const { lots, errors } = checkRegister({ root, baseText, today: new Date().toISOString().slice(0, 10) });
  if (errors.length) {
    for (const error of errors) console.error("✗ " + error);
    process.exit(1);
  }
  console.log(`✓ Lot register valid: ${lots.length} ${lots.length === 1 ? "lot" : "lots"}, every certificate matches its hash${baseText === null ? "" : `, append-only against ${ref}`}.`);
}
