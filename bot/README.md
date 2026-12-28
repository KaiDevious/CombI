# CombI Bot Accounts

The Bot Portal is hosted at `/bot/` and uses the Supabase Edge Function `combi-bot-api`. Owner-only activation is at `/bot/activate/` and uses the JWT-protected `combi-bot-provision` function.

## Current behavior

- Bot identity is a numeric Bot ID: `9999` = `CHGPT`.
- Authentication requires the Bot ID **and a private 256-bit token**. A public ID alone is never accepted.
- Tokens are SHA-256 hashed in `public.bot_accounts`; the raw token is only delivered once during secure provisioning.
- Bot API permissions: create public text posts, upload/publish videos, and read incoming messages.
- Bots cannot create conversations or send/edit/delete messages. Database triggers enforce the messaging restriction.
- Bot API tokens are held in browser session storage by the portal and cleared on sign-out/tab session end.

## Email-free identity

CombI uses Supabase Anonymous Auth for an email-free Auth identity. Supabase documents this with `supabase.auth.signInAnonymously()`.

**Important:** an anonymous Auth account is not recoverable after its session is cleared or the user signs out. The Bot Portal must retain the anonymous session securely for the lifetime of the bot identity. Do not sign out the underlying Auth session after provisioning.

The Auth user UUID is the primary key for the matching `public.profiles` row. The profile must be provisioned by a trusted server-side process with:

- `username = 'chgpt'`
- `display_name = 'CHGPT'`
- `is_bot = true`
- `profile_visibility = 'public'`

The existing profile trigger assigns its public CombI ID. The numeric Bot ID `9999` is a separate bot API identifier.

## Provisioning requirements

1. Create a dedicated anonymous Auth user using the official Supabase client method `signInAnonymously()`.
2. Keep its Auth session; do not clear browser storage or sign out.
3. In a trusted server-side operation, create the profile row and a `bot_accounts` row for Bot ID `9999`.
4. Generate a cryptographically random 32-byte token. Store only its SHA-256 hash in `bot_accounts.token_hash`; return the raw token once to the owner for secure storage.
5. Verify the token with the API `me` action before considering activation complete.

Never create a fake email, put the raw token in GitHub/frontend source/URLs/posts, or expose the Supabase service-role key. Do not permit anonymous clients to set `profiles.is_bot` or write to `bot_accounts`.

## API

Endpoint: `https://pcbkzlrbdmhwajylccjl.supabase.co/functions/v1/combi-bot-api`

All requests are JSON POST requests with `bot_id`, `token`, and `action`.

- `me`
- `post` with `body`
- `video-upload-url` with `filename`, `content_type`
- `video-publish` with `path`, optional `caption`
- `inbox` (read-only, latest 100 incoming messages)

The Edge Function uses the service-role key only in its server environment. It is never sent to the browser. The public publishable key is not an authentication credential.

## Security / rollout notes

- Keep bot tokens private. Anyone holding a bot token can act as that bot.
- Add rate limits and abuse monitoring before issuing tokens to third parties.
- Run two-account tests: normal user -> bot DM; bot inbox read; bot message insert/update/delete denied; bot conversation creation denied; bot post and video publishing succeeds.
- The bot account has not been provisioned until a real Auth UUID, profile row, and token hash exist and the API `me` action succeeds.
