function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store"
    }
  });
}

function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.startsWith("0")) return `+49${digits.slice(1)}`;
  if (digits.startsWith("49")) return `+${digits}`;
  return `+${digits}`;
}

function constantTimeMatch(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) {
    result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return result === 0;
}

async function sendTwilio(env, phone) {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) {
    return { sent: false, reason: "Twilio not configured" };
  }

  const hasWhatsApp = Boolean(env.TWILIO_WHATSAPP_FROM);
  const sender = env.TWILIO_WHATSAPP_FROM || env.TWILIO_FROM_PHONE;
  if (!sender) return { sent: false, reason: "Twilio sender not configured" };

  const message = env.CONFIRMATION_SMS_TEMPLATE ||
    "Deine Teilnahme ist bestaetigt. Wir freuen uns auf dich!";
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
  const form = new URLSearchParams({
    From: hasWhatsApp ? `whatsapp:${sender.replace(/^whatsapp:/, "")}` : sender,
    To: hasWhatsApp ? `whatsapp:${phone}` : phone,
    Body: message
  });

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`
      },
      body: form
    });
    if (!response.ok) {
      return { sent: false, reason: "Twilio rejected the message", status: response.status };
    }
    return { sent: true };
  } catch (error) {
    return { sent: false, reason: error.message };
  }
}

export async function onRequestPost(context) {
  if (!context.env.DB) return json({ ok: false, error: "Database not configured" }, 503);

  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }

  const firstName = String(body.firstName || "").trim();
  const lastName = String(body.lastName || "").trim();
  const phone = normalizePhone(body.phone);
  const slot = String(body.slot || "");
  const amount = slot === "19:30" ? Number(body.amount) : 0;

  if (!firstName || !lastName || !phone || !["19:30", "21:30"].includes(slot)) {
    return json({ ok: false, error: "Invalid registration" }, 422);
  }
  if (slot === "19:30" && (!Number.isInteger(amount) || amount < 10 || amount > 20)) {
    return json({ ok: false, error: "Amount must be between 10 and 20" }, 422);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const confirmed = slot === "21:30";
  const status = confirmed ? "confirmed" : "pending";
  const confirmedAt = confirmed ? createdAt : null;

  await context.env.DB.prepare(
    `INSERT INTO registrations
      (id, created_at, first_name, last_name, phone, slot, amount, status, confirmed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, createdAt, firstName, lastName, phone, slot, amount, status, confirmedAt).run();

  const notification = confirmed ? await sendTwilio(context.env, phone) : null;
  return json({ ok: true, id, status, notification }, 201);
}

export async function onRequestGet(context) {
  if (!context.env.DB) return json({ ok: false, error: "Database not configured" }, 503);

  const configured = context.env.FELIX_ADMIN_PASSWORD || "";
  const password = context.request.headers.get("x-admin-password") || "";
  if (!configured || !constantTimeMatch(password, configured)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const result = await context.env.DB.prepare(
    "SELECT * FROM registrations ORDER BY created_at DESC"
  ).all();
  return json({ ok: true, registrations: result.results || [] });
}
