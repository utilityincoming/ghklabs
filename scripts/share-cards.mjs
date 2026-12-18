// Writes the committed 1200×630 share cards. Not a site build step.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "share-cards.py");
const run = spawnSync("python3", [script], { stdio: "inherit" });
process.exit(run.status ?? 1);
