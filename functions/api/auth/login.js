import {
  cookieHeader, createSession, hashPassword, json, normalizeEmail,
  originAllowed, parseJson, publicUser
} from "../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!originAllowed(request)) return json({ error: "Request origin not allowed." }, 403);
  if (!env.DB) return json({ error: "Database is not configured yet." }, 503);

  const body = await parseJson(request);
  if (!body) return json({ error: "Send a valid JSON request." }, 400);

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password || password.length > 128) {
    return json({ error: "Email or password is incorrect." }, 401);
  }

  const row = await env.DB.prepare(`
    SELECT id, email, display_name, password_hash, password_salt,
           password_iterations, email_verified, created_at
    FROM users WHERE email = ?
  `).bind(email).first();

  // Perform a password derivation even for unknown emails to reduce timing differences.
  const salt = row?.password_salt || "combi-invalid-login-salt";
  const expected = row?.password_hash || "invalid";
  const actual = await hashPassword(password, salt, row?.password_iterations || 310000);

  if (!row || actual !== expected) {
    await env.DB.prepare(
      "INSERT INTO auth_attempts (email_key, succeeded) VALUES (?, 0)"
    ).bind(email.slice(0, 254)).run();
    return json({ error: "Email or password is incorrect." }, 401);
  }

  await env.DB.prepare(
    "INSERT INTO auth_attempts (email_key, succeeded) VALUES (?, 1)"
  ).bind(email).run();

  const session = await createSession(env.DB, row.id);
  return json({
    ok: true,
    user: publicUser({
      id: row.id, email: row.email, displayName: row.display_name,
      emailVerified: row.email_verified, createdAt: row.created_at
    })
  }, 200, { "set-cookie": cookieHeader(session.token, session.maxAge) });
}
