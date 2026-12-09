#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, parse } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const dev = args.has("--dev");
const port = Number(process.env.PORT || 3001);

const certsDir = path.join(rootDir, ".certs");
const keyPath = path.join(certsDir, "edutrack.key");
const certPath = path.join(certsDir, "edutrack.crt");
const certMetaPath = path.join(certsDir, "cert-meta.json");

function getLanIps() {
  const ips = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === "IPv4" && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return [...new Set(ips)].sort();
}

function findOpenssl() {
  const candidates = [
    process.env.EDUTRACK_OPENSSL_BIN,
    "C:\\xampp\\apache\\bin\\openssl.exe",
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "openssl",
  ].filter(Boolean);
  for (const bin of candidates) {
    if (bin !== "openssl" && !fs.existsSync(bin)) continue;
    const probe = spawnSync(bin, ["version"], { stdio: "ignore" });
    if (probe.status === 0) return bin;
  }
  return null;
}

export function findMkcert() {
  const direct = spawnSync("mkcert", ["-version"], { stdio: "ignore" });
  if (direct.status === 0) return "mkcert";

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    const searchRoots = [
      path.join(localAppData, "Microsoft", "WinGet", "Links", "mkcert.exe"),
      path.join(localAppData, "Microsoft", "WinGet", "Packages"),
      "C:\\ProgramData\\chocolatey\\bin\\mkcert.exe",
    ];
    for (const candidate of searchRoots) {
      if (!fs.existsSync(candidate)) continue;
      const stat = fs.statSync(candidate);
      if (stat.isFile()) return candidate;
      if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(candidate)) {
          if (!entry.toLowerCase().includes("mkcert")) continue;
          const pkgDir = path.join(candidate, entry);
          if (!fs.statSync(pkgDir).isDirectory()) continue;
          for (const file of fs.readdirSync(pkgDir)) {
            if (/^mkcert.*\.exe$/i.test(file)) {
              const full = path.join(pkgDir, file);
              if (spawnSync(full, ["-version"], { stdio: "ignore" }).status === 0) {
                return full;
              }
            }
          }
        }
      }
    }
  }
  return null;
}

function readCertMeta() {
  try {
    return JSON.parse(fs.readFileSync(certMetaPath, "utf8"));
  } catch {
    return null;
  }
}

function ensureCertificate() {
  const lanIps = getLanIps();
  const hostLocal = `${os.hostname().toLowerCase()}.local`;
  const mkcert = findMkcert();
  const desiredIssuer = mkcert ? "mkcert" : "openssl";
  const meta = readCertMeta();

  const ipsMatch =
    meta &&
    Array.isArray(meta.lanIps) &&
    meta.lanIps.length === lanIps.length &&
    meta.lanIps.every((ip, idx) => ip === lanIps[idx]);

  if (
    fs.existsSync(keyPath) &&
    fs.existsSync(certPath) &&
    meta?.issuer === desiredIssuer &&
    ipsMatch
  ) {
    return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
  }

  fs.mkdirSync(certsDir, { recursive: true });

  if (mkcert) {
    console.log("[https] Generating locally trusted TLS certificate with mkcert...");
    const mkArgs = [
      "-key-file", keyPath,
      "-cert-file", certPath,
      "localhost",
      hostLocal,
      "127.0.0.1",
      "::1",
      ...lanIps,
    ];
    const res = spawnSync(mkcert, mkArgs, { stdio: "inherit" });
    if (res.status === 0 && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
      fs.writeFileSync(certMetaPath, JSON.stringify({ issuer: "mkcert", lanIps }, null, 2));
      return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
    }
  }

  const openssl = findOpenssl();
  if (!openssl) {
    throw new Error(
      "Could not find mkcert or openssl to generate an HTTPS certificate. Install XAMPP, Git, or mkcert and try again.",
    );
  }

  console.log("[https] Generating self-signed TLS certificate with OpenSSL...");
  const sanEntries = [
    "DNS:localhost",
    `DNS:${hostLocal}`,
    "IP:127.0.0.1",
    "IP:::1",
    ...lanIps.map((ip) => `IP:${ip}`),
  ];

  const cnfPath = path.join(certsDir, "openssl.cnf");
  fs.writeFileSync(
    cnfPath,
    [
      "[req]",
      "default_bits = 2048",
      "prompt = no",
      "default_md = sha256",
      "x509_extensions = v3_req",
      "distinguished_name = dn",
      "[dn]",
      "CN = localhost",
      "O = EduTrack Atlas Local",
      "[v3_req]",
      "basicConstraints = CA:FALSE",
      "keyUsage = digitalSignature, keyEncipherment",
      "extendedKeyUsage = serverAuth",
      `subjectAltName = ${sanEntries.join(",")}`,
      "",
    ].join("\n"),
    "utf8",
  );

  const res = spawnSync(
    openssl,
    [
      "req",
      "-x509",
      "-nodes",
      "-days", "825",
      "-newkey", "rsa:2048",
      "-keyout", keyPath,
      "-out", certPath,
      "-config", cnfPath,
    ],
    { encoding: "utf8" },
  );

  if (res.status !== 0 || !fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    throw new Error(`OpenSSL certificate generation failed: ${res.stderr || res.error?.message}`);
  }

  fs.writeFileSync(certMetaPath, JSON.stringify({ issuer: "openssl", lanIps }, null, 2));
  console.log(`[https] Certificate generated at .certs/edutrack.crt (SANs: ${sanEntries.join(", ")})`);
  return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
}

async function start() {
  let next;
  try {
    ({ default: next } = await import("next"));
  } catch (err) {
    if (err?.code === "ERR_MODULE_NOT_FOUND") {
      throw new Error("Missing 'next' package. Run `npm install` or `edutrack-start` first.");
    }
    throw err;
  }

  const { key, cert } = ensureCertificate();
  const app = next({ dev, dir: rootDir, port });
  const handle = app.getRequestHandler();

  await app.prepare();

  const httpsServer = https.createServer({ key, cert }, (req, res) => {
    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  if (dev && typeof app.getUpgradeHandler === "function") {
    const upgradeHandler = app.getUpgradeHandler();
    httpsServer.on("upgrade", (req, socket, head) => {
      upgradeHandler(req, socket, head);
    });
  }

  // Plain HTTP requests hitting port 3001 are automatically redirected to HTTPS
  // instead of returning ERR_EMPTY_RESPONSE.
  const httpRedirectServer = http.createServer((req, res) => {
    const host = req.headers.host || `localhost:${port}`;
    const target = `https://${host}${req.url || "/"}`;
    res.writeHead(301, {
      Location: target,
      Connection: "close",
      "Content-Type": "text/plain; charset=utf-8",
    });
    res.end(`Redirecting to ${target}\n`);
  });

  // Single-port TCP multiplexer: route TLS (0x16) to HTTPS and plain HTTP to 301 redirect.
  const muxServer = net.createServer((socket) => {
    socket.on("error", () => {
      // Ignore client aborts / TLS probe resets
    });
    socket.once("readable", () => {
      const chunk = socket.read(1);
      if (!chunk || chunk.length === 0) return;
      socket.unshift(chunk);
      if (chunk[0] === 0x16) {
        httpsServer.emit("connection", socket);
      } else {
        httpRedirectServer.emit("connection", socket);
      }
    });
  });

  muxServer.listen({ port, host: "::", ipv6Only: false }, () => {
    const lanIps = getLanIps();
    console.log(`  ▲ EduTrack Atlas (${dev ? "dev" : "production"} HTTPS + HTTP→HTTPS redirect)`);
    console.log(`  - Local:   https://localhost:${port}`);
    for (const ip of lanIps) {
      console.log(`  - Network: https://${ip}:${port}`);
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((err) => {
    console.error("[https] Failed to start EduTrack HTTPS server:", err);
    process.exit(1);
  });
}
