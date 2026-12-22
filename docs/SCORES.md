# Fem minutter — Optional Private Groups & Weekly Scores

Fem minutter works 100% offline with all learning progress stored locally in your browser (`localStorage` key `fem_minutter_v1`).

If you want to practice with friends, you can optionally create or join a private group using a short 6-character invite code — no accounts or passwords required.

## What is shared

> Only your display name and weekly points are shared with your group.

- Your SRS history, missed items, and settings stay local in your browser.
- Your group membership and device token are saved inside your local state, so they are included when you use **Save copy** / **Load copy**.
- If you finish a session while offline, your daily score is queued locally and synced automatically the next time you are online.
- You can leave a group at any time from **Stats → Leave group**; this removes you from the group leaderboard while keeping your local progress intact.

## XP rules

- **+10 XP** for each correct answer in a completed practice session or unit quick check.
- **+20 XP** bonus when you pass a Unit Quick Check (≥ 75%).
- Daily XP is capped at 5,000 XP/day.
- Weekly leaderboards reset every Monday (ISO week, `Europe/Lisbon` time) and rank players by weekly XP, then units completed, then streak.

## Backend design (Supabase Free tier)

- Tables: `public.groups`, `public.players`, `public.activity`.
- Row Level Security (RLS) is enabled on all tables and direct table privileges are revoked from `anon` and `authenticated`.
- Client requests use plain `fetch` against five `SECURITY DEFINER` RPC functions (`create_group`, `join_group`, `submit_score`, `get_leaderboard`, `leave_group`) with a publishable API key.
- When joining a group, the server returns a random per-player secret once and stores only its SHA-256 hash (`pgcrypto`). Submitting scores, viewing the leaderboard, and leaving a group all verify this secret.
