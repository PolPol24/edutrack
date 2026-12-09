#!/usr/bin/env node
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dumpPath = path.join(rootDir, "database", "edutrack_db.sql");
const hashPath = path.join(rootDir, ".git", ".edutrack-db-hash");

function loadDotEnv() {
  const values = {};
  for (const name of [".env", ".env.local"]) {
    const file = path.join(rootDir, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if (val.length >= 2 && ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))) {
        val = val.slice(1, -1);
      }
      if (key) values[key] = val;
    }
  }
  return values;
}

const dotEnv = loadDotEnv();
const envVal = (keys, fallback) => {
  for (const key of keys) {
    const val = process.env[key] ?? dotEnv[key];
    if (val !== undefined && String(val).trim() !== "") return String(val).trim();
  }
  return fallback;
};

const dbName = envVal(["EDUTRACK_DB_NAME", "EDUTRACK_REBUILD_DB_NAME"], "edutrack_db");
const dbHost = envVal(["EDUTRACK_REBUILD_DB_HOST", "EDUTRACK_DB_HOST"], "127.0.0.1");
const dbPort = envVal(["EDUTRACK_REBUILD_DB_PORT", "EDUTRACK_DB_PORT"], "3306");
const dbUser = envVal(["EDUTRACK_REBUILD_DB_USER", "EDUTRACK_DB_USER"], "root");
const dbPassword = envVal(["EDUTRACK_REBUILD_DB_PASSWORD", "EDUTRACK_DB_PASSWORD"], "");

function findBinary(name, envOverride, xamppPath) {
  if (envOverride && fs.existsSync(envOverride)) return envOverride;
  if (process.platform === "win32" && fs.existsSync(xamppPath)) return xamppPath;
  return name;
}

const mysqlBin = findBinary(
  "mysql",
  process.env.EDUTRACK_MYSQL_BIN,
  "C:\\xampp\\mysql\\bin\\mysql.exe",
);
const mysqldumpBin = findBinary(
  "mysqldump",
  process.env.EDUTRACK_MYSQLDUMP_BIN,
  "C:\\xampp\\mysql\\bin\\mysqldump.exe",
);

function authArgs() {
  const args = [`--host=${dbHost}`, `--port=${dbPort}`, `--user=${dbUser}`];
  if (dbPassword) args.push(`--password=${dbPassword}`);
  return args;
}

function sha256File(filePath) {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function writeHash(hash) {
  if (fs.existsSync(path.dirname(hashPath))) {
    fs.writeFileSync(hashPath, hash + "\n", "utf8");
  }
}

function readHash() {
  try {
    return fs.readFileSync(hashPath, "utf8").trim();
  } catch {
    return "";
  }
}

function dbHasTables() {
  const probe = spawnSync(
    mysqlBin,
    [
      ...authArgs(),
      "--connect-timeout=2",
      "-N",
      "-e",
      `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${dbName}';`,
    ],
    { encoding: "utf8" },
  );
  if (probe.status !== 0) return { reachable: false, tables: 0, error: probe.stderr?.trim() || probe.error?.message || "Connection failed" };
  return { reachable: true, tables: Number.parseInt(probe.stdout.trim(), 10) || 0 };
}

function exportDb(quietIfOffline) {
  const status = dbHasTables();
  if (!status.reachable) {
    if (!quietIfOffline) {
      console.warn(`[db-sync] MariaDB is not reachable on ${dbHost}:${dbPort}; skipping export.`);
    }
    return;
  }
  if (status.tables === 0) {
    console.warn(`[db-sync] Database '${dbName}' has no tables; skipping export to avoid overwriting ${path.relative(rootDir, dumpPath)}.`);
    return;
  }

  const dump = spawnSync(
    mysqldumpBin,
    [
      ...authArgs(),
      "--routines",
      "--triggers",
      "--single-transaction",
      "--skip-dump-date",
      "--add-drop-table",
      dbName,
    ],
    { encoding: "utf8", maxBuffer: 100 * 1024 * 1024 },
  );

  if (dump.status !== 0) {
    console.error("[db-sync] mysqldump failed:", dump.stderr || dump.error?.message);
    process.exit(1);
  }

  const normalized = dump.stdout.replace(/\r\n/g, "\n");
  fs.mkdirSync(path.dirname(dumpPath), { recursive: true });
  const previous = fs.existsSync(dumpPath) ? fs.readFileSync(dumpPath, "utf8") : null;
  if (previous !== normalized) {
    fs.writeFileSync(dumpPath, normalized, "utf8");
    console.log(`[db-sync] Exported '${dbName}' (${status.tables} tables) -> database/edutrack_db.sql`);
  }
  writeHash(createHash("sha256").update(normalized).digest("hex"));
}

function importDb(onlyIfChanged) {
  if (!fs.existsSync(dumpPath)) {
    console.warn("[db-sync] database/edutrack_db.sql not found; skipping import.");
    return;
  }

  const fileHash = sha256File(dumpPath);
  const status = dbHasTables();
  if (!status.reachable) {
    console.warn(`[db-sync] MariaDB is not reachable on ${dbHost}:${dbPort}. Start XAMPP MariaDB and run 'npm run db:import' (or start the app).`);
    return;
  }

  if (onlyIfChanged && status.tables > 0 && readHash() === fileHash) {
    return;
  }

  const create = spawnSync(
    mysqlBin,
    [
      ...authArgs(),
      "-e",
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    ],
    { encoding: "utf8" },
  );
  if (create.status !== 0) {
    console.error("[db-sync] Failed to create database:", create.stderr || create.error?.message);
    process.exit(1);
  }

  const sql = fs.readFileSync(dumpPath);
  const load = spawnSync(mysqlBin, [...authArgs(), dbName], {
    input: sql,
    maxBuffer: 100 * 1024 * 1024,
  });
  if (load.status !== 0) {
    console.error("[db-sync] Failed to import database/edutrack_db.sql:", load.stderr?.toString() || load.error?.message);
    process.exit(1);
  }

  writeHash(fileHash);
  console.log(`[db-sync] Synced database/edutrack_db.sql -> '${dbName}'`);
}

function setupHooks() {
  if (!fs.existsSync(path.join(rootDir, ".git"))) return;
  const res = spawnSync("git", ["config", "core.hooksPath", ".githooks"], {
    cwd: rootDir,
    encoding: "utf8",
  });
  if (res.status === 0) {
    console.log("[db-sync] Git hooks enabled (.githooks)");
  }
}

const [command, ...flags] = process.argv.slice(2);
if (command === "export") {
  exportDb(flags.includes("--quiet-if-offline"));
} else if (command === "import") {
  importDb(flags.includes("--if-changed"));
} else if (command === "setup-hooks") {
  setupHooks();
} else {
  console.error("Usage: node scripts/db-sync.mjs <export|import|setup-hooks> [--if-changed|--quiet-if-offline]");
  process.exit(1);
}
