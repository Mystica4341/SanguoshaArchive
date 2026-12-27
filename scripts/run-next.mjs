import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const [major, minor] = process.versions.node.split(".").map(Number);
const needsExperimentalRequireModule =
  (major === 22 && minor < 12) || (major === 20 && minor >= 17 && minor < 19);

const env = { ...process.env };
if (
  needsExperimentalRequireModule &&
  !(env.NODE_OPTIONS ?? "").includes("--experimental-require-module")
) {
  env.NODE_OPTIONS = [env.NODE_OPTIONS, "--experimental-require-module"]
    .filter(Boolean)
    .join(" ");
}

const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
