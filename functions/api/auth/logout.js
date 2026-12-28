import { clearCookieHeader, currentUser, json, originAllowed, readCookie, sha256 } from "../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!originAllowed(request)) return json({ error: "Request origin not allowed." }, 403);
  if (env.DB) {
    const token = readCookie(request, "__Host-combi_session");
    if (token) {
      const tokenHash = await sha256(token);
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
  }
  return json({ ok: true }, 200, { "set-cookie": clearCookieHeader() });
}
