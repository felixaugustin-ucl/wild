import { defaultFaqs } from "../../content.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store"
    }
  });
}

function constantTimeMatch(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) {
    result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return result === 0;
}

async function createTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      position INTEGER NOT NULL
    )`
  ).run();
}

function validateFaqs(value) {
  if (!Array.isArray(value) || value.length > 50) {
    throw new Error("Please provide at most 50 FAQs");
  }

  return value.map((faq) => {
    const question = String(faq?.question || "").trim();
    const answer = String(faq?.answer || "").trim();
    if (!question || !answer) throw new Error("Question and answer are required");
    if (question.length > 240 || answer.length > 4000) {
      throw new Error("Question or answer is too long");
    }
    return { question, answer };
  });
}

export async function onRequestGet(context) {
  if (!context.env.DB) return json({ ok: true, faqs: defaultFaqs, source: "default" });

  try {
    const result = await context.env.DB.prepare(
      "SELECT question, answer FROM faqs ORDER BY position ASC"
    ).all();
    return json({ ok: true, faqs: result.results || [], source: "database" });
  } catch (error) {
    if (!String(error?.message || error).toLowerCase().includes("no such table")) throw error;
    return json({ ok: true, faqs: defaultFaqs, source: "default" });
  }
}

export async function onRequestPut(context) {
  if (!context.env.DB) return json({ ok: false, error: "Database not configured" }, 503);

  const configured = context.env.FELIX_ADMIN_PASSWORD || "";
  const password = context.request.headers.get("x-admin-password") || "";
  if (!configured || !constantTimeMatch(password, configured)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }

  let faqs;
  try {
    faqs = validateFaqs(body.faqs);
  } catch (error) {
    return json({ ok: false, error: error.message }, 422);
  }

  await createTable(context.env.DB);
  await context.env.DB.batch([
    context.env.DB.prepare("DELETE FROM faqs"),
    ...faqs.map((faq, position) => context.env.DB.prepare(
        "INSERT INTO faqs (id, question, answer, position) VALUES (?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), faq.question, faq.answer, position))
  ]);

  return json({ ok: true, faqs });
}
