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

// Un navigateur peut renvoyer un instantané complet un peu ancien (onglet resté ouvert,
// pas encore rafraîchi) EN MÊME TEMPS qu'un autre vient d'enregistrer une modification
// toute fraîche pour le même laboratoire (ex : une validation). Sans repère de fraîcheur,
// le dernier arrivé écrasait bêtement l'autre, même s'il était périmé — c'est ce qui
// faisait "disparaître" des validations. Chaque fiche/réponse porte donc un horodatage
// `updatedAt` posé par le navigateur au moment de la VRAIE action ; on ne laisse une fiche
// reçue remplacer celle déjà connue que si elle est au moins aussi récente.
function isFresherOrEqual(candidate, existing) {
  return (Number(candidate?.updatedAt) || 0) >= (Number(existing?.updatedAt) || 0);
}

function mergeState(current, incoming) {
  const incomingDeleted = new Set((incoming.deletedKeys || []).map((key) => String(key).trim().toLowerCase()).filter(Boolean));
  const deletedKeys = new Set([...(current.deletedKeys || []), ...incomingDeleted]);
  const restoreKeys = new Set((incoming.restoreKeys || []).map((key) => String(key).trim().toLowerCase()).filter(Boolean));

  restoreKeys.forEach((key) => {
    if (!incomingDeleted.has(key)) deletedKeys.delete(key);
  });

  // 1) Réponses labo, fusionnées par clé avec la règle de fraîcheur ci-dessus.
  const responses = { ...(current.responses || {}) };
  Object.entries(incoming.responses || {}).forEach(([key, response]) => {
    if (!key) return;
    const existing = responses[key];
    if (!existing || isFresherOrEqual(response, existing)) {
      responses[key] = { ...(existing || {}), ...response };
    }
  });
  Object.keys(responses).forEach((key) => {
    if (deletedKeys.has(key)) delete responses[key];
  });

  // 2) Récapitulatif des laboratoires, même règle. On applique dans l'ordre : l'existant,
  // puis les nouveautés reçues, puis les réponses connues (qui peuvent compléter une fiche)
  // — à chaque étape, une entrée plus ancienne que ce qu'on a déjà ne remplace rien.
  const byKey = new Map();
  const applyItem = (item) => {
    const key = labKey(item);
    if (!key || deletedKeys.has(key)) return;
    const existing = byKey.get(key);
    if (!existing || isFresherOrEqual(item, existing)) {
      byKey.set(key, { ...(existing || {}), ...item });
    }
  };
  (current.campaignLabs || []).forEach(applyItem);
  (incoming.campaignLabs || []).forEach(applyItem);
  Object.entries(responses).forEach(([key, response]) => applyItem({ ...response, email: response.email || key }));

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

// Plusieurs sauvegardes peuvent arriver presque en même temps (plusieurs onglets/appareils).
// Sans précaution, deux écritures qui se chevauchent peuvent se marcher dessus : la seconde
// lit le fichier avant que la première ait fini d'écrire, puis réécrit par-dessus avec des
// données plus anciennes — une validation toute fraîche disparaît alors sans raison visible.
// On met en file les lectures/écritures de l'état pour qu'une seule opération de ce type
// s'exécute à la fois, quel que soit le nombre d'envois simultanés.
let stateQueue = Promise.resolve();
function withStateLock(task) {
  const result = stateQueue.then(task, task);
  stateQueue = result.then(() => {}, () => {});
  return result;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    // Important : on accumule les morceaux bruts (Buffer) et on ne les convertit en texte
    // qu'une fois TOUT reçu. Une grosse fiche (avec une photo en pièce jointe) arrive en
    // plusieurs paquets réseau ; si on convertissait chaque paquet en texte séparément
    // (`body += chunk`), un accent coupé pile à la frontière entre deux paquets se
    // transformait en caractères bizarres ("Validé" -> "Valid��") — un jour sur deux,
    // selon où tombait la coupure. Concaténer les Buffers d'abord règle ça.
    const chunks = [];
    let length = 0;
    req.on("data", (chunk) => {
      chunks.push(chunk);
      length += chunk.length;
      if (length > 5_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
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
        // Lire l'état actuel + fusionner + écrire doit se faire d'un bloc, sans qu'une
        // autre sauvegarde ne s'intercale au milieu (voir withStateLock plus haut).
        const merged = await withStateLock(() => {
          const m = mergeState(readState(), incoming);
          writeState(m);
          return m;
        });
        send(res, 200, JSON.stringify(merged));
      } catch (error) {
        send(res, 400, JSON.stringify({ error: error.message }));
      }
      return;
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const key = String(url.searchParams.get("key") || "").trim().toLowerCase();
      const current = await withStateLock(() => {
        const state = readState();
        if (key) {
          state.campaignLabs = (state.campaignLabs || []).filter((item) => labKey(item) !== key);
          if (state.responses) delete state.responses[key];
          if (state.lastResponse && labKey(state.lastResponse) === key) state.lastResponse = null;
          state.deletedKeys = [...new Set([...(state.deletedKeys || []), key])];
          writeState(state);
        }
        return state;
      });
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
