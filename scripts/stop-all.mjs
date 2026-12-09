#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = new Set(process.argv.slice(2));
const keepDb = args.has("--keep-db");

const DB_PORT = Number(process.env.EDUTRACK_REBUILD_DB_PORT || 3306);
const PHP_PORT = 8085;
const FACE_PORT = 8000;
const NEXT_PORT = Number(process.env.PORT || 3001);

const SERVICES = [
  { label: "nextjs", name: "Next.js (EduTrack App)", port: NEXT_PORT },
  { label: "face-api", name: "Face Recognition Service", port: FACE_PORT },
  { label: "php-api", name: "PHP API Server", port: PHP_PORT },
  ...(keepDb ? [] : [{ label: "mariadb", name: "MariaDB", port: DB_PORT }]),
];

function log(tag, message) {
  console.log(`[${tag}] ${message}`);
}

function isPortOpen(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(500);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function waitForPortClosed(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isPortOpen(port))) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return !(await isPortOpen(port));
}

function getListeningPids(port) {
  if (process.platform === "win32") {
    const ps =
      `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ` +
      `Select-Object -ExpandProperty OwningProcess -Unique`;
    const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
    if (res.status !== 0 || !res.stdout) return [];
    return res.stdout
      .split(/\r?\n/)
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
  }

  const res = spawnSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" });
  if (res.status !== 0 || !res.stdout) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
}

function gracefulMariaDbShutdown() {
  const mysqladmin =
    process.platform === "win32" && fs.existsSync("C:\\xampp\\mysql\\bin\\mysqladmin.exe")
      ? "C:\\xampp\\mysql\\bin\\mysqladmin.exe"
      : "mysqladmin";
  const dbUser = process.env.EDUTRACK_REBUILD_DB_USER || "root";
  const dbPassword = process.env.EDUTRACK_REBUILD_DB_PASSWORD || "";
  const adminArgs = [`--host=127.0.0.1`, `--port=${DB_PORT}`, `--user=${dbUser}`];
  if (dbPassword) adminArgs.push(`--password=${dbPassword}`);
  adminArgs.push("shutdown");
  const res = spawnSync(mysqladmin, adminArgs, { stdio: "ignore", timeout: 5000 });
  return res.status === 0;
}

function killPid(pid) {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // Already exited
    }
  }
}

export async function stopAllServices() {
  console.log("==================================================");
  console.log("  EduTrack Atlas — Stopping All Services");
  console.log("==================================================");

  let stoppedCount = 0;

  for (const svc of SERVICES) {
    const pids = getListeningPids(svc.port);
    if (pids.length === 0) {
      log(svc.label, `Not running (port ${svc.port} is free).`);
      continue;
    }

    if (svc.label === "mariadb") {
      log(svc.label, `Shutting down MariaDB cleanly on port ${svc.port} (PID ${pids.join(", ")})...`);
      gracefulMariaDbShutdown();
      if (await waitForPortClosed(svc.port, 5000)) {
        log(svc.label, `Stopped (port ${svc.port} is now free).`);
        stoppedCount++;
        continue;
      }
    }

    log(svc.label, `Stopping ${svc.name} on port ${svc.port} (PID ${pids.join(", ")})...`);
    for (const pid of pids) {
      killPid(pid);
    }

    const closed = await waitForPortClosed(svc.port, 6000);
    if (closed) {
      log(svc.label, `Stopped (port ${svc.port} is now free).`);
      stoppedCount++;
    } else {
      log(svc.label, `Warning: port ${svc.port} is still open.`);
    }
  }

  console.log("--------------------------------------------------");
  if (stoppedCount === 0) {
    console.log("  No running EduTrack services were found.");
  } else {
    console.log(`  Stopped ${stoppedCount} service(s).`);
  }
  console.log("--------------------------------------------------");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  stopAllServices().catch((err) => {
    console.error("[edutrack-stop] Fatal error:", err);
    process.exit(1);
  });
}
