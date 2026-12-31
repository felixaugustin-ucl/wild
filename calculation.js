const loginPanel = document.querySelector("#login-panel");
const calculator = document.querySelector("#calculator");
const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const passwordInput = document.querySelector("#password");
const logoutButton = document.querySelector("#logout-button");
const participantSlider = document.querySelector("#participant-slider");
const participantCount = document.querySelector("#participant-count");
const pendingToggle = document.querySelector("#pending-toggle");
const fixedExpenseForm = document.querySelector("#fixed-expense-form");
const fixedExpenseName = document.querySelector("#fixed-expense-name");
const fixedExpenseAmount = document.querySelector("#fixed-expense-amount");
const fixedExpenseList = document.querySelector("#fixed-expense-list");
const fixedExpenseStatus = document.querySelector("#fixed-expense-status");
const fixedExpenseRetry = document.querySelector("#fixed-expense-retry");
const sessionKey = "wild-calculation-access";
const passwordKey = "wild-calculation-password";
const passwordHash = "bc105b6a1dfce9b5ad6a2e9b9f9dad98888a6f0e6bff7d64bee58eb3d59d1279";
const calculationConfig = window.wildCalculationConfig;

const constants = {
  confirmedGuests: 0,
  confirmedIncome: 0,
  confirmedFoodGuests: 0,
  pendingGuests: 0,
  pendingIncome: 0,
  pendingFoodGuests: 0,
  bidWeights: []
};
let fixedExpenses = [];
let fixedExpensesVersion = null;
let fixedExpensesDirty = false;
let fixedExpensesSaving = false;
let fixedExpensesConflict = false;
let fixedExpensesSaveTimer;
let registrationPassword = sessionStorage.getItem(passwordKey) || "";

const euro = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const percent = new Intl.NumberFormat("de-DE", {
  style: "percent",
  maximumFractionDigits: 0
});
const decimal = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function formatSignedEuro(value) {
  if (Math.abs(value) < .5) return "0 €";
  return `${value > 0 ? "+" : "−"}${euro.format(Math.abs(value)).replace(" ", " ")}`;
}

async function hashPassword(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function selectedFixedCosts() {
  return fixedExpenses.reduce(
    (sum, expense) => sum + (expense.included ? Number(expense.amount) || 0 : 0),
    0
  );
}

async function loadFixedExpenses() {
  const response = await fetch("/api/analytics/fixed-expenses", {
    headers: { "x-analytics-password": registrationPassword }
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Fixkosten konnten nicht geladen werden.");
  fixedExpenses = payload.expenses;
  fixedExpensesVersion = payload.version;
  fixedExpensesDirty = false;
  fixedExpensesConflict = false;
  fixedExpenseStatus.textContent = "";
  fixedExpenseRetry.hidden = true;
  renderFixedExpenses();
  update();
}

function persistFixedExpenses() {
  fixedExpensesDirty = true;
  if (fixedExpensesConflict) return;
  fixedExpenseStatus.hidden = false;
  fixedExpenseStatus.textContent = "Fixkosten werden gespeichert …";
  fixedExpenseRetry.hidden = true;
  clearTimeout(fixedExpensesSaveTimer);
  fixedExpensesSaveTimer = setTimeout(saveFixedExpenses, 500);
}

async function saveFixedExpenses() {
  if (fixedExpensesSaving || !fixedExpensesDirty || fixedExpensesConflict) return;
  fixedExpensesSaving = true;
  try {
    while (fixedExpensesDirty) {
      fixedExpensesDirty = false;
      const response = await fetch("/api/analytics/fixed-expenses", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          "x-analytics-password": registrationPassword
        },
        body: JSON.stringify({ expenses: fixedExpenses, version: fixedExpensesVersion })
      });
      const payload = await response.json();
      if (!response.ok) {
        fixedExpensesConflict = response.status === 409;
        throw new Error(payload.error || "Fixkosten konnten nicht gespeichert werden.");
      }
      fixedExpensesVersion = payload.version;
    }
    fixedExpenseStatus.textContent = "Fixkosten gespeichert.";
  } catch (error) {
    fixedExpensesDirty = true;
    fixedExpenseStatus.hidden = false;
    fixedExpenseStatus.textContent = `Nicht gespeichert: ${error.message}`;
    fixedExpenseRetry.hidden = fixedExpensesConflict;
  } finally {
    fixedExpensesSaving = false;
  }
}

function newFixedExpenseId() {
  return globalThis.crypto?.randomUUID?.()
    || `expense-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function renderFixedExpenses() {
  fixedExpenseList.replaceChildren();
  fixedExpenses.forEach((expense) => {
    const row = document.createElement("div");
    row.className = "managed-expense-row";

    const name = document.createElement("input");
    name.className = "expense-name-input";
    name.value = expense.name;
    name.maxLength = 60;
    name.setAttribute("aria-label", "Bezeichnung der Fixkosten");
    name.addEventListener("input", () => {
      expense.name = name.value.trim() || "Fixkosten";
      persistFixedExpenses();
      update();
    });

    const note = document.createElement("input");
    note.className = "expense-note-input";
    note.value = expense.note;
    note.maxLength = 100;
    note.placeholder = "Notiz";
    note.setAttribute("aria-label", `Notiz für ${expense.name}`);
    note.addEventListener("input", () => {
      expense.note = note.value.trim();
      persistFixedExpenses();
    });

    const amount = document.createElement("label");
    amount.className = "expense-amount-input";
    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.min = "0";
    amountInput.max = "10000";
    amountInput.step = "0.01";
    amountInput.value = String(expense.amount);
    amountInput.setAttribute("aria-label", `Betrag ${expense.name}`);
    const currency = document.createElement("span");
    currency.textContent = "€";
    amount.append(amountInput, currency);
    amountInput.addEventListener("input", () => {
      expense.amount = Math.max(0, Number(amountInput.value) || 0);
      persistFixedExpenses();
      update();
    });

    const includedLabel = document.createElement("label");
    includedLabel.className = "expense-included";
    const included = document.createElement("input");
    included.type = "checkbox";
    included.checked = expense.included;
    included.setAttribute("aria-label", `${expense.name} einbeziehen`);
    const toggle = document.createElement("span");
    toggle.className = "toggle";
    toggle.setAttribute("aria-hidden", "true");
    includedLabel.append(included, toggle);
    included.addEventListener("change", () => {
      expense.included = included.checked;
      persistFixedExpenses();
      update();
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-expense";
    removeButton.setAttribute("aria-label", `${expense.name} entfernen`);
    removeButton.textContent = "×";
    removeButton.addEventListener("click", () => {
      if (!window.confirm(`„${expense.name}“ löschen?`)) return;
      fixedExpenses = fixedExpenses.filter((item) => item.id !== expense.id);
      persistFixedExpenses();
      renderFixedExpenses();
      update();
    });

    row.append(name, note, amount, includedLabel, removeButton);
    fixedExpenseList.append(row);
  });
}

function expectedAdditionalIncome(additionalGuests) {
  if (!constants.bidWeights.length) return 0;
  const expectedBid = constants.bidWeights.reduce(
    (sum, bid) => sum + bid.amount * bid.weight,
    0
  );
  return additionalGuests * expectedBid;
}

function foodBillTotals() {
  const bill = calculationConfig.foodBill;
  const net = bill.items.reduce((sum, item) => sum + item.netAmount, 0);
  const gross = Math.round(net * (1 + bill.vatRate) * 100) / 100;
  return { net, vat: gross - net, gross };
}

function drinkCostPerGuest() {
  return calculationConfig.beverages.reduce(
    (sum, beverage) => sum + beverage.quantityPerGuest * beverage.unitPrice, 0
  );
}

function variableCostForGuests(drinkGuests) {
  const foodCost = foodBillTotals().gross;
  const drinkCost = drinkGuests * drinkCostPerGuest();
  return { total: foodCost + drinkCost, foodCost, drinkCost };
}

function model(additionalGuests) {
  const includedPendingGuests = pendingToggle.checked ? constants.pendingGuests : 0;
  const includedPendingFoodGuests = pendingToggle.checked ? constants.pendingFoodGuests : 0;
  const baseIncome = constants.confirmedIncome + (pendingToggle.checked ? constants.pendingIncome : 0);
  const guests = constants.confirmedGuests + includedPendingGuests + additionalGuests;
  const foodGuests = constants.confirmedFoodGuests + includedPendingFoodGuests;
  const variableCosts = variableCostForGuests(guests);
  const costs = selectedFixedCosts() + variableCosts.total;
  const expectedIncome = baseIncome + expectedAdditionalIncome(additionalGuests);
  return {
    guests,
    foodGuests,
    drinkGuests: guests,
    costs,
    expectedIncome,
    result: expectedIncome - costs,
    baseIncome,
    variableCosts
  };
}

function outcomeDistribution(additionalGuests, calculation) {
  if (!constants.bidWeights.length) {
    return [{ result: calculation.baseIncome - calculation.costs, probability: 1 }];
  }
  let distribution = new Map([[0, 1]]);

  for (let index = 0; index < additionalGuests; index += 1) {
    const next = new Map();
    for (const [total, probability] of distribution) {
      for (const bid of constants.bidWeights) {
        const nextTotal = total + bid.amount;
        next.set(nextTotal, (next.get(nextTotal) || 0) + probability * bid.weight);
      }
    }
    distribution = next;
  }

  return [...distribution]
    .map(([income, probability]) => ({
      result: calculation.baseIncome + income - calculation.costs,
      probability
    }))
    .sort((a, b) => a.result - b.result);
}

function probabilitiesFor(points) {
  return points.reduce((totals, point) => {
    if (point.result < -10) totals.loss += point.probability;
    else if (point.result <= 10) totals.breakEven += point.probability;
    else totals.profit += point.probability;
    return totals;
  }, { loss: 0, breakEven: 0, profit: 0 });
}

function pathFor(points) {
  if (!points.length) return "";
  return points.map(([x, y], index) => `${index ? "L" : "M"} ${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
}

function renderChart(outcomes) {
  const chartLeft = 18;
  const chartRight = 702;
  const chartTop = 16;
  const chartBottom = 230;
  const fullWidth = chartRight - chartLeft;
  const fullHeight = chartBottom - chartTop;
  const minResult = Math.min(-200, ...outcomes.map((point) => Math.floor(point.result / 10) * 10));
  const maxResult = Math.max(100, ...outcomes.map((point) => Math.ceil(point.result / 10) * 10));
  const range = Math.max(1, maxResult - minResult);
  const maxProbability = Math.max(.01, ...outcomes.map((point) => point.probability));
  const xFor = (value) => chartLeft + ((value - minResult) / range) * fullWidth;
  const yFor = (value) => chartBottom - (value / maxProbability) * fullHeight * .82;
  const plotted = outcomes.map((point) => [xFor(point.result), yFor(point.probability)]);
  const chartLine = pathFor(plotted);
  const zeroX = xFor(0);
  const leftPoints = plotted.filter((point) => point[0] <= zeroX);
  const rightPoints = plotted.filter((point) => point[0] >= zeroX);
  const splitArea = (points, edgeX) => {
    if (!points.length) return "";
    const line = pathFor(points);
    return `${line} L ${points.at(-1)[0].toFixed(2)} ${chartBottom} L ${edgeX.toFixed(2)} ${chartBottom} Z`;
  };

  document.querySelector("#chart-line").setAttribute("d", chartLine);
  document.querySelector("#loss-area").setAttribute("d", splitArea(leftPoints, pointsLeftEdge(leftPoints)));
  document.querySelector("#profit-area").setAttribute("d", splitArea(rightPoints, zeroX));
  document.querySelector("#break-even-line").setAttribute("x1", zeroX);
  document.querySelector("#break-even-line").setAttribute("x2", zeroX);
  document.querySelector("#break-even-line").setAttribute("y1", chartTop);
  document.querySelector("#break-even-line").setAttribute("y2", chartBottom);

  const grid = document.querySelector("#chart-grid");
  grid.replaceChildren();
  for (const ratio of [.25, .5, .75, 1]) {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", chartLeft);
    line.setAttribute("x2", chartRight);
    line.setAttribute("y1", chartBottom - ratio * fullHeight);
    line.setAttribute("y2", chartBottom - ratio * fullHeight);
    line.setAttribute("class", "grid-line");
    grid.append(line);
  }

  const labels = document.querySelector("#chart-labels");
  labels.replaceChildren();
  for (const value of [minResult, Math.round(minResult + range / 3), Math.round(minResult + range * 2 / 3), maxResult]) {
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", xFor(value));
    text.setAttribute("y", 259);
    text.setAttribute("text-anchor", value === minResult ? "start" : value === maxResult ? "end" : "middle");
    text.setAttribute("class", "axis-label");
    text.textContent = `${value < 0 ? "−" : ""}${Math.abs(value)} €`;
    labels.append(text);
  }

  const zeroLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
  zeroLabel.setAttribute("x", zeroX);
  zeroLabel.setAttribute("y", 12);
  zeroLabel.setAttribute("text-anchor", "middle");
  zeroLabel.setAttribute("class", "axis-label zero-label");
  zeroLabel.textContent = "Break-even";
  labels.append(zeroLabel);
}

function pointsLeftEdge(points) {
  return points.length ? points[0][0] : 0;
}

function breakEvenGuests() {
  for (let additional = 0; additional <= 30; additional += 1) {
    const candidate = model(additional);
    if (candidate.result >= 0) {
      return candidate.guests;
    }
  }
  return null;
}

function renderShoppingList(drinkGuests) {
  const list = document.querySelector("#shopping-list");
  list.replaceChildren();
  document.querySelector("#shopping-list-guests").textContent =
    `Für ${drinkGuests} Getränk-Gäste · Essen bereits gekauft`;

  calculationConfig.beverages.forEach((item) => {
    const quantityNeeded = drinkGuests * item.quantityPerGuest;
    const row = document.createElement("div");
    row.className = "shopping-item";
    const label = document.createElement("span");
    label.textContent = item.name;
    const need = document.createElement("small");
    need.textContent = `Pro Gast: ${item.label}`;
    label.append(need);
    const quantity = document.createElement("strong");
    quantity.textContent = `${decimal.format(quantityNeeded)} ${item.unit}`;
    const cost = document.createElement("small");
    cost.textContent = euro.format(quantityNeeded * item.unitPrice);
    quantity.append(cost);
    row.append(label, quantity);
    list.append(row);
  });
}

function renderCostBreakdown() {
  const bill = calculationConfig.foodBill;
  const totals = foodBillTotals();
  const foodGuests = constants.confirmedFoodGuests + constants.pendingFoodGuests;
  const foodPerGuest = foodGuests ? totals.gross / foodGuests : null;
  const container = document.querySelector(".variable-cost-list");
  const drinkHeading = document.querySelector("#drink-cost-heading");
  const note = container.querySelector(".details-note");
  container.querySelectorAll(".variable-cost-entry").forEach((row) => row.remove());

  document.querySelector("#food-bill-net").textContent = euro.format(totals.net);
  document.querySelector("#food-bill-vat").textContent = euro.format(totals.vat);
  document.querySelector("#food-bill-gross").textContent = euro.format(totals.gross);
  document.querySelector("#food-bill-guest-count").textContent = String(foodGuests);
  document.querySelector("#food-cost-per-guest").textContent =
    foodPerGuest === null ? "—" : euro.format(foodPerGuest);
  document.querySelector("#drink-cost-per-guest").textContent = euro.format(drinkCostPerGuest());

  const addRow = (name, amount, before) => {
    const row = document.createElement("p");
    row.className = "variable-cost-entry";
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("strong");
    value.textContent = amount === null ? "—" : euro.format(amount);
    row.append(label, value);
    container.insertBefore(row, before);
  };

  bill.items.forEach((item) => {
    const grossAmount = item.netAmount * totals.gross / totals.net;
    addRow(`${item.name} · Gesamtmenge`, foodGuests ? grossAmount / foodGuests : null, drinkHeading);
  });
  calculationConfig.beverages.forEach((item) =>
    addRow(`${item.name} · ${item.label}`, item.quantityPerGuest * item.unitPrice, note)
  );
}

function update() {
  const additionalGuests = Number(participantSlider.value);
  const includedPendingGuests = pendingToggle.checked ? constants.pendingGuests : 0;
  const calculation = model(additionalGuests);
  const outcomes = outcomeDistribution(additionalGuests, calculation);
  const probabilities = probabilitiesFor(outcomes);

  participantCount.textContent = additionalGuests;
  participantSlider.style.setProperty("--progress", `${additionalGuests / 30 * 100}%`);
  document.querySelector("#total-guests").textContent = `${calculation.guests} Gäste`;
  document.querySelector("#participant-breakdown").textContent =
    `${constants.confirmedGuests} bestätigt + ${includedPendingGuests} pending + ${additionalGuests} zusätzlich`;
  document.querySelector("#expected-income").textContent = euro.format(calculation.expectedIncome);
  document.querySelector("#expected-costs").textContent = euro.format(calculation.costs);
  const foodGuests = constants.confirmedFoodGuests + constants.pendingFoodGuests;
  const foodPerGuest = foodGuests ? euro.format(foodBillTotals().gross / foodGuests) : "—";
  document.querySelector("#variable-cost-summary").textContent =
    `Kosten · Essen ${foodPerGuest} pro 19:30-Gast + Getränke ${euro.format(drinkCostPerGuest())} pro Gast`;
  const expectedBid = constants.bidWeights.reduce(
    (sum, bid) => sum + bid.amount * bid.weight,
    0
  );
  document.querySelector("#expected-contribution").textContent =
    euro.format(expectedBid - drinkCostPerGuest());
  const fixedCosts = selectedFixedCosts();
  document.querySelector("#fixed-expense-total").textContent = euro.format(fixedCosts);
  document.querySelector("#details-fixed-costs").textContent = euro.format(fixedCosts);
  renderShoppingList(calculation.drinkGuests);
  document.querySelector("#expected-result").textContent = formatSignedEuro(calculation.result);
  document.querySelector("#loss-probability").textContent = percent.format(probabilities.loss);
  document.querySelector("#break-even-probability").textContent = percent.format(probabilities.breakEven);
  document.querySelector("#profit-probability").textContent = percent.format(probabilities.profit);

  const verdict = document.querySelector("#verdict");
  verdict.className = "verdict";
  if (calculation.result < -10) {
    verdict.textContent = "Verlust";
    verdict.classList.add("loss");
  } else if (calculation.result <= 10) {
    verdict.textContent = "Kostendeckung";
  } else {
    verdict.textContent = "Gewinn";
    verdict.classList.add("profit");
  }

  const requiredGuests = breakEvenGuests();
  document.querySelector("#break-even-guests").textContent = requiredGuests
    ? decimal.format(requiredGuests)
    : "30,00+";

  renderChart(outcomes);
}

async function loadRegistrations() {
  const response = await fetch("/api/analytics/registrations", {
    headers: { "x-analytics-password": registrationPassword }
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Anmeldungen konnten nicht geladen werden.");

  const amountCounts = new Map();
  const confirmedFoodAmounts = payload.confirmedFoodAmounts || [];
  const confirmedDrinkAmounts = payload.confirmedDrinkAmounts || [];
  const confirmedAmounts = [...confirmedFoodAmounts, ...confirmedDrinkAmounts];
  const paidConfirmedAmounts = confirmedAmounts.filter((amountValue) => Number(amountValue) > 0);
  paidConfirmedAmounts.forEach((amountValue) => {
    const amount = Number(amountValue);
    amountCounts.set(amount, (amountCounts.get(amount) || 0) + 1);
  });

  constants.confirmedGuests = confirmedAmounts.length;
  constants.confirmedIncome = confirmedAmounts.reduce((sum, amount) => sum + (Number(amount) || 0), 0);
  constants.confirmedFoodGuests = confirmedFoodAmounts.length;
  const pendingFoodAmounts = payload.pendingFoodAmounts || [];
  const pendingDrinkAmounts = payload.pendingDrinkAmounts || [];
  const pendingAmounts = [...pendingFoodAmounts, ...pendingDrinkAmounts];
  constants.pendingGuests = pendingAmounts.length;
  constants.pendingIncome = pendingAmounts.reduce((sum, amount) => sum + (Number(amount) || 0), 0);
  constants.pendingFoodGuests = pendingFoodAmounts.length;
  constants.bidWeights = [...amountCounts].map(([amount, count]) => ({
    amount,
    weight: count / paidConfirmedAmounts.length
  }));

  document.querySelector("#confirmed-registration-count").textContent = String(confirmedAmounts.length);
  document.querySelector("#confirmed-registration-income").textContent = euro.format(constants.confirmedIncome);
  document.querySelector("#pending-registration-count").textContent = String(constants.pendingGuests);
  document.querySelector("#pending-toggle-amount").textContent = `+ ${euro.format(constants.pendingIncome)}`;
  document.querySelector("#pending-toggle-description").textContent =
    `${pendingFoodAmounts.length} offene 19:30- und ${pendingDrinkAmounts.length} offene 21:30-Anmeldungen`;
  document.querySelector("#details-confirmed-income").textContent = euro.format(constants.confirmedIncome);
  document.querySelector("#registration-sync-status").textContent =
    payload.dataSource === "local"
      ? "Lokale Testdaten · Im Deployment werden die echten D1-Anmeldungen angezeigt"
      : "Live synchronisiert · Änderungen an Anmeldungen werden direkt übernommen";
  renderCostBreakdown();
  update();
}

async function unlock(reloadData = true) {
  if (reloadData) {
    try {
      await Promise.all([loadRegistrations(), loadFixedExpenses()]);
    } catch (error) {
      loginStatus.textContent = error.message;
      return;
    }
  }
  loginPanel.hidden = true;
  calculator.hidden = false;
  sessionStorage.setItem(sessionKey, "true");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginStatus.textContent = "";
  const valid = await hashPassword(passwordInput.value) === passwordHash;
  if (!valid) {
    loginStatus.textContent = "Das Passwort stimmt nicht.";
    passwordInput.select();
    return;
  }
  registrationPassword = passwordInput.value;
  sessionStorage.setItem(passwordKey, registrationPassword);
  loginStatus.textContent = "Anmeldungen laden …";
  try {
    await Promise.all([loadRegistrations(), loadFixedExpenses()]);
  } catch (error) {
    sessionStorage.removeItem(passwordKey);
    registrationPassword = "";
    loginStatus.textContent = error.message === "Unauthorized"
      ? "Passwort stimmt nicht mit den Live-Anmeldungen überein."
      : error.message;
    return;
  }
  unlock(false);
});

logoutButton.addEventListener("click", () => {
  if (fixedExpensesDirty || fixedExpensesSaving) {
    fixedExpenseStatus.hidden = false;
    fixedExpenseStatus.textContent = "Fixkosten sind noch nicht gespeichert.";
    return;
  }
  sessionStorage.removeItem(sessionKey);
  sessionStorage.removeItem(passwordKey);
  registrationPassword = "";
  calculator.hidden = true;
  loginPanel.hidden = false;
  loginForm.reset();
  passwordInput.focus();
});

window.addEventListener("beforeunload", (event) => {
  if (fixedExpensesDirty || fixedExpensesSaving) event.preventDefault();
});

participantSlider.addEventListener("input", update);
pendingToggle.addEventListener("change", update);
fixedExpenseRetry.addEventListener("click", saveFixedExpenses);
fixedExpenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = fixedExpenseName.value.trim();
  const amount = Number(fixedExpenseAmount.value.replace(",", "."));
  if (!name || !Number.isFinite(amount) || amount <= 0) return;

  fixedExpenses.push({
    id: newFixedExpenseId(),
    name,
    note: "",
    amount,
    included: true
  });
  persistFixedExpenses();
  renderFixedExpenses();
  fixedExpenseForm.reset();
  fixedExpenseName.focus();
  update();
});
if (sessionStorage.getItem(sessionKey) === "true" && registrationPassword) {
  unlock();
}
