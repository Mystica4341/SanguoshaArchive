import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

console.log("Starting Sanguosha Archive Web + TQS Game WebSocket Server...\n");

const web = spawn(npmCmd, ["run", "dev"], {
  stdio: "inherit",
  env: { ...process.env },
  shell: isWin,
});

const server = spawn(npmCmd, ["run", "game:server"], {
  stdio: "inherit",
  env: { ...process.env },
  shell: isWin,
});

function shutdown(signal) {
  try {
    web.kill(signal);
  } catch {
    // ignore
  }
  try {
    server.kill(signal);
  } catch {
    // ignore
  }
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

web.on("exit", (code) => {
  if (code && code !== 0) {
    console.error(`[web] exited with code ${code}`);
  }
  shutdown("SIGTERM");
});

server.on("exit", (code) => {
  if (code && code !== 0) {
    console.error(`[game-server] exited with code ${code}`);
  }
  shutdown("SIGTERM");
});
