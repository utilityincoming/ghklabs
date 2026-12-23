// Keep the existing offline regeneration command. No renderer is needed at runtime.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./icons.py", import.meta.url));
const run = spawnSync("python3", [script], { stdio: "inherit" });
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
