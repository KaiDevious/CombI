# CombI Cloudflare setup

This repository is being prepared for Cloudflare Pages with Pages Functions and D1.

## Current status

- The existing `index.html` and `demo.html` are preserved.
- Pages Functions provide initial registration, login, current-session, and logout endpoints.
- `schema.sql` defines the initial D1 tables.
- Authentication is a foundation, not a finished production launch.
- Email verification, password reset, robust rate limiting, moderation workflows, and live browser testing are still outstanding.
- Video files will require an R2 bucket; the schema currently stores metadata only.

## 1. Create the D1 database

In the Cloudflare dashboard, open **Workers & Pages → D1 SQL Database** and create a database named `combi-db`.

Copy its database ID into `wrangler.toml`, replacing:

```toml
database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

## 2. Apply the schema

From a terminal with Wrangler authenticated:

```sh
npx wrangler d1 execute combi-db --remote --file=schema.sql
```

You can also paste `schema.sql` into the D1 database's SQL console in the Cloudflare dashboard.

## 3. Create the Pages project

Create a Pages project named `combi`, connect the GitHub repository `KaiDevious/CombI`, and select the `main` branch.

This is a static site with Pages Functions. Use the repository root as the build output directory and leave the build command empty. The included `wrangler.toml` declares the D1 binding named `DB`.

After deployment, the API routes will be available under:

- `/api/auth/register`
- `/api/auth/login`
- `/api/auth/me`
- `/api/auth/logout`

## Security notes

- Session tokens are random, stored as SHA-256 hashes in D1, and sent only in Secure, HttpOnly, SameSite=Lax cookies.
- Passwords use PBKDF2-HMAC-SHA-256 with a per-user random salt.
- Registration currently requires a 12-character password minimum.
- Birthday fields default to private.
- Email verification is not implemented yet. Do not treat an email address as verified.
- The current login attempt table is an audit foundation, not an effective rate limiter. Add enforced rate limits before public launch.
- Do not add real user data until deployment, security review, and testing are complete.
