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

async function sendSMSConfirmation(context, row) {
  const accountSid = context.env.TWILIO_ACCOUNT_SID || "";
  const from = context.env.TWILIO_FROM || "";
  if (!accountSid || !from) {
    return { sent: false, reason: "Twilio account or sender not configured" };
  }
  if (!context.env.TWILIO_SID?.get || !context.env.TWILIO_SECRET?.get) {
    return { sent: false, reason: "Twilio Secrets Store bindings not configured" };
  }

  const [twilioSid, twilioSecret] = await Promise.all([
    context.env.TWILIO_SID.get(),
    context.env.TWILIO_SECRET.get()
  ]);
  if (!twilioSid || !twilioSecret) {
    return { sent: false, reason: "Twilio secrets unavailable" };
  }

  const firstName = String(row.first_name || "").trim();
  const text = row.slot === "19:30"
    ? `Hey ${firstName || ""}! Danke für deine Zahlung. Wir sehen uns am 31.12.2026 um 19:30 Uhr. Bis dann! Wild`
    : `Hey ${firstName || ""}! Wir freuen uns, dass du ab 21:30 Uhr am 31.12.2026 dabei bist. Bis dann! Wild`;

  const body = new URLSearchParams({
    From: from,
    To: row.phone.startsWith("+") ? row.phone : `+${row.phone.replace(/\D/g, "")}`,
    Body: text
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
    method: "POST",
      headers: {
        "authorization": `Basic ${btoa(`${twilioSid}:${twilioSecret}`)}`,
        "content-type": "application/x-www-form-urlencoded"
      },
      body
    }
  );
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    return {
      sent: false,
      reason: payload.message || "Twilio rejected the SMS",
      status: response.status
    };
  }

  return { sent: true, messageId: payload.sid || null };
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
    "SELECT first_name, last_name, phone, slot, amount FROM registrations WHERE id = ?"
  ).bind(id).first();
  if (!row) return json({ ok: false, error: "Registration not found" }, 404);

  const confirmedAt = new Date().toISOString();
  await context.env.DB.prepare(
    "UPDATE registrations SET status = 'confirmed', confirmed_at = ? WHERE id = ?"
  ).bind(confirmedAt, id).run();
  await context.env.DB.prepare(
    "DELETE FROM registration_proposals WHERE registration_id = ?"
  ).bind(id).run();

  const whatsappNumber = row.phone.replace(/\D/g, "");
  const message = encodeURIComponent("Deine Teilnahme ist bestätigt. Wir freuen uns auf dich!");
  const notification = await sendSMSConfirmation(context, row);
  return json({
    ok: true,
    id,
    status: "confirmed",
    notification,
    manualConfirmationUrl: `https://wa.me/${whatsappNumber}?text=${message}`
  });
}
