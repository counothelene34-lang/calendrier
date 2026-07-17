const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const statePath = path.join(root, "tmp", "calendrier-state.json");
const port = Number(process.env.PORT || 4199);
const host = process.env.HOST || "0.0.0.0";

const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf"
};

function labKey(item) {
  return String(item?.email || item?.labName || "").trim().toLowerCase();
}

function readState() {
  try {
    const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
    return {
      campaignLabs: Array.isArray(state.campaignLabs) ? state.campaignLabs : [],
      responses: state.responses && typeof state.responses === "object" ? state.responses : {},
      lastResponse: state.lastResponse || null,
      deletedKeys: Array.isArray(state.deletedKeys) ? state.deletedKeys : []
    };
  } catch {
    return { campaignLabs: [], responses: {}, lastResponse: null, deletedKeys: [] };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2), "utf8");
}

function mergeState(current, incoming) {
  const incomingDeleted = new Set((incoming.deletedKeys || []).map((key) => String(key).trim().toLowerCase()).filter(Boolean));
  const deletedKeys = new Set([...(current.deletedKeys || []), ...incomingDeleted]);
  const restoreKeys = new Set((incoming.restoreKeys || []).map((key) => String(key).trim().toLowerCase()).filter(Boolean));
  const responses = { ...(current.responses || {}), ...(incoming.responses || {}) };
  const byKey = new Map();

  restoreKeys.forEach((key) => {
    if (!incomingDeleted.has(key)) deletedKeys.delete(key);
  });

  [...(current.campaignLabs || []), ...(incoming.campaignLabs || [])].forEach((item) => {
    const key = labKey(item);
    if (deletedKeys.has(key)) return;
    if (!key) return;
    byKey.set(key, { ...(byKey.get(key) || {}), ...item });
  });

  Object.entries(responses).forEach(([key, response]) => {
    if (!key) return;
    if (deletedKeys.has(key)) {
      delete responses[key];
      return;
    }
    byKey.set(key, { ...(byKey.get(key) || {}), ...response });
  });

  return {
    campaignLabs: [...byKey.values()],
    responses,
    lastResponse: deletedKeys.has(labKey(incoming.lastResponse || current.lastResponse)) ? null : incoming.lastResponse || current.lastResponse || null,
    deletedKeys: [...deletedKeys]
  };
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function staticPath(urlPath) {
  let cleanPath = decodeURIComponent(urlPath.split("?")[0]);
  if (cleanPath === "/" || cleanPath === "/calendrier") cleanPath = "/calendrier/";
  if (cleanPath === "/calendrier/") cleanPath = "/calendrier/index.html";
  const resolved = path.resolve(root, `.${cleanPath}`);
  if (!resolved.startsWith(root)) return null;
  return resolved;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    send(res, 204, "");
    return;
  }

  if (req.url.startsWith("/api/state")) {
    if (req.method === "GET") {
      send(res, 200, JSON.stringify(readState()));
      return;
    }

    if (req.method === "PUT") {
      try {
        const incoming = JSON.parse(await readBody(req) || "{}");
        const merged = mergeState(readState(), incoming);
        writeState(merged);
        send(res, 200, JSON.stringify(merged));
      } catch (error) {
        send(res, 400, JSON.stringify({ error: error.message }));
      }
      return;
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const key = String(url.searchParams.get("key") || "").trim().toLowerCase();
      const current = readState();
      if (key) {
        current.campaignLabs = (current.campaignLabs || []).filter((item) => labKey(item) !== key);
        if (current.responses) delete current.responses[key];
        if (current.lastResponse && labKey(current.lastResponse) === key) current.lastResponse = null;
        current.deletedKeys = [...new Set([...(current.deletedKeys || []), key])];
        writeState(current);
      }
      send(res, 200, JSON.stringify(current));
      return;
    }

    send(res, 405, JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  const filePath = staticPath(req.url);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    send(res, 404, "Not found", "text/plain; charset=utf-8");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": types[ext] || "application/octet-stream",
    "Cache-Control": ext === ".html" || ext === ".js" || ext === ".css" ? "no-store" : "public, max-age=3600"
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  const displayHost = host === "0.0.0.0" ? "127.0.0.1" : host;
  console.log(`Calendrier server: http://${displayHost}:${port}/calendrier/`);
});
