# Post Pilot

AI social media autopilot for Bangladeshi small businesses, F-commerce sellers and creators. Live at **https://rupantorsoft.com/postpilot**. Marketing site and signup: https://rupantorsoft.com/saas/postpilot.

**Phase 1** (this repo today) covers:

- Auth: email and password, Facebook, password reset, and the marketing-site implicit-flow callback.
- Workspaces with RLS.
- Facebook Page connection through the official Meta Graph API.
- Composer, calendar, and a cron publisher.
- Settings, including account deletion.
- Onboarding and the dashboard shell.

Later phases are listed in [DECISIONS.md](DECISIONS.md#designed-for-later-phases).

Stack: Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, Supabase (`@supabase/ssr`, Postgres, Storage), Zod, Vitest, PGlite (in-process Postgres for RLS tests), Playwright. Deployed on Vercel.

---

## Local setup

```bash
npm ci
cp .env.example .env.local    # then fill in the blanks (see below)
npm run dev                   # http://localhost:3000/postpilot
```

| Variable | What it is |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public project URL and publishable key. Already filled in `.env.example`. |
| `SUPABASE_SECRET_KEY` | Secret (service-role) key. Server only, **never commit it**. Supabase → Project Settings → API Keys. |
| `META_APP_ID` / `META_APP_SECRET` | From the Meta app dashboard. The secret is also used to verify `signed_request`. |
| `META_GRAPH_VERSION` | e.g. `v23.0`. |
| `TOKEN_ENCRYPTION_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`). Encrypts Page tokens (AES-256-GCM). **If you lose or rotate it, every stored Page token becomes unreadable and each Page must be reconnected.** |
| `CRON_SECRET` | Optional. Long random string (`openssl rand -hex 32`) accepted by `/api/cron/publish` as `Authorization: Bearer …` (local runs, e2e, or Vercel Cron on Pro). Production on Hobby uses the database key instead; see "Publisher schedule". |
| `GEMINI_API_KEY` | Optional. A Google AI Studio API key; turns on the AI Studio chat (`gemini-3.5-flash-lite`). `Google_AI_Studio_API_KEY` also works. Without it, the studio says AI is coming soon and the canvas still works. Mark it **Sensitive**. |
| `AI_MONTHLY_TOKEN_LIMIT` | Optional. AI tokens each user may spend per month in the AI Studio chat. Default `100000`. Set `profiles.ai_monthly_token_limit` to give one user a different allowance. |
| `RUPANTORPAY_API_KEY` | Optional. API key of the rupantorsoft.com brand at rupantorpay.com. Opens the paid plans on `/plan`; run `20261226000001_plans.sql` first. Without it, everyone stays on the free allowance. Mark it **Sensitive**. |
| `NEXT_PUBLIC_SHARED_SESSION` | Empty = the shared Rupantorsoft login at `/auth`. `off` = Post Pilot's own login on `NEXT_PUBLIC_LOGIN_URL`. When `NEXT_PUBLIC_APP_URL` is on localhost, empty also means the own login and `on` uses the shared one. Redeploy after changing it. |
| `NEXT_PUBLIC_LOGIN_URL` | The login page while the shared login is off. Default `https://rupantorsoft.com/saas/postpilot/login/`. `/login` uses the in-app form, as in local development and e2e. |
| `NEXT_PUBLIC_APP_URL` | `https://rupantorsoft.com/postpilot` in production, `http://localhost:3000/postpilot` locally. Used to build the Facebook OAuth redirect URI. |
| `META_GRAPH_BASE_URL` / `META_OAUTH_DIALOG_BASE_URL` | Optional. Only set by the e2e tests, to point at the mock Graph server. |

To test Facebook Login locally, add `http://localhost:3000/api/meta/callback` to the Meta app's **Valid OAuth Redirect URIs** (development mode only).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates route types, then runs `tsc --noEmit` |
| `npm test` | Vitest: unit tests, plus RLS and publisher-claim tests that apply the real migrations to in-process Postgres (PGlite). No Docker needed. |
| `npm run test:e2e` | Playwright against a local Supabase and a mock Graph API. See below. |
| `npm run build` | Production build |

### Running e2e locally

This needs Docker and the Supabase CLI. The Supabase images take several GB of disk.

```bash
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,postgres-meta,mailpit
node e2e/supabase-env.mjs > .env.e2e && set -a && . ./.env.e2e && set +a
npm run build && npm run test:e2e
supabase stop
```

CI (`.github/workflows/ci.yml`) runs two jobs:

- lint, typecheck, unit/RLS tests and build;
- the e2e flow, from login through onboarding, connect, compose and schedule, to cron publishing and the status update.

---

## Database migrations

Migrations live in `supabase/migrations`:

- `20261129000001_init.sql`:
  - Tables: profiles, workspaces, members, social_accounts, posts, audit_log, data_deletion_requests.
  - RLS on every table, plus column grants (the token column is never granted to users).
  - A guard trigger on posts.
  - A signup trigger, plus a **backfill for users who already signed up** on rupantorsoft.com.
- `20261129000002_publisher_and_storage.sql`:
  - `claim_due_posts` (`FOR UPDATE SKIP LOCKED`) and `release_stuck_posts`.
  - The private `post-media` bucket and its policies.

The admin panel (`/admin`) needs `20261213000001_platform_admin.sql`. After applying it, make yourself an admin in the Supabase SQL editor:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = '<admin email>';
```

When the first migration was written, none of these tables existed in the live project. Every statement is idempotent anyway, and the auth trigger has a Post Pilot-specific name (`postpilot_on_auth_user_created`).

Apply them to the hosted project with either option:

```bash
supabase link --project-ref byekvckxvsqsxpsiefzl   # asks for the DB password
supabase db push
```

Or paste each file, in order, into Supabase → SQL Editor.

Before you push, check for other triggers on `auth.users`: run `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`. Ours is additive, but any other trigger should be understood first.

---

## Deploying to Vercel

1. Import `Rupantorsoft/postpilot` in Vercel (framework: Next.js).
2. Add every variable from `.env.example` to the Production environment. Mark `SUPABASE_SECRET_KEY`, `META_APP_SECRET`, `TOKEN_ENCRYPTION_KEY` and `CRON_SECRET` as **Sensitive**.
3. No Vercel cron: the Hobby plan runs crons at most once a day. Supabase `pg_cron` calls `/postpilot/api/cron/publish` every minute instead; see "Publisher schedule".
4. No domain of its own. The app is built with `basePath: "/postpilot"` (`src/lib/base-path.ts`) and served at **https://rupantorsoft.com/postpilot** by the website's Vercel project, which rewrites `/postpilot/:path*` to `https://postpilot-nine-rho.vercel.app/postpilot/:path*` (`vercel.json` in the website repo). The app's own address shows nothing at `/`; open `/postpilot`.

### Paths and the base path

`<Link>`, `router.*` and `redirect()` add `/postpilot` automatically. Everything else must use `withBase()`: `fetch`, `window.location`, plain `<a>` and `<form action>`, `next/image` `src` and metadata icons. Route handlers redirect with `redirectInApp()`, which sends a relative `Location`, because behind the rewrite the request host is `postpilot-nine-rho.vercel.app` rather than rupantorsoft.com.

---

## Login

People log in at **https://rupantorsoft.com/auth/login**, the shared login of all Rupantorsoft products (`console/` in the website repository). It keeps one HttpOnly cookie, `rs-session`, for the whole site.

1. `src/proxy.ts` checks and renews that cookie, and sends signed-out visitors to `/auth/login?next=/postpilot/…`. Settings: `src/lib/supabase/session-cookie.ts`.
2. Page scripts can't read the cookie. `getBrowserSupabase()` asks `/auth/token` for a short-lived access token, and has no `auth`.
3. Logging out posts to `/auth/logout`, which ends the login for every product in this browser. `/auth/reset` leads to `/auth/forgot`.
4. When Post Pilot is off for an organization in the website's `/admin/entitlements`, its people see `/suspended?reason=off`. The check is `public.app_closed()`, from the website repository's database files.

**Going back:** set `NEXT_PUBLIC_SHARED_SESSION=off` in Vercel and redeploy. Post Pilot then uses its own session (`sb-…-auth-token`) and the login page in `NEXT_PUBLIC_LOGIN_URL`. The website's page, `/saas/postpilot/login/`, hands the session over at `/auth/callback#access_token=…`. It also has a switch, in the website's `assets/js/postpilot-login.js`.

## Supabase dashboard checklist

- [ ] **Authentication → URL Configuration → Site URL** = `https://rupantorsoft.com/postpilot`
- [ ] **Redirect URLs** include:
  - `https://rupantorsoft.com/postpilot/auth/callback`
  - `https://rupantorsoft.com/postpilot/auth/callback?next=*` (password reset)
  - `http://localhost:3000/postpilot/auth/callback` (local development)
- [ ] **Providers → Facebook** enabled with the Meta app's App ID and App Secret. In the Meta app (Facebook Login → Settings), add `https://byekvckxvsqsxpsiefzl.supabase.co/auth/v1/callback` to Valid OAuth Redirect URIs.
- [ ] **Email → SMTP Settings**: a custom SMTP server is configured, because the built-in sender is heavily rate-limited. Use for example Resend, Amazon SES, Brevo or Zoho, sending from `no-reply@rupantorsoft.com` with SPF and DKIM on the domain.
- [ ] **Email Templates** in Bangla: Confirm signup, Reset password, Magic link, Change email. Keep `{{ .ConfirmationURL }}` in each. Suggested subjects:
  - Confirm signup: "Post Pilot — আপনার ইমেইল নিশ্চিত করুন"
  - Reset password: "Post Pilot — পাসওয়ার্ড রিসেট করুন"
- [ ] **Migrations applied** (see above). Then check that **Storage** has a private `post-media` bucket.
- [ ] **API keys**: the secret key exists only in Vercel environment variables.
- [ ] Optional: **Auth → Rate limits** and **Attack protection** (CAPTCHA, leaked-password protection).

---

## Meta App Review checklist

App: Post Pilot (Business type). Product: **Facebook Login for Business**, or Facebook Login.

### Basic settings
- [ ] App domains: `rupantorsoft.com`, `postpilot.rupantorsoft.com`
- [ ] **Privacy Policy URL**: https://rupantorsoft.com/privacy
- [ ] **User data deletion**: choose "Data deletion instructions URL" = https://rupantorsoft.com/data-deletion, **or** "Data deletion callback URL" = `https://rupantorsoft.com/postpilot/api/meta/data-deletion`. The callback is implemented and returns `{ url, confirmation_code }`. Its status page is `/deletion-status?code=…`.
- [ ] Terms of Service URL (if one exists on the site), app icon (1024×1024), category: Business and Pages.
- [ ] Business verification for Rupantorsoft is complete.

### Facebook Login settings
- [ ] Valid OAuth Redirect URIs: `https://rupantorsoft.com/postpilot/api/meta/callback`
- [ ] **Deauthorize callback URL**: `https://rupantorsoft.com/postpilot/api/meta/deauthorize`
- [ ] Enforce HTTPS, Strict Mode on, client OAuth login **off**, web OAuth login on.

### Permissions and justification text

| Permission | Justification (paste into App Review) |
| --- | --- |
| `pages_show_list` | Post Pilot lets a Page admin choose which of their Facebook Pages to connect. We call `/me/accounts` once, right after login, only to show the list of Pages the user manages so they can pick the ones Post Pilot should post to. |
| `pages_manage_posts` | The core feature. The user writes a post (or approves an AI draft), picks a date and time, and Post Pilot publishes it to the chosen Page at that time through `/{page-id}/feed` or `/{page-id}/photos`. It can also add the user's optional first comment. Nothing is published unless the user explicitly scheduled or approved it in our app. |
| `pages_read_engagement` | Needed to read the Page's own posts and basic engagement, so Post Pilot can show results and, in the Brand DNA feature, learn the Page's tone and best posting times from its existing posts. We only read data of Pages the user connected. |

### Screencast script (connect → compose → publish), about 3 minutes, English captions

1. Open https://rupantorsoft.com/postpilot and log in with the test user (provide credentials in the review notes).
2. Onboarding greets the user by name. Click **"চলুন শুরু করি"**, then **"Facebook পেজ কানেক্ট করুন"**. Caption: *"User starts Facebook Login."*
3. Show the Facebook Login dialog listing the four permissions, then continue. Caption: *"We request pages_show_list, pages_read_engagement, pages_manage_posts, business_management."*
4. Back in Post Pilot, the Page picker lists the user's Pages (`pages_show_list`). Tick the test Page and click **"বেছে নেওয়া পেজ কানেক্ট করুন"**.
5. Go to **কম্পোজ**, type a caption, attach an image, add a first comment, and choose a time a couple of minutes ahead (shown as BST). Click **"শিডিউল করুন"**. Caption: *"The user schedules the post; nothing is posted without this action."*
6. Show the calendar with the post marked **"শিডিউলড"**.
7. Wait until the scheduled time, or schedule with "এখনই পাবলিশ করুন". Refresh: the status changes to **"পাবলিশড"** (`pages_manage_posts`).
8. Open the Facebook Page in another tab and show the published post with the first comment.
9. Go to **পেজসমূহ → ডিসকানেক্ট** to show the user can remove the connection. Then show **সেটিংস → অ্যাকাউন্ট → অ্যাকাউন্ট মুছে ফেলুন**.
10. Optional, for `pages_read_engagement`: show the dashboard counts. Once Brand DNA ships, show the analysis screen.

---

## Project layout

```
src/app/login, auth/*         auth pages + /auth/callback (hash + PKCE), /auth/continue router
src/app/(app)/*               signed-in app: dashboard, compose, calendar, pages, settings, chat
src/app/onboarding            onboarding steps
src/app/api/meta/*            connect, callback, deauthorize, data-deletion
src/app/api/cron/publish      publisher (Vercel Cron)
src/lib/auth                  hash parser, Bangla error mapping, route rules
src/lib/meta                  Graph client, signed_request, OAuth cookies, deletion helpers
src/lib/publisher             publisher core (pure, tested) + Supabase wiring
src/lib/crypto.ts             AES-256-GCM token encryption
src/lib/time.ts               BST helpers, Bengali digits
src/proxy.ts                  session refresh + route protection (Next 16 "proxy" = middleware)
supabase/migrations           SQL migrations
tests/unit, tests/db          Vitest (db tests use PGlite + a Supabase shim)
e2e/                          Playwright + mock Graph API server
```


## Publisher schedule

Scheduled posts are published by `GET /api/cron/publish`, which must run every minute. Vercel Hobby only allows daily cron jobs, so Supabase calls it with `pg_cron` + `pg_net`. Migration `20261202000004` creates the key that call sends (`public.cron_keys`, readable only by the service role). After deploying, run this once in the Supabase SQL editor (it calls the app's own Vercel address directly):

```sql
select cron.schedule('postpilot-publish', '* * * * *', $$
  select net.http_get(
    url := 'https://postpilot-nine-rho.vercel.app/postpilot/api/cron/publish',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select secret from public.cron_keys where name = 'publisher')),
    timeout_milliseconds := 60000
  )
$$);
```

To change the domain later, run the same statement again; `cron.schedule` replaces a job with the same name. On Vercel Pro you can instead add `"crons": [{ "path": "/postpilot/api/cron/publish", "schedule": "* * * * *" }]` to `vercel.json` and set `CRON_SECRET`.
