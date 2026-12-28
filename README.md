# CombI

CombI is a combined social platform prototype hosted on GitHub Pages and powered by Supabase.

## Live app

- Landing page: https://kaidevious.github.io/CombI/
- App: https://kaidevious.github.io/CombI/demo.html

## Stack

- GitHub Pages serves the static frontend.
- Supabase Auth handles email/password accounts.
- Supabase Postgres stores profiles, posts, Kroups, conversations, and messages.
- Row Level Security is enabled on the public application tables.

## Supabase Auth setup

In Supabase Dashboard → Authentication → URL Configuration:

- Set **Site URL** to `https://kaidevious.github.io/CombI/`
- Add `https://kaidevious.github.io/CombI/**` to **Redirect URLs**

In Authentication → Providers, make sure Email is enabled. Email confirmation is recommended.

## Current implementation

The app currently connects real signup/sign-in, profile creation, public feed reads and post creation, and public Kroup discovery/join/leave.

The videos screen is still a visual preview; video upload and playback storage are not connected. Replies, likes, follows, notifications, and full DM workflows are also not yet wired to the database. Do not treat the sample content as real user content.

## Security

The browser uses only the Supabase publishable key. Never put a Supabase secret or service-role key in this repository. Database access is controlled by RLS policies.
