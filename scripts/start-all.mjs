#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { findMkcert } from "./https-server.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const isDev = args.has("--dev");
const skipBuild = args.has("--no-build");
const forceRebuild = args.has("--rebuild");
const dryCheck = args.has("--check");
const autoYes = args.has("--yes") || args.has("-y");

const DB_PORT = Number(process.env.EDUTRACK_REBUILD_DB_PORT || 3306);
const PHP_PORT = 8085;
const FACE_PORT = 8000;
const NEXT_PORT = Number(process.env.PORT || 3001);

const children = [];
let shuttingDown = false;

function log(tag, message) {
  console.log(`[${tag}] ${message}`);
}

function getLanIps() {
  const ips = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === "IPv4" && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return [...new Set(ips)];
}

function findBinary(name, envOverride, xamppPath) {
  if (envOverride && fs.existsSync(envOverride)) return envOverride;
  if (process.platform === "win32" && xamppPath && fs.existsSync(xamppPath)) return xamppPath;
  const whichCmd = process.platform === "win32" ? "where" : "which";
  const res = spawnSync(whichCmd, [name], { stdio: "ignore" });
  return res.status === 0 ? name : null;
}

function findPython() {
  const candidates = [];
  if (process.env.EDUTRACK_PYTHON_BIN) candidates.push(process.env.EDUTRACK_PYTHON_BIN);
  candidates.push("python", "python3");

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    const pyRoot = path.join(localAppData, "Programs", "Python");
    if (fs.existsSync(pyRoot)) {
      try {
        const dirs = fs
          .readdirSync(pyRoot)
          .filter((d) => /^Python3\d+$/i.test(d))
          .sort()
          .reverse();
        for (const dir of dirs) {
          candidates.push(path.join(pyRoot, dir, "python.exe"));
        }
      } catch {
        // Ignore unreadable directory
      }
    }
  }

  for (const bin of candidates) {
    if (!bin) continue;
    if (path.isAbsolute(bin) && !fs.existsSync(bin)) continue;
    const probe = spawnSync(bin, ["--version"], { encoding: "utf8" });
    if (probe.status === 0 && /Python\s+3\./i.test(`${probe.stdout || ""} ${probe.stderr || ""}`)) {
      return bin;
    }
  }
  return null;
}

function hasWinget() {
  if (process.platform !== "win32") return false;
  return spawnSync("where", ["winget"], { stdio: "ignore" }).status === 0;
}

async function askYesNo(question, defaultYes = true) {
  if (autoYes) {
    console.log(`${question} [auto-yes]`);
    return true;
  }
  if (!process.stdin.isTTY) {
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const suffix = defaultYes ? " (Y/n): " : " (y/N): ";
    const answer = (await rl.question(question + suffix)).trim().toLowerCase();
    if (answer === "") return defaultYes;
    return answer === "y" || answer === "yes";
  } finally {
    rl.close();
  }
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

function runSync(label, command, cmdArgs, options = {}) {
  log(label, `Running: ${command} ${cmdArgs.join(" ")}`);
  const useCmdShim = process.platform === "win32" && options.shell;
  const execBin = useCmdShim ? (process.env.ComSpec || "cmd.exe") : command;
  const execArgs = useCmdShim ? ["/d", "/c", command, ...cmdArgs] : cmdArgs;
  const res = spawnSync(execBin, execArgs, {
    cwd: options.cwd || rootDir,
    stdio: "inherit",
    shell: useCmdShim ? false : Boolean(options.shell),
  });
  return res.status === 0;
}

function getMissingPythonPackages(pythonBin) {
  const required = [
    ["fastapi", "fastapi"],
    ["uvicorn", "uvicorn"],
    ["cv2", "opencv-python"],
    ["numpy", "numpy"],
    ["multipart", "python-multipart"],
  ];
  const checkScript =
    "import importlib.util; " +
    `mods = ${JSON.stringify(required)}; ` +
    "missing = [pkg for mod, pkg in mods if importlib.util.find_spec(mod) is None]; " +
    "print(','.join(missing))";
  const res = spawnSync(pythonBin, ["-c", checkScript], { encoding: "utf8" });
  if (res.status !== 0) return null;
  const out = (res.stdout || "").trim();
  return out ? out.split(",") : [];
}

function hasWindowsFirewallRule(port) {
  if (process.platform !== "win32") return true;
  const ps =
    `Get-NetFirewallPortFilter -ErrorAction SilentlyContinue | ` +
    `Where-Object { $_.LocalPort -eq '${port}' } | ` +
    `ForEach-Object { Get-NetFirewallRule -AssociatedNetFirewallPortFilter $_ } | ` +
    `Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Allow' -and $_.Enabled -eq 'True' } | ` +
    `Select-Object -First 1 | ForEach-Object { 'OK' }`;
  const res = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
  return (res.stdout || "").includes("OK");
}

async function ensureTrustedHttpsCert() {
  const certsDir = path.join(rootDir, ".certs");
  const caMarker = path.join(certsDir, ".mkcert-ca-installed");
  let mkcert = findMkcert();

  if (!mkcert) {
    log("https", "mkcert is not installed (browsers will show a self-signed 'Not secure' warning until mkcert is installed).");
    if (hasWinget()) {
      const ok = await askYesNo(
        "Download and install mkcert via winget for a trusted HTTPS padlock?",
        true,
      );
      if (ok) {
        const installed = runSync("https", "winget", [
          "install",
          "--id",
          "FiloSottile.mkcert",
          "-e",
          "--accept-source-agreements",
          "--accept-package-agreements",
        ]);
        if (installed) {
          mkcert = findMkcert();
        }
      }
    } else if (process.platform === "darwin" && findBinary("brew", null, null)) {
      const ok = await askYesNo("Install mkcert via Homebrew for a trusted HTTPS padlock?", true);
      if (ok && runSync("https", "brew", ["install", "mkcert"])) {
        mkcert = findMkcert();
      }
    } else {
      log("https", "Tip: install mkcert (https://github.com/FiloSottile/mkcert) to remove the browser warning.");
    }
  }

  if (mkcert && !fs.existsSync(caMarker)) {
    log("https", "Installing mkcert local Certificate Authority into your OS trust store...");
    const res = spawnSync(mkcert, ["-install"], { stdio: "inherit" });
    if (res.status === 0) {
      fs.mkdirSync(certsDir, { recursive: true });
      // Remove any older OpenSSL self-signed cert so https-server.mjs generates a trusted mkcert cert
      for (const file of ["edutrack.crt", "edutrack.key", "cert-meta.json"]) {
        const p = path.join(certsDir, file);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      fs.writeFileSync(caMarker, new Date().toISOString() + "\n", "utf8");
      log("https", "Local CA trusted! Reopen your browser after startup for the clean HTTPS padlock.");
      return true;
    }
  }
  return false;
}

async function ensureWindowsFirewallRule() {
  if (process.platform !== "win32") return;
  if (hasWindowsFirewallRule(NEXT_PORT)) return;

  log("network", `Windows Firewall has no inbound allow rule for port ${NEXT_PORT} (required for phones/devices on the same Wi-Fi).`);
  const ok = await askYesNo(
    `Add Windows Firewall rule for port ${NEXT_PORT} now (opens Administrator prompt)?`,
    true,
  );
  if (!ok) {
    log("network", "Skipping firewall rule — LAN devices may not be able to connect until port " + NEXT_PORT + " is allowed.");
    return;
  }

  const ruleCmd =
    `New-NetFirewallRule -DisplayName 'EduTrack Atlas ${NEXT_PORT}' ` +
    `-Direction Inbound -Protocol TCP -LocalPort ${NEXT_PORT} ` +
    `-Action Allow -Profile Private,Domain`;
  const encoded = Buffer.from(ruleCmd, "utf16le").toString("base64");
  const elevate = `Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile','-EncodedCommand','${encoded}'`;
  spawnSync("powershell", ["-NoProfile", "-Command", elevate], { stdio: "inherit" });

  if (hasWindowsFirewallRule(NEXT_PORT)) {
    log("network", `Windows Firewall rule added for port ${NEXT_PORT}.`);
  } else {
    log("network", `Firewall rule was not added (canceled or denied). Run as Admin later: ${ruleCmd}`);
  }
}

async function checkAndInstallDependencies() {
  // 1. Node.js dependencies (node_modules)
  const nextBin = path.join(
    rootDir,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next",
  );
  const nextPkg = path.join(rootDir, "node_modules", "next", "package.json");
  if (!fs.existsSync(nextBin) || !fs.existsSync(nextPkg)) {
    log("deps", "Missing Node.js dependencies (node_modules).");
    const ok = await askYesNo("Download and install Node.js dependencies (npm install) now?", true);
    if (!ok) {
      log("deps", "Cannot start EduTrack without node_modules. Exiting.");
      process.exit(1);
    }
    if (!runSync("deps", "npm", ["install"], { shell: process.platform === "win32" })) {
      log("deps", "npm install failed.");
      process.exit(1);
    }
  }

  // Register Git hooks for automatic DB sync
  spawnSync(process.execPath, [path.join(rootDir, "scripts", "db-sync.mjs"), "setup-hooks"], {
    cwd: rootDir,
    stdio: "inherit",
  });

  // 2. XAMPP (MariaDB + PHP)
  const mysqld = findBinary("mysqld", process.env.EDUTRACK_MYSQLD_BIN, "C:\\xampp\\mysql\\bin\\mysqld.exe");
  const php = findBinary("php", process.env.EDUTRACK_PHP_BIN, "C:\\xampp\\php\\php.exe");
  if (!mysqld || !php) {
    const missing = [!mysqld && "MariaDB (mysqld)", !php && "PHP (php)"].filter(Boolean).join(" & ");
    log("deps", `Missing required backend tool(s): ${missing}.`);
    if (hasWinget()) {
      const ok = await askYesNo("Download and install XAMPP (PHP + MariaDB) via winget now?", true);
      if (ok) {
        runSync("deps", "winget", [
          "install",
          "--id",
          "ApacheFriends.Xampp.8.2",
          "-e",
          "--accept-source-agreements",
          "--accept-package-agreements",
        ]);
      }
    } else {
      log("deps", "Please download and install XAMPP from https://www.apachefriends.org/ and re-run edutrack-start.");
    }
  }

  // 3. Trusted local HTTPS (mkcert) + Windows Firewall LAN rule
  await ensureTrustedHttpsCert();
  await ensureWindowsFirewallRule();

  // 4. Python + Face Recognition packages
  let python = findPython();
  if (!python) {
    log("deps", "Missing optional tool: Python (required for local Face Recognition service).");
    if (hasWinget()) {
      const ok = await askYesNo("Download and install Python 3.12 via winget now?", false);
      if (ok) {
        const installed = runSync("deps", "winget", [
          "install",
          "--id",
          "Python.Python.3.12",
          "-e",
          "--accept-source-agreements",
          "--accept-package-agreements",
        ]);
        if (installed) {
          python = findPython();
        }
        if (!python) {
          log("deps", "Python installed. Close and reopen CMD if Python is not yet in PATH.");
          return;
        }
      } else {
        return;
      }
    } else {
      log("deps", "Download Python from https://www.python.org/downloads/ if you need local face recognition.");
      return;
    }
  }

  const missingPy = getMissingPythonPackages(python);
  const reqFile = path.join(rootDir, "backend", "face_service", "requirements.txt");
  if (missingPy && missingPy.length > 0 && fs.existsSync(reqFile)) {
    log("deps", `Missing Python packages for Face Service: ${missingPy.join(", ")}`);
    const ok = await askYesNo(
      `Download and install missing Python packages (${missingPy.join(", ")}) via pip now?`,
      true,
    );
    if (ok) {
      runSync("deps", python, ["-m", "pip", "install", "-r", reqFile]);
    } else {
      log("deps", "Skipping Python package install — local Face Service will be disabled.");
    }
  }
}

async function startMariaDB() {
  if (await isPortOpen(DB_PORT)) {
    log("mariadb", `Already running on 127.0.0.1:${DB_PORT}.`);
    return true;
  }
  const mysqld = findBinary("mysqld", process.env.EDUTRACK_MYSQLD_BIN, "C:\\xampp\\mysql\\bin\\mysqld.exe");
  if (!mysqld) {
    log("mariadb", "MariaDB (mysqld) not found. Skipping.");
    return false;
  }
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
  if (!php) {
    log("php-api", "PHP not found. Skipping.");
    return false;
  }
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

  const python = findPython();
  if (!python) {
    log("face-api", "Python not found — skipping local face service.");
    return false;
  }

  const missingPy = getMissingPythonPackages(python);
  if (!missingPy || missingPy.length > 0) {
    log("face-api", "Required Python packages are not installed — skipping local face service.");
    return false;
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

const BUILD_FINGERPRINT_PATH = path.join(rootDir, ".next", ".edutrack-build-fingerprint");
const FRONTEND_DIRS = ["app", "components", "lib", "types", "config", "public"];
const FRONTEND_FILES = [
  "next.config.js",
  "package.json",
  "package-lock.json",
  "tailwind.config.js",
  "postcss.config.js",
  "tsconfig.json",
];
const MAX_HASH_FILE_BYTES = 1024 * 1024;

function hashDirectory(hash, dirPath) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      hashDirectory(hash, fullPath);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      const stat = fs.statSync(fullPath);
      hash.update(`F:${rel}:${stat.size}\n`);
      if (stat.size <= MAX_HASH_FILE_BYTES) {
        hash.update(fs.readFileSync(fullPath));
      } else {
        hash.update(`M:${Math.trunc(stat.mtimeMs)}\n`);
      }
    }
  }
}

function computeFrontendFingerprint() {
  const hash = createHash("sha256");
  for (const relFile of FRONTEND_FILES) {
    const fullPath = path.join(rootDir, relFile);
    if (!fs.existsSync(fullPath)) continue;
    const stat = fs.statSync(fullPath);
    hash.update(`R:${relFile}:${stat.size}\n`);
    hash.update(fs.readFileSync(fullPath));
  }
  for (const relDir of FRONTEND_DIRS) {
    hashDirectory(hash, path.join(rootDir, relDir));
  }
  return hash.digest("hex");
}

function readBuildFingerprint() {
  try {
    return fs.readFileSync(BUILD_FINGERPRINT_PATH, "utf8").trim();
  } catch {
    return "";
  }
}

function writeBuildFingerprint(fingerprint) {
  const nextDir = path.dirname(BUILD_FINGERPRINT_PATH);
  if (fs.existsSync(nextDir)) {
    fs.writeFileSync(BUILD_FINGERPRINT_PATH, `${fingerprint}\n`, "utf8");
  }
}

function getListeningPidsOnPort(port) {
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

async function stopProcessesOnPort(port, timeoutMs = 8000) {
  const pids = getListeningPidsOnPort(port);
  for (const pid of pids) {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        // Ignore already exited processes
      }
    }
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isPortOpen(port))) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return !(await isPortOpen(port));
}

async function startNextJs() {
  const buildIdPath = path.join(rootDir, ".next", "BUILD_ID");
  const currentFingerprint = !isDev && !skipBuild ? computeFrontendFingerprint() : "";
  const buildReason = isDev || skipBuild
    ? ""
    : forceRebuild
      ? "Rebuilding EduTrack Atlas (--rebuild)..."
      : !fs.existsSync(buildIdPath)
        ? "No production build found (.next). Building EduTrack Atlas..."
        : readBuildFingerprint() !== currentFingerprint
          ? "Source files changed since last build. Rebuilding EduTrack Atlas..."
          : "";

  if (await isPortOpen(NEXT_PORT)) {
    if (!buildReason) {
      log("nextjs", `Already running on https://localhost:${NEXT_PORT}.`);
      return true;
    }
    log("nextjs", `Detected updated source files while Next.js is running on port ${NEXT_PORT}. Restarting with fresh build...`);
    const stopped = await stopProcessesOnPort(NEXT_PORT);
    if (!stopped) {
      log("nextjs", `Warning: could not stop existing process on port ${NEXT_PORT}. Run edutrack-restart.cmd manually.`);
      return false;
    }
  }

  if (buildReason) {
    log("nextjs", buildReason);
    if (!runSync("nextjs", "npm", ["run", "build"], { shell: process.platform === "win32" })) {
      shutdown(1);
    }
    writeBuildFingerprint(currentFingerprint);
  }

  const serverScript = path.join(rootDir, "scripts", "https-server.mjs");
  const serverArgs = isDev ? [serverScript, "--dev"] : [serverScript];
  log("nextjs", `Starting Next.js (${isDev ? "dev" : "production"} HTTPS) on https://localhost:${NEXT_PORT}...`);
  spawnService("nextjs", process.execPath, serverArgs, {
    env: { PORT: String(NEXT_PORT) },
  });
  const ready = await waitForPort(NEXT_PORT, "nextjs", 30000);
  if (ready) log("nextjs", `Ready on https://localhost:${NEXT_PORT}.`);
  return ready;
}

async function main() {
  console.log("==================================================");
  console.log("  EduTrack Atlas — All-in-One Launcher (HTTPS)");
  console.log("==================================================");

  await checkAndInstallDependencies();

  const dbOk = await startMariaDB();
  if (dbOk) syncDatabase();

  const phpOk = await startPhpApi();
  const faceOk = await startFaceService();
  const nextOk = await startNextJs();

  const lanIps = getLanIps();
  console.log("--------------------------------------------------");
  console.log(`  EduTrack App : https://localhost:${NEXT_PORT} (${nextOk ? "OK" : "CHECK LOGS"})`);
  for (const ip of lanIps) {
    console.log(`  LAN Access   : https://${ip}:${NEXT_PORT}`);
  }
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
  setInterval(() => {}, 60 * 60 * 1000);
}

main().catch((err) => {
  console.error("[edutrack-start] Fatal error:", err);
  shutdown(1);
});
