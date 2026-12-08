#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const isDev = args.has("--dev");
const skipBuild = args.has("--no-build");
const dryCheck = args.has("--check");

const DB_PORT = Number(process.env.EDUTRACK_REBUILD_DB_PORT || 3306);
const PHP_PORT = 8085;
const FACE_PORT = 8000;
const NEXT_PORT = 3001;

const children = [];
let shuttingDown = false;

function log(tag, message) {
  console.log(`[${tag}] ${message}`);
}

function findBinary(name, envOverride, xamppPath) {
  if (envOverride && fs.existsSync(envOverride)) return envOverride;
  if (process.platform === "win32" && xamppPath && fs.existsSync(xamppPath)) return xamppPath;
  return name;
}

function isPortOpen(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(800);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function waitForPort(port, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  log(label, `Timed out waiting for port ${port} after ${timeoutMs / 1000}s.`);
  return false;
}

function readFaceApiKey() {
  if (process.env.EDUTRACK_COMPREFACE_API_KEY) {
    return process.env.EDUTRACK_COMPREFACE_API_KEY.trim();
  }
  const configPath = path.join(rootDir, "backend", "attendance_local_config.php");
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, "utf8");
    const match = raw.match(/'compreface_api_key'\s*=>\s*'([^']*)'/);
    if (match && match[1]) return match[1].trim();
  }
  return "";
}

function spawnService(label, command, cmdArgs, options = {}) {
  const child = spawn(command, cmdArgs, {
    cwd: options.cwd || rootDir,
    env: { ...process.env, ...(options.env || {}) },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    shell: options.shell || false,
  });

  const prefixStream = (stream, isErr) => {
    let buffer = "";
    stream.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        if (isErr && !options.quietStderr) {
          console.error(`[${label}] ${line}`);
        } else if (!options.quietStdout) {
          console.log(`[${label}] ${line}`);
        }
      }
    });
  };

  if (child.stdout) prefixStream(child.stdout, false);
  if (child.stderr) prefixStream(child.stderr, true);

  child.on("error", (err) => {
    log(label, `Failed to start (${command}): ${err.message}`);
  });
  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0 && code !== null) {
      log(label, `Exited unexpectedly with code ${code}.`);
    }
  });

  children.push({ label, child });
  return child;
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("\n[edutrack-start] Stopping services started by this launcher...");
  for (const { child } of children) {
    if (!child.pid) continue;
    try {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      // Ignore already exited processes
    }
  }
  process.exit(exitCode);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

function runSyncOrExit(label, command, cmdArgs, options = {}) {
  log(label, `Running: ${command} ${cmdArgs.join(" ")}`);
  const res = spawnSync(command, cmdArgs, {
    cwd: options.cwd || rootDir,
    stdio: "inherit",
    shell: options.shell || false,
  });
  if (res.status !== 0) {
    log(label, `Command failed with exit code ${res.status}.`);
    shutdown(res.status || 1);
  }
}

async function ensureDependencies() {
  const nextBin = path.join(
    rootDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next",
  );
  if (!fs.existsSync(nextBin)) {
    log("setup", "node_modules not found. Running npm install...");
    runSyncOrExit("setup", "npm", ["install"], { shell: process.platform === "win32" });
  }
  // Ensure Git hooks are registered for auto DB sync
  spawnSync(process.execPath, [path.join(rootDir, "scripts", "db-sync.mjs"), "setup-hooks"], {
    cwd: rootDir,
    stdio: "inherit",
  });
}

async function startMariaDB() {
  if (await isPortOpen(DB_PORT)) {
    log("mariadb", `Already running on 127.0.0.1:${DB_PORT}.`);
    return true;
  }
  const mysqld = findBinary("mysqld", process.env.EDUTRACK_MYSQLD_BIN, "C:\\xampp\\mysql\\bin\\mysqld.exe");
  const myIni = "C:\\xampp\\mysql\\bin\\my.ini";
  const dbArgs =
    process.platform === "win32" && fs.existsSync(myIni)
      ? [`--defaults-file=${myIni}`, "--standalone"]
      : [];

  log("mariadb", `Starting MariaDB on port ${DB_PORT}...`);
  spawnService("mariadb", mysqld, dbArgs, { quietStdout: true, quietStderr: true });
  const ready = await waitForPort(DB_PORT, "mariadb", 20000);
  if (ready) log("mariadb", `Ready on 127.0.0.1:${DB_PORT}.`);
  return ready;
}

function syncDatabase() {
  log("db-sync", "Checking database snapshot (database/edutrack_db.sql)...");
  const res = spawnSync(
    process.execPath,
    [path.join(rootDir, "scripts", "db-sync.mjs"), "import", "--if-changed"],
    { cwd: rootDir, stdio: "inherit" },
  );
  if (res.status !== 0) {
    log("db-sync", "Warning: database sync reported an error. Check MariaDB settings.");
  }
}

async function startPhpApi() {
  if (await isPortOpen(PHP_PORT)) {
    log("php-api", `Already running on http://127.0.0.1:${PHP_PORT}.`);
    return true;
  }
  const php = findBinary("php", process.env.EDUTRACK_PHP_BIN, "C:\\xampp\\php\\php.exe");
  log("php-api", `Starting PHP API server on http://127.0.0.1:${PHP_PORT}...`);
  spawnService("php-api", php, [
    "-d", "post_max_size=45M",
    "-d", "upload_max_filesize=10M",
    "-d", "upload_tmp_dir=",
    "-d", "display_errors=Off",
    "-d", "display_startup_errors=Off",
    "-S", `127.0.0.1:${PHP_PORT}`,
    "-t", "backend/public",
  ]);
  const ready = await waitForPort(PHP_PORT, "php-api", 10000);
  if (ready) log("php-api", `Ready on http://127.0.0.1:${PHP_PORT}.`);
  return ready;
}

async function startFaceService() {
  if (await isPortOpen(FACE_PORT)) {
    log("face-api", `Already running on http://127.0.0.1:${FACE_PORT}.`);
    return true;
  }

  const python = process.env.EDUTRACK_PYTHON_BIN || "python";
  const reqFile = path.join(rootDir, "backend", "face_service", "requirements.txt");

  // Verify required Python packages are installed; install automatically if missing
  const check = spawnSync(
    python,
    ["-c", "import fastapi, uvicorn, cv2, numpy, multipart"],
    { stdio: "ignore" },
  );
  if (check.error) {
    log("face-api", "Python not found in PATH — skipping local face service (other EduTrack features will still work).");
    return false;
  }
  if (check.status !== 0 && fs.existsSync(reqFile)) {
    log("face-api", "Installing Python dependencies for local face service...");
    const install = spawnSync(python, ["-m", "pip", "install", "-r", reqFile], {
      cwd: rootDir,
      stdio: "inherit",
    });
    if (install.status !== 0) {
      log("face-api", "Warning: pip install failed — skipping local face service.");
      return false;
    }
  }

  const apiKey = readFaceApiKey();
  log("face-api", `Starting local face recognition server on http://127.0.0.1:${FACE_PORT}...`);
  spawnService(
    "face-api",
    python,
    ["-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", String(FACE_PORT)],
    {
      cwd: path.join(rootDir, "backend", "face_service"),
      env: apiKey ? { EDUTRACK_COMPREFACE_API_KEY: apiKey } : {},
    },
  );
  const ready = await waitForPort(FACE_PORT, "face-api", 15000);
  if (ready) log("face-api", `Ready on http://127.0.0.1:${FACE_PORT}.`);
  return ready;
}

async function startNextJs() {
  if (await isPortOpen(NEXT_PORT)) {
    log("nextjs", `Already running on http://localhost:${NEXT_PORT}.`);
    return true;
  }

  const buildIdPath = path.join(rootDir, ".next", "BUILD_ID");
  if (!isDev && !skipBuild && !fs.existsSync(buildIdPath)) {
    log("nextjs", "No production build found (.next). Building EduTrack Atlas...");
    runSyncOrExit("nextjs", "npm", ["run", "build"], { shell: process.platform === "win32" });
  }

  const nextBin = path.join(
    rootDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next",
  );
  const mode = isDev ? "dev" : "start";
  log("nextjs", `Starting Next.js (${mode}) on http://localhost:${NEXT_PORT}...`);
  spawnService("nextjs", nextBin, [mode, "--port", String(NEXT_PORT)], {
    shell: process.platform === "win32",
  });
  const ready = await waitForPort(NEXT_PORT, "nextjs", 30000);
  if (ready) log("nextjs", `Ready on http://localhost:${NEXT_PORT}.`);
  return ready;
}

async function main() {
  console.log("==================================================");
  console.log("  EduTrack Atlas — All-in-One Launcher");
  console.log("==================================================");

  await ensureDependencies();

  const dbOk = await startMariaDB();
  if (dbOk) syncDatabase();

  const phpOk = await startPhpApi();
  const faceOk = await startFaceService();
  const nextOk = await startNextJs();

  console.log("--------------------------------------------------");
  console.log(`  EduTrack App : http://localhost:${NEXT_PORT}  (${nextOk ? "OK" : "CHECK LOGS"})`);
  console.log(`  PHP API      : http://127.0.0.1:${PHP_PORT}  (${phpOk ? "OK" : "CHECK LOGS"})`);
  console.log(`  MariaDB      : 127.0.0.1:${DB_PORT}          (${dbOk ? "OK" : "CHECK LOGS"})`);
  console.log(`  Face Service : http://127.0.0.1:${FACE_PORT}  (${faceOk ? "OK" : "OPTIONAL / SKIPPED"})`);
  console.log("--------------------------------------------------");

  if (dryCheck || children.length === 0) {
    if (children.length === 0) {
      log("edutrack-start", "All services were already running.");
    }
    process.exit(0);
  }

  console.log("Press Ctrl+C to stop all services started by this window.\n");
  // Keep process alive until Ctrl+C
  setInterval(() => {}, 60 * 60 * 1000);
}

main().catch((err) => {
  console.error("[edutrack-start] Fatal error:", err);
  shutdown(1);
});
