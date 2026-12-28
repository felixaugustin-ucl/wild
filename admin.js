const loginPanel = document.querySelector("#login-panel");
const dashboard = document.querySelector("#dashboard");
const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const passwordInput = document.querySelector("#password");
const logoutButton = document.querySelector("#logout-button");
const dashboardStatus = document.querySelector("#dashboard-status");
const summary = document.querySelector("#summary");
const registrationsBody = document.querySelector("#registrations-body");
const faqEditorList = document.querySelector("#faq-editor-list");
const addFaqButton = document.querySelector("#add-faq-button");
const saveFaqButton = document.querySelector("#save-faq-button");
const faqStatus = document.querySelector("#faq-status");
let proposalByRegistration = new Map();
let faqDraft = [];

let password = sessionStorage.getItem("wild-admin-password") || "";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function createTextCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  return cell;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-admin-password": password,
      ...(options.headers || {})
    }
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Aktion fehlgeschlagen.");
  return payload;
}

function renderSummary(registrations) {
  const counts = {
    total: registrations.length,
    confirmed: registrations.filter((row) => row.status === "confirmed").length,
    pending: registrations.filter((row) => row.status === "pending").length,
    rejected: registrations.filter((row) => row.status === "rejected").length
  };
  const fundsCollected = registrations
    .filter((row) => row.status === "confirmed")
    .reduce((total, row) => total + (Number(row.amount) || 0), 0);
  const pendingFunds = registrations
    .filter((row) => row.status === "pending")
    .reduce((total, row) => total + (Number(row.amount) || 0), 0);
  summary.replaceChildren();

  for (const [key, label] of [
    ["total", "Gesamt"],
    ["pending", "Ausstehend"],
    ["pendingFunds", "Ausstehender Betrag"],
    ["confirmed", "Bestätigt"],
    ["rejected", "Abgelehnt"],
    ["funds", "Einnahmen"]
  ]) {
    const card = document.createElement("article");
    card.className = "summary-card";
    const strong = document.createElement("strong");
    strong.textContent = ["funds", "pendingFunds"].includes(key)
      ? new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(
          key === "funds" ? fundsCollected : pendingFunds
        )
      : String(counts[key]);
    const span = document.createElement("span");
    span.textContent = label;
    card.append(strong, span);
    summary.append(card);
  }
}

function actionButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `action-button ${className}`;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function renderRegistrations(registrations) {
  registrationsBody.replaceChildren();
  renderSummary(registrations);

  for (const registration of registrations) {
    const row = document.createElement("tr");
    const proposal = proposalByRegistration.get(registration.id);
    row.append(createTextCell(`${registration.first_name} ${registration.last_name}`));

    const phoneCell = document.createElement("td");
    const phoneLink = document.createElement("a");
    phoneLink.className = "phone-link";
    phoneLink.href = `tel:${registration.phone}`;
    phoneLink.textContent = registration.phone;
    phoneCell.append(phoneLink);
    row.append(phoneCell);

    row.append(createTextCell(registration.slot));
    row.append(createTextCell(registration.amount ? `${registration.amount} €` : "—"));

    const statusCell = document.createElement("td");
    const statusPill = document.createElement("span");
    statusPill.className = `status-pill status-${registration.status}`;
    statusPill.textContent = registration.status;
    statusCell.append(statusPill);
    if (proposal) {
      const proposalPill = document.createElement("span");
      proposalPill.className = proposal.proposed_status === "confirmed"
        ? "proposal-pill proposal-confirmed"
        : "proposal-pill proposal-rejected";
      proposalPill.textContent = proposal.proposed_status === "confirmed"
        ? "Majd: approve asap"
        : "Majd: reject";
      statusCell.append(document.createElement("br"), proposalPill);
    }

    row.append(statusCell);

    row.append(createTextCell(formatDate(registration.created_at)));

    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "actions";

    const confirmButton = actionButton("Bestätigen", "action-confirm", async () => {
      await updateRegistration("/api/admin/confirm", registration.id, "Bestätigt");
    });
    confirmButton.disabled = registration.status === "confirmed";

    const rejectButton = actionButton("Ablehnen", "", async () => {
      if (!window.confirm(`Anmeldung von ${registration.first_name} ${registration.last_name} ablehnen?`)) return;
      await updateRegistration("/api/admin/reject", registration.id, "Abgelehnt");
    });
    rejectButton.disabled = registration.status === "rejected";

    actions.append(confirmButton, rejectButton);
    const deleteButton = actionButton("Löschen", "", async () => {
      if (!window.confirm(`Anmeldung von ${registration.first_name} ${registration.last_name} endgültig löschen?`)) return;
      await deleteRegistration(registration.id);
    });
    actions.append(deleteButton);
    if (!registration.phone) {
      const phoneButton = actionButton("Telefon hinzufügen", "", async () => {
        const phone = window.prompt(`Telefonnummer für ${registration.first_name} ${registration.last_name}`);
        if (!phone) return;
        await updatePhoneRegistration(registration.id, phone);
      });
      actions.append(phoneButton);
    }
    if (registration.status === "rejected") {
      const resetButton = actionButton("Zurücksetzen", "", async () => {
        if (!window.confirm(`Ablehnung für ${registration.first_name} ${registration.last_name} zurücksetzen?`)) return;
        await updateRegistration("/api/admin/reset", registration.id, "Auf ausstehend zurückgesetzt");
      });
      actions.append(resetButton);
    }
    actionsCell.append(actions);
    row.append(actionsCell);
    registrationsBody.append(row);
  }
}

function moveFaq(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= faqDraft.length) return;
  [faqDraft[index], faqDraft[target]] = [faqDraft[target], faqDraft[index]];
  renderFaqEditor();
}

function renderFaqEditor() {
  faqEditorList.replaceChildren();
  if (!faqDraft.length) {
    const empty = document.createElement("p");
    empty.className = "faq-empty";
    empty.textContent = "Noch keine FAQs. Füge die erste Frage hinzu.";
    faqEditorList.append(empty);
    return;
  }

  faqDraft.forEach((faq, index) => {
    const editor = document.createElement("article");
    editor.className = "faq-editor";

    const topLine = document.createElement("div");
    topLine.className = "faq-editor-topline";
    const number = document.createElement("span");
    number.className = "faq-number";
    number.textContent = `FAQ ${index + 1} von ${faqDraft.length}`;
    const actions = document.createElement("div");
    actions.className = "faq-editor-actions";
    const up = actionButton("↑", "", () => moveFaq(index, -1));
    up.setAttribute("aria-label", "FAQ nach oben verschieben");
    up.disabled = index === 0;
    const down = actionButton("↓", "", () => moveFaq(index, 1));
    down.setAttribute("aria-label", "FAQ nach unten verschieben");
    down.disabled = index === faqDraft.length - 1;
    const remove = actionButton("Entfernen", "", () => {
      faqDraft.splice(index, 1);
      renderFaqEditor();
    });
    actions.append(up, down, remove);
    topLine.append(number, actions);

    const questionField = document.createElement("div");
    questionField.className = "faq-field";
    const questionLabel = document.createElement("label");
    questionLabel.htmlFor = `faq-question-${index}`;
    questionLabel.textContent = "Frage";
    const questionInput = document.createElement("input");
    questionInput.id = questionLabel.htmlFor;
    questionInput.type = "text";
    questionInput.maxLength = 240;
    questionInput.value = faq.question;
    questionInput.addEventListener("input", () => {
      faq.question = questionInput.value;
    });
    questionField.append(questionLabel, questionInput);

    const answerField = document.createElement("div");
    answerField.className = "faq-field";
    const answerLabel = document.createElement("label");
    answerLabel.htmlFor = `faq-answer-${index}`;
    answerLabel.textContent = "Antwort";
    const answerInput = document.createElement("textarea");
    answerInput.id = answerLabel.htmlFor;
    answerInput.maxLength = 4000;
    answerInput.value = faq.answer;
    answerInput.addEventListener("input", () => {
      faq.answer = answerInput.value;
    });
    answerField.append(answerLabel, answerInput);

    editor.append(topLine, questionField, answerField);
    faqEditorList.append(editor);
  });
}

async function loadFaqs() {
  faqStatus.textContent = "FAQs laden...";
  try {
    const payload = await api("/api/faqs");
    faqDraft = (payload.faqs || []).map((faq) => ({
      question: String(faq.question || ""),
      answer: String(faq.answer || "")
    }));
    renderFaqEditor();
    faqStatus.textContent = "";
  } catch (error) {
    faqStatus.textContent = error.message;
  }
}

async function saveFaqs() {
  const invalidIndex = faqDraft.findIndex(
    (faq) => !faq.question.trim() || !faq.answer.trim()
  );
  if (invalidIndex !== -1) {
    faqStatus.textContent = `FAQ ${invalidIndex + 1}: Frage und Antwort dürfen nicht leer sein.`;
    return;
  }

  saveFaqButton.disabled = true;
  faqStatus.textContent = "Speichern...";
  try {
    const payload = await api("/api/admin/faqs", {
      method: "PUT",
      body: JSON.stringify({ faqs: faqDraft })
    });
    faqDraft = payload.faqs;
    renderFaqEditor();
    faqStatus.textContent = "FAQs gespeichert. Die Website ist direkt aktualisiert.";
  } catch (error) {
    faqStatus.textContent = error.message;
  } finally {
    saveFaqButton.disabled = false;
  }
}

async function updateRegistration(path, id, successText) {
  try {
    dashboardStatus.textContent = "";
    await api(path, {
      method: "POST",
      body: JSON.stringify({ password, id })
    });
    dashboardStatus.textContent = successText;
    await loadRegistrations();
  } catch (error) {
    dashboardStatus.textContent = error.message;
  }
}

async function updatePhoneRegistration(id, phone) {
  try {
    dashboardStatus.textContent = "";
    await api("/api/admin/update-phone", {
      method: "POST",
      body: JSON.stringify({ password, id, phone })
    });
    dashboardStatus.textContent = "Telefonnummer gespeichert";
    await loadRegistrations();
  } catch (error) {
    dashboardStatus.textContent = error.message;
  }
}

async function deleteRegistration(id) {
  try {
    dashboardStatus.textContent = "";
    await api("/api/admin/delete", {
      method: "POST",
      body: JSON.stringify({ password, id })
    });
    dashboardStatus.textContent = "Anmeldung gelöscht";
    await loadRegistrations();
  } catch (error) {
    dashboardStatus.textContent = error.message;
  }
}

async function loadRegistrations() {
  try {
    const [registrationsPayload, proposalsPayload] = await Promise.all([
      api("/api/registrations"),
      api("/api/admin/proposals")
    ]);
    proposalByRegistration = new Map(
      (proposalsPayload.proposals || []).map((proposal) => [proposal.registration_id, proposal])
    );
    renderRegistrations(registrationsPayload.registrations || []);
    dashboardStatus.textContent = proposalsPayload.proposals?.length
      ? "Majd hat offene Vorschläge."
      : "";
  } catch (error) {
    if (error.message === "Unauthorized") {
      sessionStorage.removeItem("wild-admin-password");
      password = "";
      showLogin();
    }
    dashboardStatus.textContent = error.message;
  }
}

function showDashboard() {
  loginPanel.hidden = true;
  dashboard.hidden = false;
  loadRegistrations();
  loadFaqs();
}

function showLogin() {
  dashboard.hidden = true;
  loginPanel.hidden = false;
  passwordInput.value = "";
  passwordInput.focus();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  password = passwordInput.value;
  loginStatus.textContent = "Prüfe...";
  try {
    const payload = await api("/api/registrations");
    sessionStorage.setItem("wild-admin-password", password);
    loginStatus.textContent = "";
    renderRegistrations(payload.registrations || []);
    showDashboard();
  } catch (error) {
    loginStatus.textContent = error.message === "Unauthorized"
      ? "Passwort falsch."
      : error.message;
  }
});

logoutButton.addEventListener("click", () => {
  sessionStorage.removeItem("wild-admin-password");
  password = "";
  showLogin();
});

addFaqButton.addEventListener("click", () => {
  faqDraft.push({ question: "", answer: "" });
  renderFaqEditor();
  faqEditorList.querySelector("article:last-child input")?.focus();
});

saveFaqButton.addEventListener("click", saveFaqs);

if (password) {
  showDashboard();
} else {
  showLogin();
}
