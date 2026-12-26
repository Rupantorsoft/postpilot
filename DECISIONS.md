# Decisions

These are choices made while building Phase 1 autonomously. Each one can be revisited.

## Framework and tooling
- **Next.js 16.4, without Cache Components.** `create-next-app` now turns on `cacheComponents` and `partialPrefetching`. Almost every Post Pilot screen is per-user and read at request time. Under Cache Components, every cookie read would need its own `<Suspense>` boundary, and that would make the code harder to follow for little gain. We use classic dynamic rendering instead, and can opt in later.
- **`src/proxy.ts`, not `middleware.ts`.** Next 16 renamed Middleware to Proxy. The proxy only refreshes the Supabase session and redirects visitors who aren't signed in. Real authorization happens again in each page or action (`requireUser` / `requireWorkspace`) and in RLS.
- **Public routes:** `/login`, `/auth/*`, `/api/meta/*`, `/api/cron/*` and `/deletion-status`.
  - The cron endpoint uses its own secret.
  - `/deletion-status` has to be public because Meta links to it.
  - `/api/meta/connect` and `/api/meta/callback` check the user themselves.
- **Tailwind 4.** It configures through CSS, so the tokens from the marketing site's `tailwind.config.js` and `src/styles.css` were moved into `@theme` and `@utility` blocks in `globals.css`. The class names stay the same (`btn-primary`, `card`, `form-field` and so on).
- **RLS tests use PGlite** (WASM Postgres in-process) with a small Supabase shim: roles, `auth.users`, `auth.uid()`, storage tables. They apply the real migrations, so `npm test` covers RLS without Docker. The full Supabase stack (GoTrue, PostgREST, Storage) is exercised by the Playwright job in CI.

## Auth
- **Callback design.**
  - `/auth/callback` is a page.
  - With `?code=` (PKCE), it redirects to `/auth/callback/exchange`. That is a route handler, because only route handlers and actions can set cookies.
  - With no query, a client component reads `#access_token`, calls `setSession`, and strips the hash with `history.replaceState`.
  - Both paths end at `/auth/continue`, which sends the user to `?next=` (same-origin only), to `/onboarding` if they have no Page yet, or to `/dashboard`.
- **Recovery fragments** (`type=recovery`) go to `/auth/reset/update`.
- **After a password reset**, the user is signed out and sent to `/login?reset=1`, so they confirm the new password straight away.
- **Login inside this app uses the browser client with PKCE**, the `@supabase/ssr` default. Only the marketing site uses the implicit flow.

- **The shared Rupantorsoft login replaces Post Pilot's own** (requested 2026-12-23). Post Pilot only checks and renews the `rs-session` cookie; logging in, signing up, resetting a password and logging out happen at `/auth` (see README, "Login"). Sessions from before are not carried over: people log in once more with the same password or Google, and the old cookie is removed. The points below apply only with `NEXT_PUBLIC_SHARED_SESSION=off` and to local development.
- **The login page lives on rupantorsoft.com/saas/postpilot/login/** (requested 2026-11-30). It mirrors the signup page:
  - It signs in with supabase-js and passes the session to the app through the URL fragment of `/auth/callback`. The fragment is never sent to a server, `location.replace` keeps it out of history, and the callback strips it.
  - The app's `/login` is now only a redirect, keeping known parameters and a same-origin `next`. The in-app form stays available when `NEXT_PUBLIC_LOGIN_URL=/login`, for local dev and e2e, because the marketing page can only hand sessions to the production app.

## Data model
- **Multiple workspaces.** A user can own up to 10 workspaces (one per brand or client) and switch between them in the sidebar. The active one is kept in the `pp_ws` cookie; membership is re-checked on every request, and a stale cookie falls back to the user's first workspace. Users have no insert grant on `workspaces`, so `createWorkspaceAction` inserts the workspace and owner membership with the service role after checking the user (the same pattern as page connects). Facebook connect always targets the active workspace. There's no team invite UI yet.
- **The Page token column is protected with column-level grants.** `encrypted_page_token` stays in `social_accounts` as the spec asks. Users can't `select *` on that table, so the app always lists columns explicitly, via `PAGE_COLUMNS`.
- **Inserts and updates on `social_accounts` go through the service role**, after the server checks the user's membership. Users can only read (without the token column) and delete (disconnect).
- **The `posts_guard` trigger:**
  - Users can only set the statuses `draft`, `approved`, `scheduled` and `cancelled`.
  - They can't touch the fields the publisher writes.
  - Posts that are publishing or published are frozen.
  - Scheduling stamps `approved_by` / `approved_at`, and `claim_due_posts` requires that stamp. So a row that never went through a user action can never be published.
- **Statuses:**
  - `approved` means approved but not yet scheduled. Bulk approve arrives in Phase 3.
  - Only `scheduled` posts are claimed.
  - "এখনই পাবলিশ করুন" sets `scheduled_at = now()`, so the post goes out on the next cron tick.
- **Retries:** up to 3 attempts, 1 minute then 4 minutes apart. Only transient and rate-limit errors are retried. Expired tokens, missing permissions and invalid requests fail straight away with a Bangla message.
- **No answer from Facebook:** if a publish request was sent but timed out or lost its connection, the post is marked **failed** with "check the Page first", not retried, for the same reason as stuck posts.
- **One claim at a time:** the publisher claims a post, publishes it, then claims the next, for up to 50 seconds per run. A run that is cut short strands at most one post.
- **Stuck posts:** if a post is still `publishing` after 10 minutes, it's marked **failed**, not retried. We can't know whether Facebook accepted it, and a double post is worse than asking the user to check.
- **A first comment that fails doesn't fail the post.** The post stays `published`, with a note in `last_error`.
- **Photo posts:** for `/photos`, Facebook downloads the image from a 1-hour signed URL to the private bucket. Media is stored as `[{ path, type, mime }]`, and Phase 1 uses at most one image.
- **The `data_deletion_requests` table** backs the Meta deletion status page. Only the service role can access it.
- **Existing users get a backfill.** People who signed up on the marketing site before the migration ran get a profile and workspace when it's applied.

## Facebook
- **OAuth state is random, bound to the user and workspace, and stored in an encrypted httpOnly cookie** (AES-GCM, purpose-bound AAD), valid for 10 minutes. The callback compares it in constant time.
- **The long-lived user token is never stored in the database.** It lives for 15 minutes in an encrypted httpOnly cookie, only so the Page picker can work. Page tokens are fetched again server-side when the user saves; the browser only ever sees Page id, name and picture. Page tokens obtained from a long-lived user token don't expire.
- **Disconnect** deletes the account row. That cascades to its posts, and the server also removes their images. **Deauthorize and data-deletion callbacks** delete every connection made by that Facebook user, across workspaces.
- **"Token health"** is a manual "টোকেন যাচাই করুন" button. The publisher also flags `token_status = 'expired'` when it gets error 190. The UI then shows "আবার কানেক্ট করুন" on the dashboard, Pages, settings and failed post cards.
- **Graph base URLs are configurable** (`META_GRAPH_BASE_URL`, `META_OAUTH_DIALOG_BASE_URL`), so e2e tests can use the mock server in `e2e/mock-graph.mjs`.

## UI
- **The week starts on Saturday**, as is usual in Bangladesh. All times are shown in Asia/Dhaka with a "BST" suffix and Bengali digits (`Intl` `bn-BD` plus a digit mapper).
- **The profile timezone is stored** (default `Asia/Dhaka`). In Phase 1, scheduling and display are always in BST, because the product targets Bangladesh. The settings page says so.
- **Character counter:** the spec only asks for a count, so the composer caps captions at 5,000 characters. Facebook allows about 63k; the database constraint allows that much.
- **Account deletion:**
  1. Ask `postpilot_login_used_elsewhere`: the login is shared with ReachFlow, BazarOS and the website's CMS. If one of them uses it, `postpilot_delete_data` removes only Post Pilot's data and the login stays. If not, `auth.admin.deleteUser` runs and every table cascades from `auth.users`. A failed check keeps the login.
  2. Remove the storage files of the user's own workspaces.
  3. Write an anonymous `account.delete` entry to the audit log.
  4. Sign out locally and redirect to `/account-deleted`, with `?login=kept` when the login was kept. Opening Post Pilot again with a kept login starts an empty workspace (`postpilot_start_again`).

- **Light and dark themes.** Colours are semantic tokens (`fg`, `fg-2`…`fg-5`, `canvas`, `surface`, `raised`, `accent`, `success`, `danger`, `warning`) defined in `globals.css` from `--pp-*` variables. Dark is the default; light follows the OS unless the user picks one, stored in the `pp_theme` cookie so the server renders the right theme with no flash. Use these tokens, never `white`/`slate-*`, so new screens work in both themes.
- **AI Studio** (`/studio`): chat on the left, an editable canvas of Facebook-style post cards on the right (tabs on phones). `/api/studio/chat` streams NDJSON from Google Gemini (`gemini-3.5-flash-lite`, minimal thinking, via `@google/genai`; chosen 2026-12-02 because the team has a Google AI Studio key). Gemini places posts with an `add_post_drafts` function; the route validates the arguments, strips Markdown bold (Facebook shows plain text), sends the drafts to the canvas, and lets the model continue for up to 5 rounds (10 posts per call); the last round cannot call the function, so the history never ends on an unanswered call. The SDK chat helper builds the history, and the browser sends it back unedited (Gemini requires its thought signatures to come back as received); it is kept in `sessionStorage` per workspace. Canvas cards save as drafts only; nothing is published without the user scheduling it.
- **AI usage metering:** every studio request writes one `ai_usage_events` row (input, output, thinking and total tokens, model) with the service role, after the user is checked. Members can read their workspace's rows; the overview shows this month's tokens and requests. A failed usage write is logged and never breaks a reply.
- **Per-user AI token allowance:** each user gets `AI_MONTHLY_TOKEN_LIMIT` tokens a month (default 100,000), or `profiles.ai_monthly_token_limit` if set (users can read but not change it). The month runs in Asia/Dhaka time and resets on the 1st. The allowance counts the user's tokens across all workspaces. The chat route checks it before calling Gemini: used up returns 402, and if usage can't be read it returns 503 (fail closed, so a broken meter can't hand out free tokens). One request can overshoot the limit by its own size; the next one is blocked. The overview and the studio show what is left.

- **Publisher trigger on Vercel Hobby:** Hobby allows only daily crons, so Supabase `pg_cron` calls `/api/cron/publish` every minute. The bearer key is generated inside Postgres (`public.cron_keys`, service role only) and the route reads it with the admin client, so no secret is copied by hand. `CRON_SECRET` is still accepted for local, e2e and a future Pro-plan Vercel Cron.

## Platform admin
- **`/admin` manages every account** (requested 2026-12-13): search and filter accounts, see and check their Pages, connect or disconnect a Page for them, set the monthly AI token limit, and suspend or restore sign-in.
- **Who is an admin lives in `public.platform_admins`.** Only the service role can touch it, and there is no screen for adding admins, so a stolen admin session can't create more. Add one in the Supabase SQL editor.
- **Every admin page and action calls `requireAdmin()`**; anyone else gets a 404. Errors while checking count as "not an admin".
- **Admins never see a Page token.** Connecting a Page for a customer uses the admin's own Facebook login, so the admin needs access to that Page. The target workspace travels in the sealed OAuth cookies, and admin rights are checked again on save.
- **Suspending works in Post Pilot only** (`public.postpilot_suspensions`), because the login is shared. RLS refuses workspace data at once and every page leads to `/suspended`. Posts that were already scheduled still go out. Admins can't be suspended from the screen. Accounts suspended before 2026-12-23 are still banned from the shared login until an admin restores them.
- **Account search reads all users and filters in memory**, because Supabase Auth has no search. Fine for thousands of accounts; revisit beyond that.
- **Every change is written to `audit_log`** with the admin as the actor.

## Paid plans
- **A plan is one paid month of more AI tokens** (`postpilot_plans`, `postpilot_payments`). AI is the only thing metered; scheduling and publishing stay free. Nothing renews by itself, because RupantorPay has no recurring payments.
- **A paid month has its own token count**, from its start to its end. When it ends, the free allowance counts from that moment, so tokens used on the plan don't eat into it. Paying again adds a month after the current one; a bigger plan starts at once.
- **RupantorPay's return and webhook are unsigned**, so they only name a transaction. `settlePayment()` asks its verify endpoint, which must say COMPLETED with our payment id in `metadata`; the database then checks the exact amount. A wrong amount becomes `review` and starts nothing.
- **Prices live in `postpilot_plans`.** Each payment keeps the price and tokens it was sold with.

## Designed for later phases
- **Phase 2 (Brand DNA):** `pages_read_engagement` is already requested. Planned: a `brand_profiles` table (workspace_id, social_account_id, tone, language_mix, topics, best_times jsonb, edited_by), filled by a job that reads `/{page}/posts` and insights. The onboarding step "AI আপনার Brand DNA শিখছে…" is already in place.
- **Phase 3 (AI generation and chat):**
  - Posts already support `approved` (for bulk approve), `created_by`, and media as a JSON list.
  - Planned tables: `campaigns` (and `posts.campaign_id`), plus `chat_threads` / `chat_messages`.
  - The chat tools `create_campaign`, `edit_post`, `reschedule` and `approve` will reuse the server actions in `src/app/(app)/compose/actions.ts`, refactored into a service layer.
  - The `/chat` placeholder exists.
- **Phase 5 (analytics):** store insights snapshots per `fb_post_id`. That column is already saved.

## Environment notes
- **CI runs e2e against a local Supabase** (`supabase start`) with mocked Graph. Locally, the Supabase Docker images filled the disk during development, so e2e was not run on this machine.
