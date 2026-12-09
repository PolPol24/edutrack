const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const path = require("node:path");

const certDir = path.join(__dirname, "..", "tmp", "local-https");
const key = fs.readFileSync(path.join(certDir, "server.key"));
const cert = fs.readFileSync(path.join(certDir, "server.crt"));
const targetPort = Number(process.env.TARGET_PORT || 3001);
const listenPort = Number(process.env.HTTPS_PORT || 3443);

const server = https.createServer({ key, cert }, (req, res) => {
  const proxy = http.request(
    {
      hostname: "127.0.0.1",
      port: targetPort,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        "x-forwarded-proto": "https",
        "x-forwarded-for": req.socket.remoteAddress || "",
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );
  proxy.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "text/plain" });
    }
    res.end("EduTrack upstream server on port " + targetPort + " is unavailable.");
  });
  req.pipe(proxy, { end: true });
});

server.listen(listenPort, "0.0.0.0", () => {
  console.log(`EduTrack HTTPS proxy listening on https://0.0.0.0:${listenPort} -> http://127.0.0.1:${targetPort}`);
});
