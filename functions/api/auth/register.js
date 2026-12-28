import {
  cleanDisplayName, cookieHeader, createSession, hashPassword,
  json, normalizeEmail, originAllowed, parseJson, randomToken, validEmail
} from "../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!originAllowed(request)) return json({ error: "Request origin not allowed." }, 403);
  if (!env.DB) return json({ error: "Database is not configured yet." }, 503);

  const body = await parseJson(request);
  if (!body) return json({ error: "Send a valid JSON request." }, 400);

  const email = normalizeEmail(body.email);
  const displayName = cleanDisplayName(body.displayName);
  const password = typeof body.password === "string" ? body.password : "";

  if (!validEmail(email)) return json({ error: "Enter a valid email address." }, 400);
  if (displayName.length < 2 || displayName.length > 40) {
    return json({ error: "Display name must be 2–40 characters." }, 400);
  }
  if (password.length < 12 || password.length > 128) {
    return json({ error: "Password must be 12–128 characters." }, 400);
  }
  if (body.acceptTerms !== true) return json({ error: "You must accept the terms." }, 400);

  const existing = await env.DB.prepare(
    "SELECT id FROM users WHERE email = ?"
  ).bind(email).first();
  if (existing) return json({ error: "An account with that email already exists." }, 409);

  const userId = crypto.randomUUID();
  const salt = randomToken(16);
  const passwordHash = await hashPassword(password, salt);

  try {
    await env.DB.prepare(`
      INSERT INTO users (id, email, display_name, password_hash, password_salt)
      VALUES (?, ?, ?, ?, ?)
    `).bind(userId, email, displayName, passwordHash, salt).run();
  } catch {
    return json({ error: "Could not create the account. The email may already be registered." }, 409);
  }

  const session = await createSession(env.DB, userId);
  return json({
    ok: true,
    message: "Account created. Email verification is not available yet, so this account is not verified.",
    user: { id: userId, email, displayName, emailVerified: false }
  }, 201, { "set-cookie": cookieHeader(session.token, session.maxAge) });
}
