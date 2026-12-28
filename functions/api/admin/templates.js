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

export async function onRequestGet(context) {
  const configured = context.env.FELIX_ADMIN_PASSWORD || "";
  const password = context.request.headers.get("x-admin-password") || "";
  if (!configured || !constantTimeMatch(password, configured)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const accessToken = context.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = context.env.WHATSAPP_PHONE_NUMBER_ID || "";
  if (!accessToken || !phoneNumberId) {
    return json({ ok: false, error: "WhatsApp credentials not configured" }, 503);
  }

  const phoneResponse = await fetch(
    `https://graph.facebook.com/v23.0/${encodeURIComponent(phoneNumberId)}`
  , {
    headers: { authorization: `Bearer ${accessToken}` }
  });
  const phonePayload = await phoneResponse.json();
  if (!phoneResponse.ok) {
    return json({ ok: false, error: phonePayload.error?.message || "Phone number lookup failed" }, 502);
  }

  const wabaId = phonePayload.account_id
    || phonePayload.whatsapp_business_account?.id
    || phonePayload.business_account_id;
  if (!wabaId) {
    return json({
      ok: false,
      error: "WhatsApp Business Account ID not found",
      phone_number: phonePayload
    }, 502);
  }

  const templatesResponse = await fetch(
    `https://graph.facebook.com/v23.0/${encodeURIComponent(wabaId)}/message_templates?fields=name,status,category,language,components&limit=100`
  , {
    headers: { authorization: `Bearer ${accessToken}` }
  });
  const templatesPayload = await templatesResponse.json();
  if (!templatesResponse.ok) {
    return json({ ok: false, error: templatesPayload.error?.message || "Template lookup failed" }, 502);
  }

  return json({
    ok: true,
    waba_id: wabaId,
    templates: templatesPayload.data || []
  });
}

export async function onRequestTest(context) {
  const configured = context.env.FELIX_ADMIN_PASSWORD || "";
  const password = context.request.headers.get("x-admin-password") || "";
  if (!configured || !constantTimeMatch(password, configured)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const accessToken = context.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = context.env.WHATSAPP_PHONE_NUMBER_ID || "";
  if (!accessToken || !phoneNumberId) {
    return json({ ok: false, error: "WhatsApp credentials not configured" }, 503);
  }

  const recipient = "4915153828250";
  const definitions = [
    {
      name: "rejection",
      language: "en_US",
      components: [{ type: "body", parameters: [{ type: "text", text: "Felix" }] }]
    },
    {
      name: "confirmation_free",
      language: "en_US",
      components: [{ type: "body", parameters: [{ type: "text", text: "Felix" }] }]
    },
    {
      name: "confirmation_pay",
      language: "de_DE"
    }
  ];

  const results = [];
  for (const template of definitions) {
    const response = await fetch(
      `https://graph.facebook.com/v23.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          "authorization": `Bearer ${accessToken}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "template",
          template: template.components
            ? { name: template.name, language: { code: template.language }, components: template.components }
            : { name: template.name, language: { code: template.language } }
        })
      }
    );
    const payload = await response.json().catch(() => ({}));
    results.push({
      name: template.name,
      ok: response.ok,
      status: response.status,
      messageId: payload.messages?.[0]?.id || null,
      error: payload.error?.message || null
    });
  }

  return json({ ok: results.every((result) => result.ok), recipient, results });
}
