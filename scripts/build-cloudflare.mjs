// Build separately for Cloudflare production without modifying the localhost workflow.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const result = spawnSync(process.execPath, ["scripts/run-framework.mjs", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, AUTOCARS_DEPLOY_TARGET: "production" },
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
