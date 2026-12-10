function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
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
    return response.ok
      ? { sent: true }
      : { sent: false, reason: "Twilio rejected the message", status: response.status };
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

  const configured = context.env.FELIX_ADMIN_PASSWORD || "";
  const password = body.password || "";
  if (!configured || !constantTimeMatch(password, configured)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const id = String(body.id || "");
  if (!id) return json({ ok: false, error: "Registration ID required" }, 422);

  const row = await context.env.DB.prepare(
    "SELECT phone FROM registrations WHERE id = ?"
  ).bind(id).first();
  if (!row) return json({ ok: false, error: "Registration not found" }, 404);

  const confirmedAt = new Date().toISOString();
  await context.env.DB.prepare(
    "UPDATE registrations SET status = 'confirmed', confirmed_at = ? WHERE id = ?"
  ).bind(confirmedAt, id).run();

  const notification = await sendTwilio(context.env, row.phone);
  return json({ ok: true, id, status: "confirmed", notification });
}
