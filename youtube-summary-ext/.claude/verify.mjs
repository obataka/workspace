// verify gate shared by verify.ps1 / verify.sh (single implementation, see coding.md 9-3).
// Why a node script: the wrappers stay one line each, so the checks for Windows and Mac are less likely to drift apart.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * manifest.json が存在し、JSON として読めることを検証する。
 * @returns {boolean} 読めれば true
 */
function checkManifest() {
  try {
    JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
    return true;
  } catch (e) {
    console.error(`manifest.json invalid: ${e.message}`);
    return false;
  }
}

// No path argument: Node 24 treats "test/" as a module path and fails, while the
// default discovery runs every *.test.js under test/. A failing test gives a non-zero exit.
// Node exits 0 when no test file is found, which would pass without verifying anything.
// Fail unless at least one test actually ran (the summary line "ℹ tests N" or "# tests N"; anchored to the whole line so a test name containing "tests 7" is not read as the count).
const tests = spawnSync(process.execPath, ["--test"], { cwd: root, encoding: "utf8" });
const out = tests.stdout ?? "";
process.stdout.write(out);
process.stderr.write(tests.stderr ?? "");
const ran = Number(/^(?:ℹ|#) tests (\d+)\s*$/m.exec(out)?.[1] ?? 0);
if (ran === 0) console.error("verify: no tests ran (0 tests found)");
const manifestOk = checkManifest();

process.exit(tests.status === 0 && ran > 0 && manifestOk ? 0 : 1);
