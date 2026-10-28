// Starts the auth server + Vite, opens the browser, and tears everything
// down when this window is closed (or Ctrl+C is pressed).
import { spawn, execSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const APP_URL = "http://127.0.0.1:5173";

const children = [];

function start(name, args, cwd) {
  const child = spawn(process.execPath, args, { cwd, stdio: "inherit" });
  child.on("exit", (code) => {
    console.log(`[${name}] exited (${code})`);
    shutdown();
  });
  children.push(child);
}

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    try {
      execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
    } catch {
      // already gone
    }
  }
  process.exit(0);
}

// SIGHUP fires on Windows when the console window is closed.
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  process.on(sig, shutdown);
}
process.on("exit", shutdown);

function waitForPort(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.connect(port, host);
      socket.once("connect", () => {
        socket.end();
        resolve();
      });
      socket.once("error", () => setTimeout(attempt, 300));
    };
    attempt();
  });
}

start("server", ["server.js"], path.join(root, "server"));
start(
  "vite",
  [
    path.join(root, "node_modules", "vite", "bin", "vite.js"),
    "--host", "127.0.0.1",
    "--port", "5173",
    "--strictPort",
  ],
  root
);

await Promise.all([waitForPort(3001), waitForPort(5173)]);
spawn("cmd", ["/c", "start", "", APP_URL], { stdio: "ignore", detached: true }).unref();

console.log("\n  Vinyl Player is running at " + APP_URL);
console.log("  Close this window to stop everything.\n");
