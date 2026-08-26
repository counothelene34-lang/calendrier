const selectedLab = document.querySelector("#selected-lab");
const giftForm = document.querySelector("#gift-form");
const entryForm = document.querySelector("#entry-form");
const entryLabName = document.querySelector("#entry-lab-name");
const entryEmail = document.querySelector("#entry-email");
const toast = document.querySelector("#toast");
const adminPassword = document.querySelector("#admin-password");
const adminLock = document.querySelector("#admin-lock");
const adminContent = document.querySelector("#admin-content");
const lockError = document.querySelector("#lock-error");
let adminUnlocked = false;
let labIdentified = false;
let productCount = 1;
let selectedAdminKey = "";
const ADMIN_PASSWORD = "bachibouzouc34";
const GMAIL_SENDER = "noreplysogua@gmail.com";
let applyingSharedState = false;
const restoreKeysForNextPersist = new Set();
let selectedPhoto = null;

entryLabName.value = "";
entryEmail.value = "";

function getSavedResponse() {
  try {
    const response = JSON.parse(localStorage.getItem("soguaAdventResponse") || "null");
    if (response && isDeletedKey(labKey(response.labName, response.email))) return null;
    return response;
  } catch {
    return null;
  }
}

function getDeletedKeys() {
  try {
    return JSON.parse(localStorage.getItem("soguaDeletedLabKeys") || "[]").map((key) => String(key).trim().toLowerCase()).filter(Boolean);
  } catch {
    return [];
  }
}

function saveDeletedKeys(keys) {
  localStorage.setItem("soguaDeletedLabKeys", JSON.stringify([...new Set(keys.filter(Boolean))]));
}

function isDeletedKey(key) {
  return getDeletedKeys().includes(String(key || "").trim().toLowerCase());
}

function markDeletedKey(key) {
  const normalized = String(key || "").trim().toLowerCase();
  if (!normalized) return;
  saveDeletedKeys([...getDeletedKeys(), normalized]);
}

function unmarkDeletedKey(key) {
  const normalized = String(key || "").trim().toLowerCase();
  if (!normalized) return;
  if (isDeletedKey(normalized)) restoreKeysForNextPersist.add(normalized);
  saveDeletedKeys(getDeletedKeys().filter((deletedKey) => deletedKey !== normalized));
}

function getCampaignLabs() {
  try {
    const deleted = new Set(getDeletedKeys());
    return JSON.parse(localStorage.getItem("soguaCampaignLabs") || "[]").filter((item) => !deleted.has(labKey(item.labName, item.email)));
  } catch {
    return [];
  }
}

function getSavedResponses() {
  try {
    const deleted = new Set(getDeletedKeys());
    const responses = JSON.parse(localStorage.getItem("soguaAdventResponses") || "{}");
    Object.keys(responses).forEach((key) => {
      if (deleted.has(key)) delete responses[key];
    });
    return responses;
  } catch {
    return {};
  }
}

function localStateSnapshot() {
  return {
    campaignLabs: getCampaignLabs(),
    responses: getSavedResponses(),
    lastResponse: getSavedResponse(),
    deletedKeys: getDeletedKeys(),
    restoreKeys: [...restoreKeysForNextPersist]
  };
}

// Deux onglets/fenêtres du même navigateur (ex : le tableau de bord ET une fenêtre de
// proposition ouverte à côté) PARTAGENT le même espace de stockage local. Si le tableau
// se rafraîchit tout seul pendant qu'une validation vient JUSTE d'être écrite localement
// mais n'a pas encore fini d'être envoyée au serveur, une lecture du serveur un peu moins
// à jour peut écraser cette validation toute fraîche AVANT même qu'elle ne parte — elle
// disparaît alors sans qu'aucune erreur ne soit jamais vue. On applique donc ici la MÊME
// règle de fraîcheur que le serveur (voir mergeState dans server.js) : une donnée reçue du
// serveur ne remplace jamais, dans ce navigateur, une donnée locale plus récente.
function isFresherOrEqual(candidate, existing) {
  return (Number(candidate?.updatedAt) || 0) >= (Number(existing?.updatedAt) || 0);
}

function applySharedState(state) {
  if (!state) return;
  applyingSharedState = true;
  const deletedSource = Array.isArray(state.deletedKeys) ? state.deletedKeys : getDeletedKeys();
  const deleted = new Set(deletedSource.map((key) => String(key).trim().toLowerCase()).filter(Boolean));
  saveDeletedKeys([...deleted]);

  const byKey = new Map();
  if (Array.isArray(state.campaignLabs)) {
    getCampaignLabs().forEach((item) => {
      const key = labKey(item.labName, item.email);
      if (key) byKey.set(key, item);
    });
    state.campaignLabs.forEach((item) => {
      const key = labKey(item.labName, item.email);
      if (!key || deleted.has(key)) return;
      const existing = byKey.get(key);
      if (!existing || isFresherOrEqual(item, existing)) {
        byKey.set(key, { ...(existing || {}), ...item });
      }
    });
    localStorage.setItem("soguaCampaignLabs", JSON.stringify([...byKey.values()]));
  }

  if (state.responses && typeof state.responses === "object") {
    const responses = { ...getSavedResponses() };
    Object.entries(state.responses).forEach(([key, response]) => {
      const existing = responses[key];
      if (!existing || isFresherOrEqual(response, existing)) {
        responses[key] = { ...(existing || {}), ...response };
      }
    });
    Object.keys(responses).forEach((key) => {
      if (deleted.has(key)) delete responses[key];
    });
    localStorage.setItem("soguaAdventResponses", JSON.stringify(responses));
  }

  if (state.lastResponse && !deleted.has(labKey(state.lastResponse.labName, state.lastResponse.email))) {
    const localLast = getSavedResponse();
    if (!localLast || isFresherOrEqual(state.lastResponse, localLast)) {
      localStorage.setItem("soguaAdventResponse", JSON.stringify(state.lastResponse));
    }
  } else if (state.lastResponse === null || deleted.has(labKey(getSavedResponse()?.labName, getSavedResponse()?.email))) {
    localStorage.removeItem("soguaAdventResponse");
  }
  applyingSharedState = false;
}

let persistQueue = Promise.resolve();

// Les sauvegardes vers le serveur partent parfois en rafale (plusieurs écrans/onglets
// qui enregistrent en même temps). Si deux envois partaient en parallèle, le plus lent
// pouvait arriver après le plus rapide et effacer une validation toute fraîche avec des
// données plus anciennes. On les met à la queue pour qu'un seul envoi soit en cours à la
// fois : chaque envoi part avec l'état le plus à jour possible au moment de son tour.
function persistSharedState() {
  // Chaque appel doit pouvoir dire à SON appelant si SON envoi a bien réussi (pour ne
  // jamais annoncer "Validé" si ça n'a pas atteint le serveur) — tout en gardant les
  // envois strictement dans l'ordre. Le résultat de cet appel précis vient de sa propre
  // exécution ; la file d'attente elle-même ne retient jamais un échec (une erreur ne
  // doit jamais bloquer les sauvegardes suivantes).
  const result = persistQueue.then(() => persistSharedStateNow(), () => persistSharedStateNow());
  persistQueue = result.then(() => {}, () => {});
  return result;
}

async function persistSharedStateNow() {
  if (applyingSharedState) return true;
  try {
    const response = await fetch("api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(localStateSnapshot())
    });
    if (response.ok) {
      restoreKeysForNextPersist.clear();
      applySharedState(await response.json());
      return true;
    }
    return false;
  } catch {
    // Le serveur n'a pas pu être contacté (coupure réseau, etc.) : la sauvegarde reste
    // seulement locale sur cet appareil. On le signale à l'appelant pour ne jamais
    // annoncer un succès qui n'a pas vraiment eu lieu côté serveur.
    return false;
  }
}

async function refreshSharedState() {
  try {
    const response = await fetch("api/state", { cache: "no-store" });
    if (!response.ok) return false;
    applySharedState(await response.json());
    return true;
  } catch {
    return false;
  }
}

async function deleteSharedLab(key) {
  try {
    const response = await fetch(`api/state?key=${encodeURIComponent(key)}`, { method: "DELETE" });
    if (!response.ok) return false;
    applySharedState(await response.json());
    return true;
  } catch {
    return false;
  }
}

function saveResponse(response) {
  // On horodate ici, au moment précis d'une VRAIE action, pour que le serveur puisse
  // reconnaître cette version comme la plus récente et refuser qu'une copie plus
  // ancienne (un onglet resté ouvert ailleurs) ne l'efface plus tard. Voir mergeState
  // côté serveur (server.js).
  const stamped = { ...response, updatedAt: Date.now() };
  unmarkDeletedKey(labKey(stamped.labName, stamped.email));
  localStorage.setItem("soguaAdventResponse", JSON.stringify(stamped));
  const responses = getSavedResponses();
  responses[labKey(stamped.labName, stamped.email)] = stamped;
  localStorage.setItem("soguaAdventResponses", JSON.stringify(responses));
  return persistSharedState();
}

function recordLabResponse(response) {
  const normalized = {
    ...response,
    status: response.status || "Proposition en attente"
  };
  saveResponse(normalized);
  upsertCampaignLab(normalized);
  reconcileResponsesIntoCampaign();
  renderResponseSummary(normalized);
  return normalized;
}

function reconcileResponsesIntoCampaign() {
  const responses = getSavedResponses();
  const items = getCampaignLabs();
  let changed = false;
  Object.values(responses).forEach((response) => {
    const key = labKey(response.labName, response.email);
    if (isDeletedKey(key)) return;
    const index = items.findIndex((item) => labKey(item.labName, item.email) === key);
    if (index >= 0) {
      const merged = { ...items[index], ...response };
      // Ne marquer "changé" (et donc renvoyer au serveur) que si la fusion modifie
      // vraiment quelque chose. Avant, on renvoyait systématiquement dès qu'il existait
      // au moins une réponse enregistrée — donc à CHAQUE rafraîchissement automatique
      // (toutes les 2 secondes tant que le tableau de bord reste ouvert), même sans rien
      // de neuf. Un onglet resté ouvert avec une copie un peu ancienne finissait alors
      // par réécrire par-dessus une validation toute fraîche faite ailleurs.
      if (JSON.stringify(merged) !== JSON.stringify(items[index])) {
        items[index] = merged;
        changed = true;
      }
    } else {
      items.push(response);
      changed = true;
    }
  });
  if (changed) saveCampaignLabs(items);
  return items;
}

function migrateLastResponseIntoSummary() {
  const response = getSavedResponse();
  if (!response?.labName && !response?.email) return;
  const responses = getSavedResponses();
  const key = labKey(response.labName, response.email);
  if (isDeletedKey(key)) return;
  if (!responses[key]) {
    responses[key] = response;
    localStorage.setItem("soguaAdventResponses", JSON.stringify(responses));
  }
  // (Avant, un upsertCampaignLab(response) ici re-timbrait une fiche avec l'heure
  // actuelle à CHAQUE chargement de page, même sans action réelle — juste parce que
  // "response" est la dernière réponse globale du site, pas forcément liée à cette
  // page. Un simple rechargement pouvait ainsi faire gagner une vieille donnée sur une
  // validation plus récente. reconcileResponsesIntoCampaign() suffit à tout fusionner
  // proprement, sans jamais fabriquer un horodatage qui ne correspond à aucune vraie action.)
  reconcileResponsesIntoCampaign();
}

function productSummary(products = []) {
  const filled = products.filter((product) => product.name);
  if (!filled.length) return "En attente";
  if (filled.length === 1) return filled[0].name;
  return `${filled.length} produits : ${filled.map((product) => product.name).join(", ")}`;
}

function quantitySummary(products = []) {
  const quantities = products.map((product) => product.qty).filter(Boolean);
  if (!quantities.length) return "";
  return quantities.join(" / ");
}

function deliverySummary(products = []) {
  const dates = products.map((product) => product.delivery).filter(Boolean);
  return dates[0] || "";
}

function validatedGiftCount(item) {
  const normalizedStatus = String(item.status || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!["Valide", "ValidA©"].includes(normalizedStatus)) return 0;
  const filledProducts = (item.products || []).filter((product) => product.name || product.description || product.qty || product.delivery);
  return Math.max(1, filledProducts.length);
}

function updateGiftTracker(rows = []) {
  const goal = 21;
  const obtained = rows.reduce((total, item) => total + validatedGiftCount(item), 0);
  const remaining = Math.max(0, goal - obtained);
  document.querySelector("#gift-remaining-label").innerHTML = "Restant &agrave; trouver";
  document.querySelector("#gift-goal").textContent = goal;
  document.querySelector("#gift-obtained").textContent = obtained;
  document.querySelector("#gift-remaining").textContent = remaining;
}

function safeFileName(value = "photo-produit") {
  return value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "photo-produit";
}

function photoDownloadName(item) {
  const base = safeFileName(`${item.labName || "laboratoire"}-${item.gift || "photo-produit"}`);
  const extension = item.photo?.type?.includes("png") ? "png" : "jpg";
  return `${base}.${extension}`;
}

function photoHtml(photo, className = "proposal-photo") {
  if (!photo?.dataUrl) {
    return `<div class="${className} empty-photo">Aucune photo transmise</div>`;
  }
  return `<figure class="${className}">
    <img src="${photo.dataUrl}" alt="Photo du produit proposÃ©">
    <figcaption>${photo.name || "Photo du produit"}</figcaption>
  </figure>`;
}

function downloadPhoto(item) {
  if (!item.photo?.dataUrl) return;
  const link = document.createElement("a");
  link.href = item.photo.dataUrl;
  link.download = photoDownloadName(item);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Photo illisible"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Format photo non reconnu"));
      image.onload = () => {
        const maxSize = 1400;
        const ratio = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * ratio);
        canvas.height = Math.round(image.height * ratio);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({
          name: file.name,
          type: "image/jpeg",
          dataUrl: canvas.toDataURL("image/jpeg", 0.86)
        });
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function saveCampaignLabs(items) {
  const deleted = new Set(getDeletedKeys());
  localStorage.setItem("soguaCampaignLabs", JSON.stringify(items.filter((item) => !deleted.has(labKey(item.labName, item.email)))));
  return persistSharedState();
}

function labKey(labName, email) {
  return (email || labName || "").trim().toLowerCase();
}

function upsertCampaignLab(update) {
  const items = getCampaignLabs();
  const key = labKey(update.labName, update.email);
  unmarkDeletedKey(key);
  const index = items.findIndex((item) => labKey(item.labName, item.email) === key);
  const next = {
    labName: update.labName || "Laboratoire",
    email: update.email || "",
    gift: update.gift || "",
    qty: update.qty || "",
    delivery: update.delivery || "",
    status: update.status || "Premier envoi",
    products: update.products || [],
    photo: update.photo || null,
    // Horodatage de la VRAIE action en cours (même raison qu'expliqué dans saveResponse).
    updatedAt: Date.now()
  };

  if (index >= 0) {
    items[index] = { ...items[index], ...next };
  } else {
    items.push(next);
  }
  return saveCampaignLabs(items);
}

function openGmailDraft(email, subject, body) {
  const gmailUrl = new URL("https://mail.google.com/mail/");
  gmailUrl.searchParams.set("authuser", GMAIL_SENDER);
  gmailUrl.searchParams.set("view", "cm");
  gmailUrl.searchParams.set("fs", "1");
  gmailUrl.searchParams.set("to", email);
  gmailUrl.searchParams.set("su", subject);
  gmailUrl.searchParams.set("body", body);
  window.open(gmailUrl.toString(), "_blank", "noopener");
}

function portalLink() {
  return `${window.location.origin}${window.location.pathname}`;
}

function noReplyNotice() {
  return "𝑀𝑒𝑟𝑐𝑖 𝑑𝑒 𝑛𝑒 𝑝𝑎𝑠 𝑟é𝑝𝑜𝑛𝑑𝑟𝑒 à 𝑐𝑒𝑡𝑡𝑒 𝑎𝑑𝑟𝑒𝑠𝑠𝑒 𝑒-𝑚𝑎𝑖𝑙.";
}

function firstInvitationEmailBody(labName) {
  return [
    "Bonjour,",
    "",
    "Le voici, le revoilà : notre Calendrier de l'Avent SOGUASPHAR revient en 2026 pour une nouvelle édition.",
    "",
    "Cette animation réseau met chaque jour un produit partenaire en avant dans les pharmacies participantes, avec une mécanique simple et très suivie par les équipes officinales et les patients.",
    "",
    "Côté pharmacies, l'opération repose sur :",
    "- l'affichage de la communication commune en officine,",
    "- la mise en avant du produit partenaire le jour prévu,",
    "- un tirage au sort patient organisé en pharmacie,",
    "- un relais sur les réseaux sociaux des pharmacies participantes.",
    "",
    "Côté SOGUASPHAR, la visibilité est relayée via nos supports réseau : réseaux sociaux SOGUASPHAR, site internet et communication via la carte de fidélité auprès de nos 50 000 patients encartés.",
    "",
    "Pour participer, merci de compléter votre retour directement sur le portail partenaire :",
    portalLink(),
    "",
    "Vous pourrez y indiquer le produit partenaire, la description courte destinée à la communication, la quantité, la date de livraison prévisionnelle et la photo du produit.",
    "",
    "Merci par avance pour votre retour.",
    "",
    noReplyNotice(),
    "",
    "Bien cordialement,"
  ].join("\n");
}

function reminderEmailBody() {
  return [
    "Bonjour,",
    "",
    "Je me permets de revenir vers vous concernant votre participation au Calendrier de l'Avent SOGUASPHAR 2026.",
    "",
    "Afin de finaliser votre mise en avant, pouvez-vous compléter ou confirmer les informations demandées sur le portail partenaire ?",
    "",
    portalLink(),
    "",
    "Merci par avance pour votre retour.",
    "",
    noReplyNotice(),
    "",
    "Bien cordialement,"
  ].join("\n");
}

function updateCampaignStatus(item, status) {
  const items = getCampaignLabs();
  const key = labKey(item.labName, item.email);
  const index = items.findIndex((saved) => labKey(saved.labName, saved.email) === key);
  if (index >= 0) {
    items[index].status = status;
  } else {
    items.push({ ...item, status });
  }
  saveCampaignLabs(items);
}

function activeAdminResponse() {
  // Une fenêtre de proposition ouverte sait TOUJOURS quel laboratoire elle regarde
  // (selectedAdminKey). On va chercher SA fiche précisément par cette clé, plutôt que
  // de risquer de récupérer "la toute dernière réponse enregistrée sur tout le site" —
  // qui peut appartenir à un tout autre laboratoire si quelqu'un d'autre a soumis ou
  // modifié sa proposition entre-temps (c'est ce qui pouvait faire "rater" une validation).
  if (selectedAdminKey) {
    return getCampaignLabs().find((item) => labKey(item.labName, item.email) === selectedAdminKey) || null;
  }
  return getSavedResponse();
}

async function persistAdminResponse(response) {
  // On complète avec la fiche déjà connue de CE MÊME laboratoire (jamais avec "la
  // dernière réponse du site", qui peut être celle d'un tout autre laboratoire et
  // contaminerait cette fiche avec des informations qui ne lui appartiennent pas).
  const key = labKey(response.labName, response.email);
  const existing = getSavedResponses()[key] || getCampaignLabs().find((item) => labKey(item.labName, item.email) === key) || {};
  const merged = { ...existing, ...response };
  saveResponse(merged);
  return upsertCampaignLab(merged);
}

function showAdminTablePage() {
  selectedAdminKey = "";
  document.querySelector("#admin-table-page").hidden = false;
  document.querySelector("#proposal-review-heading").hidden = true;
  document.querySelector("#proposal-review-area").hidden = true;
  document.querySelector("#relance-draft").hidden = true;
}

function showProposalPage(item) {
  const proposalUrl = new URL(window.location.href);
  proposalUrl.searchParams.set("proposal", labKey(item.labName, item.email));
  const opened = window.open(proposalUrl.toString(), "_blank", "noopener");
  if (!opened) window.location.href = proposalUrl.toString();
}

function showProposalWindow(item) {
  selectedAdminKey = labKey(item.labName, item.email);
  adminUnlocked = true;
  document.body.classList.add("proposal-window");
  document.querySelector("#back-to-summary").textContent = "Fermer cette fenêtre";
  document.querySelector("#admin-lock").classList.add("unlocked");
  document.querySelector("#admin-content").classList.remove("locked");
  setView("admin");
  document.querySelector("#admin-table-page").hidden = true;
  document.querySelector("#proposal-review-heading").hidden = false;
  document.querySelector("#proposal-review-area").hidden = false;
  document.querySelector("#relance-draft").hidden = true;
  renderResponseSummary(item);
}

function formatDate(value) {
  if (!value) return "À définir";
  return new Intl.DateTimeFormat("fr-FR").format(new Date(`${value}T12:00:00`));
}

function syncFormFromLab() {
  selectedLab.value = "";
  selectedPhoto = null;
  document.querySelectorAll("[data-product-item]").forEach((item, index) => {
    if (index > 0) item.remove();
  });
  productCount = 1;
  document.querySelector("#gift-name").value = "";
  document.querySelector("#contact-email").value = "";
  document.querySelector("#gift-description").value = "";
  document.querySelector("#gift-qty").value = "";
  document.querySelector("#delivery-date").value = "";
  document.querySelector("#gift-photo").value = "";
  document.querySelector("#gift-visual").innerHTML = `<span>Photo exemple</span>`;
  document.querySelector("#gift-visual").classList.add("example-photo");
  document.querySelector("#confirm-check").checked = false;
  updatePreview();
}

function createProductItem(product = {}) {
  productCount += 1;
  const item = document.createElement("div");
  item.className = "product-item";
  item.dataset.productItem = "";
  item.innerHTML = `
    <div class="product-title">
      <strong>Produit ${productCount}</strong>
      <button class="row-action" data-remove-product type="button">Retirer</button>
    </div>
    <label>
      Produit proposé
      <input data-product-name type="text" value="${product.name || ""}">
    </label>
    <label>
      Description produit en quelques mots
      <textarea data-product-description rows="3" maxlength="140">${product.description || ""}</textarea>
      <span class="field-help">1 phrase courte, 140 caractères maximum.</span>
    </label>
    <div class="form-grid">
      <label>
        Quantité confirmée
        <input data-product-qty type="number" min="0" value="${product.qty || ""}">
      </label>
      <label>
        Livraison prévue
        <input data-product-delivery type="date" value="${product.delivery || ""}">
      </label>
    </div>
  `;
  document.querySelector("#product-list").appendChild(item);
}

function getProductsFromForm() {
  return [...document.querySelectorAll("[data-product-item]")].map((item) => ({
    name: item.querySelector("[data-product-name]")?.value.trim() || "",
    description: item.querySelector("[data-product-description]")?.value.trim() || "",
    qty: Number(item.querySelector("[data-product-qty]")?.value || 0),
    delivery: item.querySelector("[data-product-delivery]")?.value || ""
  })).filter((product) => product.name || product.description || product.qty || product.delivery);
}

function fillFormFromSavedResponse(response) {
  if (!response || response.status === "Participation refusée") return;

  selectedLab.value = response.labName || "";
  document.querySelector("#contact-email").value = response.email || "";
  document.querySelectorAll("[data-product-item]").forEach((item, index) => {
    if (index > 0) item.remove();
  });
  productCount = 1;
  const products = response.products?.length ? response.products : [{
    name: response.gift || "",
    description: response.description || "",
    qty: response.qty || "",
    delivery: response.delivery || ""
  }];
  const firstProduct = products[0] || {};
  document.querySelector("#gift-name").value = firstProduct.name || "";
  document.querySelector("#gift-description").value = firstProduct.description || "";
  document.querySelector("#gift-qty").value = firstProduct.qty || "";
  document.querySelector("#delivery-date").value = firstProduct.delivery || "";
  products.slice(1).forEach(createProductItem);
  selectedPhoto = response.photo || null;
  if (selectedPhoto?.dataUrl) {
    document.querySelector("#gift-visual").innerHTML = `<img src="${selectedPhoto.dataUrl}" alt="Photo du produit">`;
    document.querySelector("#gift-visual").classList.remove("example-photo");
  }
  document.querySelector("#confirm-check").checked = Boolean(products.length);
  updatePreview();
}

function renderLabSuccess(response) {
  if (response.status === "Participation refusée") {
    document.querySelector("#lab-response-summary").innerHTML = `
      <h3>${response.labName}</h3>
      <p>${response.email || ""}</p>
      <div class="lab-product-summary">
        <article>
          <span>Statut</span>
          <strong>Participation refusée</strong>
          <p>Votre retour a bien été transmis à SOGUASPHAR.</p>
        </article>
      </div>
    `;
    return;
  }

  const products = response.products?.length ? response.products : [{
    name: response.gift,
    description: response.description,
    qty: response.qty,
    delivery: response.delivery
  }];
  const productHtml = products.map((product, index) => `
    <article>
      <span>Produit ${index + 1}</span>
      <strong>${product.name || "Produit à compléter"}</strong>
      <p>${product.description || "Description à compléter"}</p>
      <dl>
        <div><dt>Quantité</dt><dd>${product.qty || "-"}</dd></div>
        <div><dt>Livraison</dt><dd>${product.delivery ? formatDate(product.delivery) : "À définir"}</dd></div>
      </dl>
    </article>
  `).join("");

  document.querySelector("#lab-response-summary").innerHTML = `
    <h3>${response.labName}</h3>
    <p>${response.email || ""}</p>
    <div class="lab-product-summary">${productHtml}</div>
  `;
}

function showLabSuccess(response) {
  renderLabSuccess(response);
  const isRefusal = response.status === "Participation refusée";
  document.querySelector("#success-title").textContent = isRefusal ? "Refus transmis" : "Réponse envoyée";
  document.querySelector("#success-message").textContent = isRefusal
    ? "Merci, votre refus de participation a bien été transmis à SOGUASPHAR."
    : "Merci, votre retour a bien été transmis à SOGUASPHAR.";
  document.querySelector(".labo-layout").classList.add("is-blurred");
  document.querySelector("#lab-success").hidden = false;
  document.querySelector(".labo-response-zone").scrollIntoView({ behavior: "smooth", block: "center" });
}

function showLabForm() {
  document.querySelector(".labo-layout").classList.remove("is-blurred");
  document.querySelector("#lab-success").hidden = true;
  document.querySelector(".labo-layout").scrollIntoView({ behavior: "smooth", block: "start" });
}

function updatePreview() {
  const title = document.querySelector("#gift-name").value.trim() || "Lait hydratant Atoderm";
  const description = document.querySelector("#gift-description").value.trim() || "Un lait hydratant quotidien pour apaiser et nourrir les peaux sèches pendant les fêtes.";
  const email = document.querySelector("#contact-email").value.trim() || "marie.d@bioderma.fr";
  const qty = document.querySelector("#gift-qty").value || "44";
  const delivery = document.querySelector("#delivery-date").value || "2026-11-08";
  const confirmed = document.querySelector("#confirm-check").checked;
  const count = document.querySelector("#gift-description").value.length;

  document.querySelector("#preview-title").textContent = title;
  document.querySelector("#preview-description").textContent = description;
  document.querySelector("#preview-email").textContent = email;
  document.querySelector("#preview-qty").textContent = qty;
  document.querySelector("#preview-delivery").textContent = formatDate(delivery);
  document.querySelector("#preview-status").textContent = confirmed ? "Participation confirmée" : "En attente";
  document.querySelector("#description-count").textContent = `${count}/140`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 3400);
}

function renderResponseSummary(response = getSavedResponse()) {
  if (response && isDeletedKey(labKey(response.labName, response.email))) response = null;
  const tableBody = document.querySelector(".summary-table tbody");
  const simpleStatus = document.querySelector("#simple-status");
  const statusText = response?.status || "Proposition en attente";
  const statusClassName = statusText === "Validé" ? "ok" : ["À relancer", "Participation refusée"].includes(statusText) ? "risk" : "wait";
  reconcileResponsesIntoCampaign();
  const campaignLabs = getCampaignLabs();
  const savedResponses = getSavedResponses();
  const rows = campaignLabs.map((item) => {
    const saved = savedResponses[labKey(item.labName, item.email)];
    return saved ? { ...item, ...saved } : item;
  });

  if (response) {
    const key = labKey(response.labName, response.email);
    const index = rows.findIndex((item) => labKey(item.labName, item.email) === key);
    const responseRow = {
      labName: response.labName,
      email: response.email,
      gift: response.gift,
      qty: response.qty,
      delivery: response.delivery,
      status: response.status || "Proposition en attente",
      products: response.products || [],
      photo: response.photo || null
    };
    if (index >= 0) {
      rows[index] = { ...rows[index], ...responseRow };
    } else {
      rows.unshift(responseRow);
    }
    // Remarque : on ne réécrit plus le récapitulatif ici. Cette fonction est aussi
    // appelée automatiquement toutes les 2 secondes et au retour sur l'onglet ; si on
    // sauvegardait à chaque fois, une fiche affichée avec des données un peu anciennes
    // dans CE navigateur pouvait écraser une validation plus récente faite ailleurs.
    // La vraie sauvegarde se fait déjà juste après chaque action réelle (proposition
    // envoyée, validation, question, refus) via upsertCampaignLab.
  }

  if (!response || !selectedAdminKey) {
    document.querySelector("#admin-lab-name").textContent = "Aucune réponse";
    document.querySelector("#admin-product").textContent = "En attente";
    document.querySelector("#admin-qty").textContent = "-";
    document.querySelector("#admin-delivery").textContent = "À définir";
    document.querySelector("#admin-email").textContent = "-";
    document.querySelector("#admin-photo").outerHTML = `<div id="admin-photo" class="admin-photo-block empty-photo">Aucune photo transmise</div>`;
    if (simpleStatus) {
      simpleStatus.textContent = "En attente de réponse";
      simpleStatus.className = "status wait";
    }
  } else {
    const selected = activeAdminResponse() || response;
    const selectedStatus = selected.status || statusText;
    const selectedStatusClass = selectedStatus === "Validé" ? "ok" : ["À relancer", "Participation refusée"].includes(selectedStatus) ? "risk" : "wait";
    document.querySelector("#admin-lab-name").textContent = selected.labName;
    document.querySelector("#admin-product").textContent = selected.gift || "En attente";
    document.querySelector("#admin-qty").textContent = selected.qty || "-";
    document.querySelector("#admin-delivery").textContent = selected.delivery ? formatDate(selected.delivery) : "À définir";
    document.querySelector("#admin-email").textContent = selected.email || "-";
    document.querySelector("#admin-photo").outerHTML = `<div id="admin-photo">${photoHtml(selected.photo, "admin-photo-block")}</div>`;
    if (simpleStatus) {
      simpleStatus.textContent = selectedStatus;
      simpleStatus.className = `status ${selectedStatusClass}`;
    }
  }

  updateGiftTracker(rows);

  if (tableBody) {
    if (!rows.length) {
      tableBody.innerHTML = `<tr id="summary-empty-row"><td colspan="8">Aucun laboratoire ajouté pour le moment.</td></tr>`;
      return;
    }

    tableBody.innerHTML = rows.map((item, index) => {
      const itemStatusClass = item.status === "Validé" ? "ok" : ["Participation refusée"].includes(item.status) ? "risk" : "wait";
      const hasProposal = item.gift && !["En attente", "Refus de participation"].includes(item.gift);
      const isFirstStep = ["Invitation à envoyer", "Premier envoi"].includes(item.status || "Premier envoi");
      const action = isFirstStep
        ? `<button class="row-action" data-first-email="${index}" type="button">Premier email</button>`
        : hasProposal || item.status === "Participation refusée"
          ? `<button class="row-action" data-view-proposal="${index}" type="button">Voir proposition</button>`
          : `<button class="row-action" data-row-remind="${index}" type="button">Relancer</button>`;
      const photoAction = item.photo?.dataUrl
        ? `<button class="row-action photo-download" data-download-photo="${index}" type="button">T&eacute;l&eacute;charger</button>`
        : `<span class="muted">-</span>`;
      const deleteAction = `<button class="delete-row-action" data-delete-lab="${index}" type="button" aria-label="Supprimer ${item.labName}" title="Supprimer">🗑</button>`;
      return `
        <tr>
          <td>${item.labName}</td>
          <td>${item.email || "-"}</td>
          <td>${item.gift || "En attente"}</td>
          <td>${item.qty || "-"}</td>
          <td>${item.delivery ? formatDate(item.delivery) : "À définir"}</td>
          <td>${photoAction}</td>
          <td><span class="status ${itemStatusClass}" ${response && labKey(item.labName, item.email) === labKey(response.labName, response.email) ? 'id="summary-status"' : ""}>${item.status || "Premier envoi"}</span></td>
          <td><div class="summary-actions">${action}${deleteAction}</div></td>
        </tr>
      `;
    }).join("");

    document.querySelectorAll("[data-first-email]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = rows[Number(button.dataset.firstEmail)];
        if (!item?.email) {
          showToast("Ajoute un email pour ce laboratoire avant l'envoi.");
          return;
        }
        openGmailDraft(item.email, "Calendrier de l'Avent SOGUASPHAR 2026", firstInvitationEmailBody(item.labName));
        updateCampaignStatus(item, "En attente");
        renderResponseSummary(getSavedResponse());
        showToast(`Premier email ouvert dans Gmail pour ${item.labName}.`);
      });
    });

    document.querySelectorAll("[data-row-remind]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = rows[Number(button.dataset.rowRemind)];
        if (!item?.email) {
          showToast("Ajoute un email pour ce laboratoire avant la relance.");
          return;
        }
        openGmailDraft(item.email, "Relance - Calendrier de l'Avent SOGUASPHAR 2026", reminderEmailBody());
        updateCampaignStatus(item, "En attente");
        renderResponseSummary(getSavedResponse());
        showToast(`Relance ouverte dans Gmail pour ${item.labName}.`);
      });
    });

    document.querySelectorAll("[data-view-proposal]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = rows[Number(button.dataset.viewProposal)];
        showProposalPage(item);
      });
    });

    document.querySelectorAll("[data-download-photo]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = rows[Number(button.dataset.downloadPhoto)];
        downloadPhoto(item);
      });
    });

    document.querySelectorAll("[data-delete-lab]").forEach((button) => {
      button.addEventListener("click", async () => {
        const item = rows[Number(button.dataset.deleteLab)];
        const key = labKey(item.labName, item.email);
        markDeletedKey(key);
        const nextItems = getCampaignLabs().filter((saved) => labKey(saved.labName, saved.email) !== key);
        const savedResponse = getSavedResponse();
        if (savedResponse && labKey(savedResponse.labName, savedResponse.email) === key) {
          localStorage.removeItem("soguaAdventResponse");
        }
        const savedResponses = getSavedResponses();
        delete savedResponses[key];
        localStorage.setItem("soguaAdventResponses", JSON.stringify(savedResponses));
        localStorage.setItem("soguaCampaignLabs", JSON.stringify(nextItems));
        await deleteSharedLab(key);
        await refreshSharedState();
        renderResponseSummary(getSavedResponse());
        showToast(`${item.labName} supprimé du récapitulatif.`);
      });
    });
  }
}

function setView(mode) {
  document.querySelectorAll(".mode-button").forEach((item) => item.classList.remove("active"));
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.body.classList.toggle("admin-mode", mode === "admin");
  document.querySelector(`[data-mode="${mode}"]`)?.classList.add("active");
  document.querySelector(`[data-view="${mode}"]`)?.classList.add("active");

  if (mode === "admin" && !adminUnlocked) {
    adminContent.classList.add("locked");
    adminLock.classList.remove("unlocked");
    adminPassword.focus();
  }

  if (mode === "labo" && !labIdentified) {
    document.body.classList.remove("lab-identified");
  }
}

document.querySelectorAll(".mode-button").forEach((button) => {
  button.addEventListener("click", () => {
    setView(button.dataset.mode);
  });
});

document.querySelectorAll("[data-scroll-target]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.scrollTarget.replace("-view", "");
    setView(mode);
    document.querySelector(`#${button.dataset.scrollTarget}`)?.scrollIntoView({ behavior: "smooth" });
  });
});

entryLabName.addEventListener("input", () => {
  const start = entryLabName.selectionStart;
  const end = entryLabName.selectionEnd;
  entryLabName.value = entryLabName.value.toUpperCase();
  entryLabName.setSelectionRange(start, end);
});

entryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const labName = entryLabName.value.trim().toUpperCase();
  const email = entryEmail.value.trim();
  if (!labName || !email) return;

  labIdentified = true;
  document.body.classList.add("lab-identified");
  setView("labo");
  selectedLab.value = labName;
  document.querySelector("#contact-email").value = email;
  const savedResponse = getSavedResponse();

  upsertCampaignLab({
    labName,
    email,
    status: "Présentation lue"
  });

  if (
    savedResponse &&
    savedResponse.status !== "Participation refusée" &&
    (savedResponse.email === email || savedResponse.labName === labName)
  ) {
    fillFormFromSavedResponse(savedResponse);
    showLabSuccess(savedResponse);
  } else {
    showLabForm();
  }

  updatePreview();
  document.querySelector("#public-hero").scrollIntoView({ behavior: "smooth" });
  showToast("Identification enregistrée. Présentation ouverte.");
});

document.querySelector("#save-campaign-list").addEventListener("click", () => {
  const raw = document.querySelector("#campaign-list").value.trim();
  if (!raw) {
    showToast("Colle au moins un laboratoire et un email.");
    return;
  }

  const items = getCampaignLabs();
  raw.split(/\r?\n/).forEach((line) => {
    const cleaned = line.trim();
    if (!cleaned) return;
    const parts = cleaned.split(/[;\t,]/).map((part) => part.trim()).filter(Boolean);
    const email = parts.find((part) => part.includes("@")) || "";
    const labName = parts.find((part) => part !== email) || cleaned.replace(email, "").trim() || "Laboratoire";
    const key = labKey(labName, email);
    unmarkDeletedKey(key);
    const exists = items.some((item) => labKey(item.labName, item.email) === key);
    if (!exists) {
      items.push({
        labName: labName.toUpperCase(),
        email,
        gift: "",
        qty: "",
        delivery: "",
        status: "Premier envoi"
      });
    }
  });

  saveCampaignLabs(items);
  renderResponseSummary(getSavedResponse());
  showToast("Liste ajoutée au récapitulatif.");
});

["#selected-lab", "#gift-name", "#gift-description", "#gift-qty", "#delivery-date", "#confirm-check", "#contact-email"].forEach((selector) => {
  document.querySelector(selector).addEventListener("input", () => {
    giftForm.classList.remove("example-filled");
    updatePreview();
  });
});

giftForm.addEventListener("input", () => {
  giftForm.classList.remove("example-filled");
  updatePreview();
});

document.querySelector("#add-product").addEventListener("click", () => {
  createProductItem();
  updatePreview();
});

document.querySelector("#product-list").addEventListener("click", (event) => {
  if (!event.target.matches("[data-remove-product]")) return;
  event.target.closest("[data-product-item]")?.remove();
  updatePreview();
});

document.querySelector("#edit-response").addEventListener("click", () => {
  const response = getSavedResponse();
  if (response) fillFormFromSavedResponse(response);
  showLabForm();
});

document.querySelector("#gift-photo").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    selectedPhoto = await resizePhoto(file);
    document.querySelector("#gift-visual").innerHTML = `<img src="${selectedPhoto.dataUrl}" alt="Photo du produit">`;
    document.querySelector("#gift-visual").classList.remove("example-photo");
    showToast("Photo ajoutÃ©e Ã  la proposition.");
  } catch {
    selectedPhoto = null;
    showToast("La photo n'a pas pu Ãªtre lue. Essaie avec un autre fichier.");
  }
});

document.querySelector("#gift-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const products = getProductsFromForm();
  const labName = selectedLab.value.trim();
  const email = document.querySelector("#contact-email").value.trim();

  const response = {
    labName,
    email,
    gift: productSummary(products),
    description: products[0]?.description || "",
    qty: quantitySummary(products),
    delivery: deliverySummary(products),
    products,
    photo: selectedPhoto,
    status: "Proposition en attente"
  };
  const savedResponse = recordLabResponse(response);

  renderResponseSummary(savedResponse);
  showLabSuccess(savedResponse);
  showToast(`Réponse de ${labName} enregistrée dans le suivi SOGUASPHAR.`);
});

document.querySelector("#decline-participation").addEventListener("click", () => {
  const labName = selectedLab.value.trim() || "Laboratoire";
  const email = document.querySelector("#contact-email").value.trim();
  const response = {
    labName,
    email,
    gift: "Refus de participation",
    description: "",
    qty: "",
    delivery: "",
    products: [],
    photo: null,
    status: "Participation refusée"
  };

  const savedResponse = recordLabResponse(response);
  renderResponseSummary(savedResponse);
  showLabSuccess(savedResponse);
  document.querySelector("#preview-status").textContent = "Participation refusée";
  showToast(`Refus de participation enregistré pour ${labName}.`);
});

document.querySelector("#unlock-admin").addEventListener("click", () => {
  if (adminPassword.value !== ADMIN_PASSWORD) {
    lockError.textContent = "Mot de passe incorrect.";
    return;
  }

  adminUnlocked = true;
  lockError.textContent = "";
  adminLock.classList.add("unlocked");
  adminContent.classList.remove("locked");
  showToast("Espace SOGUASPHAR déverrouillé.");
});

adminPassword.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    document.querySelector("#unlock-admin").click();
  }
});

document.querySelector("#simple-approve").addEventListener("click", async () => {
  const response = activeAdminResponse();
  if (!response) {
    showToast("Aucune proposition à valider ici.");
    return;
  }
  response.status = "Validé";
  // On n'affiche "Validé" que si le serveur a VRAIMENT confirmé l'enregistrement —
  // avant, le site l'annonçait tout de suite, même quand ça n'avait pas abouti côté
  // serveur (coupure réseau...), ce qui donnait une fausse impression de succès.
  const button = document.querySelector("#simple-approve");
  button.disabled = true;
  let ok = await persistAdminResponse(response);
  if (!ok) ok = await persistAdminResponse(response); // un deuxième essai avant d'alerter
  button.disabled = false;
  if (ok) {
    const status = document.querySelector("#simple-status");
    status.textContent = "Validé";
    status.className = "status ok";
    renderResponseSummary(response);
    showToast("Proposition validée. Le tableau est mis à jour.");
  } else {
    showToast("⚠️ Impossible d'enregistrer sur le serveur (connexion coupée ?). Rien n'a été validé — réessaie dans un instant.");
  }
});

document.querySelector("#simple-question").addEventListener("click", async () => {
  const message = document.querySelector("#simple-question-text").value.trim();
  if (!message) {
    showToast("Écris la question avant de l'envoyer au laboratoire.");
    return;
  }
  const response = activeAdminResponse();
  const email = response?.email || document.querySelector("#admin-email").textContent;
  let saved = true;
  if (response) {
    response.status = "En attente";
    response.question = message;
    saved = await persistAdminResponse(response);
    if (!saved) saved = await persistAdminResponse(response);
    renderResponseSummary(response);
  }
  const subject = "Retour SOGUASPHAR - Calendrier de l'Avent 2026";
  const portalLink = `${window.location.origin}${window.location.pathname}`;
  const body = [
    "Bonjour,",
    "",
    "Merci pour votre proposition concernant le Calendrier de l'Avent SOGUASPHAR 2026.",
    "",
    "Voici le retour de SOGUASPHAR :",
    `"${message}"`,
    "",
    "Si vous acceptez, modifiez votre retour sur l'application s'il vous plaît. Merci.",
    portalLink,
    "",
    "Merci par avance pour votre retour.",
    "",
    noReplyNotice(),
    "",
    "Bien cordialement,"
  ].join("\n");

  document.querySelector("#relance-to").textContent = email;
  document.querySelector("#relance-subject").textContent = subject;
  document.querySelector("#relance-body").value = body;
  document.querySelector("#relance-draft").hidden = false;
  openGmailDraft(email, subject, body);
  showToast(saved
    ? "Email de question ouvert dans Gmail, prêt à envoyer."
    : "Email ouvert dans Gmail, mais ⚠️ l'enregistrement sur le serveur a échoué (connexion coupée ?) — réessaie dans un instant.");
});

document.querySelector("#simple-remind").addEventListener("click", async () => {
  const response = activeAdminResponse();
  let saved = true;
  if (response) {
    response.status = "En attente";
    saved = await persistAdminResponse(response);
    if (!saved) saved = await persistAdminResponse(response);
    renderResponseSummary(response);
  }
  if (saved) {
    const status = document.querySelector("#simple-status");
    status.textContent = "Relance prête";
    status.className = "status risk";
  }
  const email = response?.email || "marie.d@bioderma.fr";
  const subject = "Relance - Calendrier de l'Avent SOGUASPHAR 2026";
  const body = reminderEmailBody();
  document.querySelector("#relance-to").textContent = email;
  document.querySelector("#relance-subject").textContent = subject;
  document.querySelector("#relance-body").value = body;
  document.querySelector("#relance-draft").hidden = false;
  openGmailDraft(email, subject, body);
  showToast(saved
    ? "Email de relance ouvert dans Gmail, prêt à envoyer."
    : "Email ouvert dans Gmail, mais ⚠️ l'enregistrement sur le serveur a échoué (connexion coupée ?) — réessaie dans un instant.");
});

document.querySelector("#back-to-summary").addEventListener("click", () => {
  if (new URLSearchParams(window.location.search).has("proposal")) {
    window.close();
  }
  showAdminTablePage();
  renderResponseSummary(getSavedResponse());
});

document.querySelector("#copy-relance").addEventListener("click", async () => {
  const email = document.querySelector("#relance-to").textContent;
  const subject = document.querySelector("#relance-subject").textContent;
  const body = document.querySelector("#relance-body").value;
  const text = `À : ${email}\nObjet : ${subject}\n\n${body}`;

  try {
    await navigator.clipboard.writeText(text);
    showToast("Message copié. Tu peux le coller dans ton bon Outlook.");
  } catch {
    document.querySelector("#relance-body").select();
    showToast("Sélectionne le texte puis copie-le dans ton Outlook.");
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === "soguaCampaignLabs" || event.key === "soguaAdventResponse" || event.key === "soguaAdventResponses") {
    renderResponseSummary(getSavedResponse());
  }
});

window.addEventListener("focus", () => {
  if (!new URLSearchParams(window.location.search).has("proposal")) {
    renderResponseSummary(getSavedResponse());
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !new URLSearchParams(window.location.search).has("proposal")) {
    renderResponseSummary(getSavedResponse());
  }
});

window.setInterval(async () => {
  if (!new URLSearchParams(window.location.search).has("proposal") && !document.querySelector("#admin-table-page")?.hidden) {
    await refreshSharedState();
    renderResponseSummary(getSavedResponse());
  }
}, 2000);

async function initApp() {
  await refreshSharedState();
  migrateLastResponseIntoSummary();
  syncFormFromLab();
  renderResponseSummary();

  const proposalKey = new URLSearchParams(window.location.search).get("proposal");
  if (proposalKey) {
    const item = getCampaignLabs().find((lab) => labKey(lab.labName, lab.email) === proposalKey) || getSavedResponse();
    if (item) {
      showProposalWindow(item);
      return;
    }
  }

  showAdminTablePage();
  renderResponseSummary();
}

initApp();
