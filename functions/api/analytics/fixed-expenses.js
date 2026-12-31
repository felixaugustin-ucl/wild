import { isAnalyticsAuthorized, json } from "./registrations.js";

function authorize(context) {
  if (!context.env.DB) return json({ ok: false, error: "Database not configured" }, 503);
  if (!isAnalyticsAuthorized(context)) return json({ ok: false, error: "Unauthorized" }, 401);
  return null;
}

export async function onRequestGet(context) {
  const error = authorize(context);
  if (error) return error;
  const row = await context.env.DB.prepare(
    "SELECT expenses, version FROM analytics_fixed_expenses WHERE id = 1"
  ).first();
  if (!row) return json({ ok: false, error: "Fixkosten sind nicht initialisiert." }, 503);
  return json({ ok: true, expenses: JSON.parse(row.expenses), version: row.version });
}

export async function onRequestPut(context) {
  const error = authorize(context);
  if (error) return error;

  let payload;
  try {
    payload = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return json({ ok: false, error: "Ungültige Anfrage." }, 400);
  }
  const expenses = payload?.expenses;
  const version = payload?.version;
  const validExpenses = Array.isArray(expenses) && expenses.length <= 200 && expenses.every((expense) =>
    expense && typeof expense.id === "string" && expense.id.length > 0 && expense.id.length <= 100 &&
    typeof expense.name === "string" && expense.name.trim().length > 0 && expense.name.length <= 60 &&
    typeof expense.note === "string" && expense.note.length <= 100 &&
    typeof expense.amount === "number" && Number.isFinite(expense.amount) &&
    expense.amount >= 0 && expense.amount <= 10000 && typeof expense.included === "boolean"
  );
  if (!validExpenses || new Set(expenses.map((expense) => expense.id)).size !== expenses.length ||
      !Number.isSafeInteger(version) || version < 1) {
    return json({ ok: false, error: "Ungültige Fixkosten." }, 400);
  }

  const result = await context.env.DB.prepare(
    "UPDATE analytics_fixed_expenses SET expenses = ?, version = version + 1 WHERE id = 1 AND version = ?"
  ).bind(JSON.stringify(expenses), version).run();
  if (!result.meta.changes) {
    return json({ ok: false, error: "Fixkosten wurden anderswo geändert. Bitte Seite neu laden." }, 409);
  }
  return json({ ok: true, version: version + 1 });
}
