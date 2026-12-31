export function json(body, status = 200) {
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

export function isAnalyticsAuthorized(context) {
  const configured = context.env.ANALYTICS_PASSWORD || "celestial2027";
  const password = context.request.headers.get("x-analytics-password") || "";
  return constantTimeMatch(password, configured);
}

export async function onRequestGet(context) {
  if (!context.env.DB) return json({ ok: false, error: "Database not configured" }, 503);

  if (!isAnalyticsAuthorized(context)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const result = await context.env.DB.prepare(
    "SELECT slot, amount, status FROM registrations"
  ).all();
  const registrations = result.results || [];
  const confirmedFood = registrations.filter((registration) =>
    registration.slot === "19:30" && registration.status === "confirmed"
  );
  const pendingFood = registrations.filter((registration) =>
    registration.slot === "19:30" && registration.status === "pending"
  );
  const confirmedDrinks = registrations.filter((registration) =>
    registration.slot === "21:30" && registration.status === "confirmed"
  );
  const pendingDrinks = registrations.filter((registration) =>
    registration.slot === "21:30" && registration.status === "pending"
  );

  return json({
    ok: true,
    dataSource: "live",
    confirmedFoodAmounts: confirmedFood.map((registration) => Number(registration.amount) || 0),
    pendingFoodAmounts: pendingFood.map((registration) => Number(registration.amount) || 0),
    confirmedDrinkAmounts: confirmedDrinks.map((registration) => Number(registration.amount) || 0),
    pendingDrinkAmounts: pendingDrinks.map((registration) => Number(registration.amount) || 0)
  });
}
