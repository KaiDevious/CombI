# CombI

Everything, connected.

CombI is a desktop-first social platform built on GitHub Pages and Supabase.

## Live site

https://kaidevious.github.io/CombI/

## Stack

- GitHub Pages serves the static website.
- Supabase Auth handles email/password accounts and sessions.
- Supabase Postgres stores profiles, posts, Kroups, conversations, messages, follows, likes, comments, and notifications.
- Supabase Storage stores uploaded video files in the `combi-media` bucket.
- The browser uses the Supabase publishable key. No service-role key is included in the frontend.

## Current app features

- Email/password sign-up and sign-in (minimum 8 characters in the interface).
- Profile creation, profile editing, usernames and bios.
- Public feed and post publishing.
- Likes, replies/comments, follow relationships and a following feed.
- Public Kroup discovery, creation, joining/leaving and Kroup posts.
- Direct message conversations and sending messages.
- Video upload and playback.
- Notifications for follows, likes and replies.
- Light/dark appearance toggle.

## Authentication setup

In Supabase Dashboard → Authentication → URL Configuration, set:

- Site URL: `https://kaidevious.github.io/CombI/`
- Redirect URL: `https://kaidevious.github.io/CombI/**`

Keep the Email provider enabled. With email confirmation enabled, new users must confirm the email link before signing in. The confirmation link returns to the CombI website.

Supabase Auth's server-side password minimum must be set to 8 characters or less (never less than 8) under Authentication → Sign In / Providers → Email / Password security. The frontend enforces at least 8 characters. Do not place a service-role or secret key in this repository.

## Important verification notes

The database migrations for social interactions and media storage have been applied. JavaScript syntax was checked, and the database security checks were reviewed. However, a real signup using a fresh email address, a two-account messaging test, and a browser end-to-end test have not yet been completed. Those need to be tested before describing every workflow as production-verified.

Some advanced features are still pending, including group Kroup chat, richer media posts, media thumbnails, notification delivery for every event, password reset/email change UI, moderation/reporting, and robust private/follower-only content controls.
