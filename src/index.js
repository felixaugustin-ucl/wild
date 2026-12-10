import * as registrations from "../functions/api/registrations.js";
import * as confirmation from "../functions/api/admin/confirm.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/registrations") {
      const context = { request, env, ctx, params: {} };
      if (request.method === "POST") return registrations.onRequestPost(context);
      if (request.method === "GET") return registrations.onRequestGet(context);
      return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
        status: 405,
        headers: { "content-type": "application/json" }
      });
    }

    if (url.pathname === "/api/admin/confirm") {
      if (request.method !== "POST") {
        return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
          status: 405,
          headers: { "content-type": "application/json" }
        });
      }
      return confirmation.onRequestPost({ request, env, ctx, params: {} });
    }

    return env.ASSETS.fetch(request);
  }
};
