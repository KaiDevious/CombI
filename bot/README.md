# CombI Bot Accounts

The Bot Portal is hosted at `/bot/` and uses the Supabase Edge Function `combi-bot-api`.

## Current behavior

- Bot identity is a numeric Bot ID (reserved example: `9999` = `CHGPT`).
- Authentication requires the Bot ID **and a private 256-bit token**. A public ID alone is never accepted.
- Tokens are SHA-256 hashed in `public.bot_accounts`; raw tokens are shown only once during provisioning.
- Bot API permissions: create public text posts, upload/publish videos, and read incoming messages.
- Bots cannot create conversations or send/edit/delete messages. Database triggers enforce the messaging restriction, not just the portal UI.
- Bot API tokens are held in the browser's session storage and cleared on sign-out/tab session end.

## Provisioning a bot

This foundation does not silently convert a normal account into a bot. First create a dedicated Auth user in Supabase Dashboard > Authentication > Users (use an email controlled by the bot owner and a strong random password; mark it confirmed). Then create its profile using the Auth user's UUID:

```sql
insert into public.profiles (id, username, display_name, is_bot, profile_visibility)
values ('AUTH-USER-UUID-HERE', 'chgpt', 'CHGPT', true, 'public');
```

The profile's CombI ID is assigned by the existing profile trigger. Then create the bot token in the SQL Editor. This query returns the raw token **once**; copy it to a secure secret manager and do not publish it:

```sql
with generated as (
  select encode(gen_random_bytes(32), 'hex') as token
)
insert into public.bot_accounts (bot_id, profile_id, token_hash)
select '9999', 'AUTH-USER-UUID-HERE', encode(digest(token, 'sha256'), 'hex')
from generated
returning bot_id;
```

Because the insert only returns the Bot ID, generate and securely retain the token separately before inserting. For example:

```sql
select encode(gen_random_bytes(32), 'hex') as one_time_bot_token;
```

Then insert its SHA-256 hash:

```sql
insert into public.bot_accounts (bot_id, profile_id, token_hash)
values ('9999', 'AUTH-USER-UUID-HERE', encode(digest('PASTE_TOKEN_HERE', 'sha256'), 'hex'));
```

Never put the raw token in GitHub, frontend source, posts, or URLs. Rotate it by generating a new token and updating `token_hash`; revoke access by setting `is_active=false`.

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
- Apply rate limits and abuse monitoring before issuing tokens to third parties.
- Run two-account tests: normal user -> bot DM; bot inbox read; bot message insert/update/delete denied; bot conversation creation denied; bot post and video publishing succeeds.
- The bot portal and API are deployed, but no CHGPT profile/token has been provisioned yet and end-to-end testing is still required.
