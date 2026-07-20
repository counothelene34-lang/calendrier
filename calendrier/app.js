const labs = [
  {
    name: "Bioderma",
    contact: "Marie D.",
    email: "marie.d@bioderma.fr",
    read: true,
    response: "confirme",
    gift: "Lait hydratant Atoderm",
    description: "Un lait hydratant quotidien pour apaiser et nourrir les peaux sèches pendant les fêtes.",
    qty: 44,
    delivery: "2026-11-08",
    complete: true,
    review: "validé",
    question: ""
  },
  {
    name: "Nuxe",
    contact: "Paul R.",
    email: "paul.r@nuxe.fr",
    read: true,
    response: "incomplet",
    gift: "Duo solaire parfumant",
    description: "Un duo parfumé pour prolonger l'esprit vacances avec une routine sensorielle.",
    qty: 44,
    delivery: "",
    complete: false,
    review: "à vérifier",
    question: "Pouvez-vous préciser la date de livraison prévue ?"
  },
  {
    name: "Uriage",
    contact: "Claire B.",
    email: "claire.b@uriage.fr",
    read: false,
    response: "non-repondu",
    gift: "",
    description: "",
    qty: 0,
    delivery: "",
    complete: false,
    review: "en attente",
    question: ""
  },
  {
    name: "Mustela",
    contact: "Equipe trade",
    email: "trade@mustela.fr",
    read: true,
    response: "confirme",
    gift: "Kit bébé voyage",
    description: "Un kit pratique pour accompagner les soins bébé lors des déplacements de fin d'année.",
    qty: 50,
    delivery: "2026-10-28",
    complete: true,
    review: "validé",
    question: ""
  },
  {
    name: "SVR",
    contact: "Anais L.",
    email: "anais.l@svr.fr",
    read: true,
    response: "non-repondu",
    gift: "",
    description: "",
    qty: 0,
    delivery: "",
    complete: false,
    review: "en attente",
    question: ""
  },
  {
    name: "Saforelle",
    contact: "Service marketing",
    email: "marketing@saforelle.fr",
    read: true,
    response: "incomplet",
    gift: "Soin lavant doux",
    description: "Un soin lavant doux pour respecter l'équilibre intime au quotidien.",
    qty: 30,
    delivery: "2026-11-15",
    complete: false,
    review: "question envoyée",
    question: "La quantité indiquée est de 30. Pouvez-vous confirmer si 44 cadeaux sont possibles ?"
  }
];

let currentFilter = "all";

const table = document.querySelector("#labs-table");
const search = document.querySelector("#search");
const selectedLab = document.querySelector("#selected-lab");
const giftForm = document.querySelector("#gift-form");
const entryForm = document.querySelector("#entry-form");
const entryLabName = document.querySelector("#entry-lab-name");
const entryEmail = document.querySelector("#entry-email");
const reviewLab = document.querySelector("#review-lab");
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

const statusLabels = {
  "confirme": "Confirmé",
  "incomplet": "À compléter",
  "non-repondu": "Non répondu"
};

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

function applySharedState(state) {
  if (!state) return;
  applyingSharedState = true;
  const deletedSource = Array.isArray(state.deletedKeys) ? state.deletedKeys : getDeletedKeys();
  const deleted = new Set(deletedSource.map((key) => String(key).trim().toLowerCase()).filter(Boolean));
  saveDeletedKeys([...deleted]);

  const byKey = new Map();
  if (Array.isArray(state.campaignLabs)) {
    [...getCampaignLabs(), ...state.campaignLabs].forEach((item) => {
      const key = labKey(item.labName, item.email);
      if (key && !deleted.has(key)) byKey.set(key, { ...(byKey.get(key) || {}), ...item });
    });
    localStorage.setItem("soguaCampaignLabs", JSON.stringify([...byKey.values()]));
  }

  if (state.responses && typeof state.responses === "object") {
    const responses = { ...getSavedResponses(), ...state.responses };
    Object.keys(responses).forEach((key) => {
      if (deleted.has(key)) delete responses[key];
    });
    localStorage.setItem("soguaAdventResponses", JSON.stringify(responses));
  }

  if (state.lastResponse && !deleted.has(labKey(state.lastResponse.labName, state.lastResponse.email))) {
    localStorage.setItem("soguaAdventResponse", JSON.stringify(state.lastResponse));
  } else if (state.lastResponse === null || deleted.has(labKey(getSavedResponse()?.labName, getSavedResponse()?.email))) {
    localStorage.removeItem("soguaAdventResponse");
  }
  applyingSharedState = false;
}

async function persistSharedState() {
  if (applyingSharedState) return;
  try {
    const response = await fetch("api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(localStateSnapshot())
    });
    if (response.ok) {
      restoreKeysForNextPersist.clear();
      applySharedState(await response.json());
    }
  } catch {
    // Static fallback: localStorage still works when the API server is not running.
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
  unmarkDeletedKey(labKey(response.labName, response.email));
  localStorage.setItem("soguaAdventResponse", JSON.stringify(response));
  const responses = getSavedResponses();
  responses[labKey(response.labName, response.email)] = response;
  localStorage.setItem("soguaAdventResponses", JSON.stringify(responses));
  persistSharedState();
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
      items[index] = { ...items[index], ...response };
    } else {
      items.push(response);
    }
    changed = true;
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
  upsertCampaignLab(response);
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
  persistSharedState();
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
    photo: update.photo || null
  };

  if (index >= 0) {
    items[index] = { ...items[index], ...next };
  } else {
    items.push(next);
  }
  saveCampaignLabs(items);
  return items;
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
  const saved = getSavedResponse();
  if (saved && (!selectedAdminKey || labKey(saved.labName, saved.email) === selectedAdminKey)) {
    return saved;
  }
  return getCampaignLabs().find((item) => labKey(item.labName, item.email) === selectedAdminKey) || null;
}

function persistAdminResponse(response) {
  const saved = getSavedResponse();
  const merged = { ...saved, ...response };
  saveResponse(merged);
  upsertCampaignLab(merged);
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

function statusClass(response) {
  if (response === "confirme") return "ok";
  if (response === "incomplet") return "wait";
  return "risk";
}

function reviewClass(review) {
  if (review === "validé") return "ok";
  if (review === "question envoyée" || review === "à vérifier") return "wait";
  return "risk";
}

function renderMetrics() {
  document.querySelector("#metric-invited").textContent = labs.length;
  document.querySelector("#metric-read").textContent = labs.filter((lab) => lab.read).length;
  document.querySelector("#metric-confirmed").textContent = labs.filter((lab) => lab.response === "confirme").length;
  document.querySelector("#metric-complete").textContent = labs.filter((lab) => lab.complete).length;
}

function filteredLabs() {
  const term = search.value.trim().toLowerCase();
  return labs.filter((lab) => {
    const filterMatch =
      currentFilter === "all" ||
      lab.response === currentFilter ||
      (currentFilter === "incomplet" && !lab.complete && lab.response !== "non-repondu");

    const text = `${lab.name} ${lab.contact} ${lab.gift} ${statusLabels[lab.response]}`.toLowerCase();
    return filterMatch && text.includes(term);
  });
}

function renderTable() {
  table.innerHTML = filteredLabs()
    .map((lab, index) => {
      const originalIndex = labs.indexOf(lab);
      return `
        <tr>
          <td>
            <div class="lab-name">${lab.name}</div>
            <div class="muted">${lab.contact}</div>
          </td>
          <td><span class="status ${lab.read ? "ok" : "risk"}">${lab.read ? "Lu" : "Non lu"}</span></td>
          <td><span class="status ${statusClass(lab.response)}">${statusLabels[lab.response]}</span></td>
          <td>${lab.gift || "<span class=\"muted\">En attente</span>"}</td>
          <td>${lab.qty || "<span class=\"muted\">-</span>"}</td>
          <td>${formatDate(lab.delivery)}</td>
          <td><span class="status ${reviewClass(lab.review)}">${lab.review}</span></td>
          <td>
            <div class="row-actions">
              <button class="row-action" data-select-review="${originalIndex}">Traiter</button>
              <button class="row-action" data-remind="${originalIndex}">Relancer</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  if (!table.innerHTML) {
    table.innerHTML = `<tr><td colspan="8">Aucun laboratoire ne correspond à ce filtre.</td></tr>`;
  }

  document.querySelectorAll("[data-remind]").forEach((button) => {
    button.addEventListener("click", () => {
      const lab = labs[Number(button.dataset.remind)];
      showToast(`Relance préparée pour ${lab.name} à ${lab.email}.`);
    });
  });

  document.querySelectorAll("[data-select-review]").forEach((button) => {
    button.addEventListener("click", () => {
      reviewLab.value = button.dataset.selectReview;
      syncReviewPanel();
      document.querySelector(".admin-review").scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
}

function renderLabOptions() {
  reviewLab.innerHTML = labs
    .map((lab, index) => `<option value="${index}">${lab.name}</option>`)
    .join("");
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

function syncReviewPanel() {
  const lab = labs[Number(reviewLab.value)];
  document.querySelector("#review-email").textContent = `Notification prévue à ${lab.email}`;
  document.querySelector("#review-message").value = lab.question || "";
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
    const savedIndex = campaignLabs.findIndex((item) => labKey(item.labName, item.email) === key);
    if (savedIndex >= 0) {
      campaignLabs[savedIndex] = { ...campaignLabs[savedIndex], ...responseRow };
      saveCampaignLabs(campaignLabs);
    }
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

  labs[0].name = labName;
  labs[0].email = email;
  labs[0].read = true;
  labs[0].response = "non-repondu";
  labs[0].review = "en attente";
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

  renderMetrics();
  renderTable();
  syncReviewPanel();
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

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    currentFilter = button.dataset.filter;
    renderTable();
  });
});

search.addEventListener("input", renderTable);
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

reviewLab.addEventListener("change", syncReviewPanel);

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
  const lab = labs[0];
  const products = getProductsFromForm();
  lab.name = selectedLab.value.trim() || lab.name;
  lab.gift = productSummary(products);
  lab.email = document.querySelector("#contact-email").value.trim();
  lab.description = products[0]?.description || "";
  lab.qty = quantitySummary(products);
  lab.delivery = deliverySummary(products);
  lab.read = true;
  lab.response = document.querySelector("#confirm-check").checked ? "confirme" : "incomplet";
  lab.complete = Boolean(lab.email && products.length && products.every((product) => product.name && product.description && product.qty >= 44 && product.delivery) && lab.response === "confirme");
  lab.review = lab.complete ? "à vérifier" : "en attente";

  const response = {
    labName: lab.name,
    email: lab.email,
    gift: productSummary(products),
    description: products[0]?.description || "",
    qty: quantitySummary(products),
    delivery: deliverySummary(products),
    products,
    photo: selectedPhoto,
    status: "Proposition en attente"
  };
  const savedResponse = recordLabResponse(response);

  renderMetrics();
  renderTable();
  syncReviewPanel();
  renderResponseSummary(savedResponse);
  showLabSuccess(savedResponse);
  showToast(`Réponse de ${lab.name} enregistrée dans le suivi SOGUASPHAR.`);
});

document.querySelector("#decline-participation").addEventListener("click", () => {
  const labName = selectedLab.value.trim() || labs[0].name || "Laboratoire";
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

  labs[0].name = labName;
  labs[0].email = email;
  labs[0].read = true;
  labs[0].response = "non-repondu";
  labs[0].complete = false;
  labs[0].review = "refus";

  const savedResponse = recordLabResponse(response);
  renderMetrics();
  renderTable();
  syncReviewPanel();
  renderResponseSummary(savedResponse);
  showLabSuccess(savedResponse);
  document.querySelector("#preview-status").textContent = "Participation refusée";
  showToast(`Refus de participation enregistré pour ${labName}.`);
});

document.querySelector("#send-reminders").addEventListener("click", () => {
  const count = labs.filter((lab) => lab.response === "non-repondu").length;
  showToast(`${count} relances prêtes pour les laboratoires sans réponse.`);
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

document.querySelector("#approve-gift").addEventListener("click", () => {
  const lab = labs[Number(reviewLab.value)];
  lab.review = "validé";
  lab.question = "";
  document.querySelector("#review-message").value = "";
  renderTable();
  showToast(`Fiche cadeau validée. Email de confirmation prêt pour ${lab.email}.`);
});

document.querySelector("#ask-question").addEventListener("click", () => {
  const lab = labs[Number(reviewLab.value)];
  const message = document.querySelector("#review-message").value.trim();
  if (!message) {
    showToast("Ajoute une question avant de répondre au laboratoire.");
    return;
  }
  lab.review = "question envoyée";
  lab.question = message;
  renderTable();
  showToast(`Question prête à envoyer à ${lab.email}.`);
});

document.querySelector("#simple-approve").addEventListener("click", () => {
  const status = document.querySelector("#simple-status");
  status.textContent = "Validé";
  status.className = "status ok";
  const response = activeAdminResponse();
  if (response) {
    response.status = "Validé";
    persistAdminResponse(response);
    renderResponseSummary(response);
  }
  showToast("Proposition validée. Le tableau est mis à jour.");
});

document.querySelector("#simple-question").addEventListener("click", () => {
  const message = document.querySelector("#simple-question-text").value.trim();
  if (!message) {
    showToast("Écris la question avant de l'envoyer au laboratoire.");
    return;
  }
  const response = activeAdminResponse();
  const email = response?.email || document.querySelector("#admin-email").textContent;
  if (response) {
    response.status = "En attente";
    response.question = message;
    persistAdminResponse(response);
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
  showToast("Email de question ouvert dans Gmail, prêt à envoyer.");
});

document.querySelector("#simple-remind").addEventListener("click", () => {
  const status = document.querySelector("#simple-status");
  status.textContent = "Relance prête";
  status.className = "status risk";
  const response = activeAdminResponse();
  if (response) {
    response.status = "En attente";
    persistAdminResponse(response);
    renderResponseSummary(response);
  }
  const email = response?.email || "marie.d@bioderma.fr";
  const subject = "Relance - Calendrier de l'Avent SOGUASPHAR 2026";
  const body = reminderEmailBody();
  document.querySelector("#relance-to").textContent = email;
  document.querySelector("#relance-subject").textContent = subject;
  document.querySelector("#relance-body").value = body;
  document.querySelector("#relance-draft").hidden = false;
  openGmailDraft(email, subject, body);
  showToast("Email de relance ouvert dans Gmail, prêt à envoyer.");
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
  renderMetrics();
  renderLabOptions();
  syncFormFromLab();
  syncReviewPanel();
  renderTable();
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
