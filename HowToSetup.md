# How to Set Up & Deploy ScopeDesk

This guide walks through installing, configuring, building, and operating **ScopeDesk** from a clean machine across **VPS (Linux)**, **Docker / Docker Compose**, and **Vercel**. Every command, file path, environment variable, and database object documented here matches the actual codebase.

---

## 1. Prerequisites

| Requirement | Version / Notes |
| --- | --- |
| **Node.js** | **22 LTS** (`>=22.0.0`, pinned in `.nvmrc` = `22`, `package.json` `engines`, `.github/workflows/ci.yml`, and `Dockerfile`) |
| **npm** | **10+** (`>=10`, pinned in `package.json` `engines`; `package-lock.json` and exact pinned `package.json` versions ensure reproducible `npm ci` installs) |
| **Supabase Project** | Free or Pro project on [supabase.com](https://supabase.com) (PostgreSQL 15+ with Supabase Auth) |
| **Docker** *(Docker target only)* | Docker Engine 24+ and Docker Compose v2 (`docker compose`) |
| **Optional Services** | Stripe (Pro subscriptions), Resend (transactional email), OpenAI or Google Gemini (live AI drafting), Upstash Redis REST (distributed rate limiting) |

> **Important:** ScopeDesk runs cleanly with **only Supabase configured**. Stripe, Resend, OpenAI/Gemini, and Upstash Redis all degrade gracefully with built-in fallbacks when omitted.

---

## 2. Clean-Machine Local Installation & Verification

From the unpacked project root (without `node_modules` or `.next`):

```bash
# 1. Install pinned dependencies from package-lock.json
npm ci

# 2. Create your local environment file from the template
cp .env.example .env.local
# Edit .env.local and fill in at minimum the 4 required variables (see Section 3).

# 3. Run the full verification suite
npm run check:schema   # Verifies supabase/schema.sql, supabase/migrations/0001_init.sql, database/schema.sql, and seed copies match
npm run check:hygiene  # Verifies no .env files, secrets, or build artifacts are tracked
npm run typecheck      # Runs `next typegen && tsc --noEmit`
npm run lint           # Runs ESLint (eslint-config-next)
npm test               # Runs Vitest unit & integration test suite
npm run build          # Builds the Next.js 16 production bundle

# 4. Start the production server locally
npm run start
```

Verify the running server:

```bash
curl -s http://localhost:3000/api/health
# Expected response when Supabase is configured and reachable:
# {"ok":true,"db":true}
```

For local hot-reload development instead of a production build, run `npm run dev`.

---

## 3. Environment Variables Reference (Matches `.env.example`)

Copy `.env.example` to `.env.local` (for local/Docker/VPS) or configure the variables in your hosting provider's dashboard. **Never commit `.env.local` or any real secret values.**

> **Build-time vs Runtime note:** Variables prefixed with `NEXT_PUBLIC_` are inlined by Next.js into the client bundle during `npm run build` (and `docker build`). If you change any `NEXT_PUBLIC_*` variable, rebuild the app.
>
> **Production fail-fast check:** On server startup (`instrumentation.ts` → `lib/env.ts`), `validateProductionEnv()` validates that `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are real non-placeholder values and throws immediately if missing.

### Required Variables

| Variable | Placeholder in `.env.example` | Purpose | What breaks if omitted / placeholder |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://your-project-id.supabase.co` | Supabase project URL | Production startup fails fast (`lib/env.ts`); database & auth unavailable |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `your-supabase-anon-key` | Supabase public anon key | Production startup fails fast; login, signup, and `/p/[slug]` fail |
| `SUPABASE_SERVICE_ROLE_KEY` | `your-supabase-service-role-key` | Server-only privileged key (`lib/supabase/admin.ts`, marked `server-only`) | Client portal signatures (`/api/portal/[slug]/approve`), change-order portal routes, `/api/contact`, audit trail writes, Stripe webhooks, and One-Click Demo return `503` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Canonical origin (`https://yourdomain.com`) used for auth redirects, shareable links, emails, `robots.txt`, and `sitemap.xml` | Defaults to `https://$VERCEL_URL` on Vercel or `http://localhost:3000`; email links and auth redirects may point to localhost |

### Recommended Production & Legal Identity Variables

| Variable | Placeholder in `.env.example` | Purpose | Fallback if omitted |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_COMPANY_NAME` | `Your Company LLC` | Legal operator / company name rendered on `/privacy`, `/terms`, `/contact`, footer, and email footers | Neutral fallback (`ScopeDesk` / `"the operator of this site"`) — never renders raw `[COMPANY NAME]` placeholders |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | `support@yourdomain.com` | Public support email displayed on `/privacy`, `/terms`, `/contact`, and email footers | Direct email link omitted; visitors use the `/contact` form |
| `NEXT_PUBLIC_LEGAL_JURISDICTION` | `State of Delaware, United States` | Governing jurisdiction rendered in `/terms` and legal headers | Neutral fallback (`"the applicable jurisdiction of the site operator"`) |
| `AUDIT_SALT` | `replace-with-random-audit-salt` | Server-only salt for SHA-256 hashing client IPs in `audit_events` and `contact_messages` (`openssl rand -hex 32`) | Falls back to first 32 chars of `SUPABASE_SERVICE_ROLE_KEY` (or a dev salt) |
| `CRON_SECRET` | `your-cron-secret-at-least-32-chars` | Bearer secret authenticating `GET`/`POST /api/cron/cleanup-demo` via SHA-256 + `crypto.timingSafeEqual` (`openssl rand -hex 32`) | `/api/cron/cleanup-demo` returns `503`; expired demo sandboxes are not purged automatically |

### Optional Feature Variables

| Variable | Placeholder in `.env.example` | Purpose | Fallback if omitted |
| --- | --- | --- | --- |
| `ENABLE_DEMO_LOGIN` | `true` | Enables or disables the One-Click Demo Sandbox (`demoSignInAction`) | Defaults to `true`. Set `ENABLE_DEMO_LOGIN=false` to hide/disable demo sign-in in production |
| `AI_PROVIDER` | `OPENAI` | LLM provider for `/api/ai/draft-scope` (`OPENAI` uses `gpt-4o-mini`; `GEMINI` uses `gemini-2.5-flash`) | Defaults to `OPENAI` |
| `AI_API_KEY` | `your-ai-provider-api-key` | API key for OpenAI or Google Gemini | Uses the built-in deterministic smart template engine (`lib/ai/fallback-drafter.ts`) |
| `STRIPE_SECRET_KEY` | `sk_test_your_stripe_secret_key` | Stripe secret key for Checkout & Billing Portal (`/api/stripe/checkout`) | Normal accounts see `"Billing is not enabled on this deployment"`; `is_demo` accounts can use `"Simulate Pro upgrade (Demo only)"` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_your_stripe_webhook_secret` | Signing secret for `POST /api/stripe/webhook` | Webhook endpoint returns `503` |
| `STRIPE_PRO_PRICE_ID` | *(commented: `price_...`)* | Optional existing Stripe monthly recurring Price ID | Creates inline `$29/mo` (`2900` cents) price data automatically |
| `STRIPE_PRO_ANNUAL_PRICE_ID` | *(commented: `price_...`)* | Optional existing Stripe annual recurring Price ID | Creates inline `$276/yr` (`27600` cents / `$23/mo`) price data automatically |
| `RESEND_API_KEY` | `re_your_resend_api_key` | Resend API key for client proposal emails, owner notifications, and `/contact` alerts | `sendEmail()` returns `{ sent: false, reason: "not_configured" }` and never throws; dashboard shows a **Copy link** toast fallback |
| `EMAIL_FROM` | `ScopeDesk <notifications@yourdomain.com>` | Verified sender address in Resend | Email delivery stays disabled (same fallback as above) |
| `CONTACT_EMAIL` | `support@yourdomain.com` | Inbox receiving `/contact` notifications | Falls back to `EMAIL_FROM`, then `NEXT_PUBLIC_SUPPORT_EMAIL`; messages are always stored in `public.contact_messages` |
| `UPSTASH_REDIS_REST_URL` | `https://your-redis.upstash.io` | Upstash Redis REST URL for shared distributed rate limiting across instances | Falls back automatically to per-instance in-memory rate limiting (`lib/rate-limit.ts`) |
| `UPSTASH_REDIS_REST_TOKEN` | `your-upstash-redis-rest-token` | Upstash Redis REST bearer token | Same in-memory fallback as above |

---

## 4. Supabase & Database Initialization

> **Canonical SQL execution order:**
> 1. **Run [`database/schema.sql`](database/schema.sql) first** — this is the single canonical, idempotent schema file that creates all 8 tables, enums, indexes, RLS policies, column grants, scope-lock triggers, and RPCs from scratch. *(The copies at `supabase/schema.sql` and `supabase/migrations/0001_init.sql` exist solely for Supabase CLI compatibility and are kept byte-for-byte identical by `npm run check:schema`.)*
> 2. **Optionally run [`database/seed.sql`](database/seed.sql) second** (after creating your first user account) if you want sample proposals inside your own non-demo workspace. *(Mirrored identically at `supabase/seed.sql`.)*

### Step 4.1 — Create a Supabase Project & Gather Variables Needed Before First Build

Before running your **first production build** (`npm run build` or `docker compose --env-file .env.local up -d --build`), create a Supabase project and collect these three credentials:

1. Sign in to [supabase.com/dashboard](https://supabase.com/dashboard) and create a new project in a region close to your application server (VPS / Docker host / Vercel Function Region).
2. Open **Project Settings → Data API** (or **Project Settings → API** on classic dashboard) and **Project Settings → API Keys** to copy each variable:

| Variable | Needed Before First Build? | Where to Find in Supabase Dashboard |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes (build-time + runtime)** | **Project Settings → Data API** → **Project URL** (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes (build-time + runtime)** | **Project Settings → API Keys** → **`anon` / `public`** key (or Publishable key) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Runtime (server-only)** | **Project Settings → API Keys** → **`service_role` / Secret** key *(never expose in client code or `NEXT_PUBLIC_*`)* |

> See [`docs/DATABASE.md`](docs/DATABASE.md) for the complete table, RLS policy, grant, RPC, trigger, and foreign-key index reference.

### Step 4.2 — Apply the Database Schema
Choose **either** option (both produce the exact same database):

- **Option A — Single-file SQL Editor install (fastest):**
  1. Open **SQL Editor → New Query** in Supabase.
  2. Paste the entire contents of `database/schema.sql` (identical to `supabase/schema.sql`).
  3. Click **Run**. The script is idempotent and creates all 8 tables (`profiles`, `projects`, `scope_items`, `milestones`, `change_orders`, `audit_events`, `stripe_events`, `contact_messages`), enums, indexes, RLS policies, column-level grants, scope-lock triggers, and RPCs (`get_public_project`, `decide_change_order_atomic`, `owns_project`).

- **Option B — Supabase CLI migrations:**
  ```bash
  npx supabase link --project-ref <your-project-ref>
  npx supabase db push
  ```

### Step 4.3 — Optional Sample Seed Data
- **One-Click Demo Sandboxes** automatically seed 3 realistic projects + SHA-256 signature hashes + `audit_events` for each visitor when they click **Enter Demo Workspace** (`lib/demo/seed.ts`).
- If you want sample data inside your own manually created account instead, sign up first (Section 8), then run `database/seed.sql` (identical to `supabase/seed.sql`) in the Supabase SQL Editor. It safely no-ops if no profile exists yet or if the workspace already has projects.

### Step 4.4 — Configure Supabase Auth Redirect URLs
1. Open **Authentication → URL Configuration** in Supabase.
2. Set **Site URL** to your production origin (e.g. `https://app.yourdomain.com`, or `http://localhost:3000` for local testing).
3. Add **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `https://app.yourdomain.com/auth/callback`
4. Ensure **Authentication → Providers → Email** is enabled (for quick local dev without SMTP, you can optionally disable **Confirm email**; keep it enabled in production).

---

## 5. Target 1 — VPS Deployment (Ubuntu / Debian Linux)

### 5.1 — Install Node.js 22 LTS & Nginx
```bash
sudo apt-get update && sudo apt-get install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # v22.x
npm -v    # 10.x
```

### 5.2 — Unpack, Configure, and Build
```bash
sudo mkdir -p /var/www/scopedesk
sudo chown "$USER:$USER" /var/www/scopedesk
# Copy or extract the clean source archive into /var/www/scopedesk
cd /var/www/scopedesk

cp .env.example .env.local
nano .env.local   # Fill in Supabase, NEXT_PUBLIC_APP_URL, CRON_SECRET, AUDIT_SALT, and optional keys
chmod 600 .env.local

npm ci
npm run build
```

### 5.3 — Run as a `systemd` Service
Create `/etc/systemd/system/scopedesk.service`:

```ini
[Unit]
Description=ScopeDesk Next.js Application
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/scopedesk
Environment=NODE_ENV=production
Environment=PORT=3000
EnvironmentFile=/var/www/scopedesk/.env.local
ExecStart=/usr/bin/npm run start -- -H 127.0.0.1 -p 3000
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start the service:

```bash
sudo chown -R www-data:www-data /var/www/scopedesk
sudo systemctl daemon-reload
sudo systemctl enable --now scopedesk
sudo systemctl status scopedesk
curl -s http://127.0.0.1:3000/api/health   # {"ok":true,"db":true}
```

### 5.4 — Reverse Proxy with Nginx & TLS
Create `/etc/nginx/sites-available/scopedesk`:

```nginx
server {
    listen 80;
    server_name app.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Enable the site and provision TLS with Certbot:

```bash
sudo ln -s /etc/nginx/sites-available/scopedesk /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d app.yourdomain.com
```

### 5.5 — Schedule Daily Demo Sandbox Cleanup (if `ENABLE_DEMO_LOGIN=true`)
Add a daily cron job (matching `vercel.json` schedule `0 3 * * *`) using your `CRON_SECRET`:

```bash
crontab -e
# Run daily at 03:00 UTC to purge demo accounts older than 24 hours:
0 3 * * * /usr/bin/curl -fsS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://app.yourdomain.com/api/cron/cleanup-demo >/dev/null
```

---

## 6. Target 2 — Docker & Docker Compose Deployment

ScopeDesk includes a multi-stage `Dockerfile` (Node.js 22 Alpine, `tini` signal handling, non-root `nextjs` user, `/api/health` JSON healthcheck), `.dockerignore`, and `docker-compose.yml` (external `${ENV_FILE:-.env.local}` configuration, persistent `scopedesk_next_cache` volume for Next.js cache storage, and bounded JSON log rotation).

### 6.1 — Build-Time vs Runtime-Only Environment Variables

Next.js statically inlines every `NEXT_PUBLIC_*` variable into the browser JavaScript bundle **during `docker build`**. Server secrets are read only at **container runtime**.

| Phase | Variables | Notes |
| --- | --- | --- |
| **BUILD time (required as `build.args` / `--build-arg`)** | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_JURISDICTION` | Passing `--env-file .env.local` to `docker compose` feeds all six `NEXT_PUBLIC_*` variables into `build.args` automatically. |
| **RUNTIME only (`env_file` / container environment)** | `SUPABASE_SERVICE_ROLE_KEY`, `AUDIT_SALT`, `CRON_SECRET`, `ENABLE_DEMO_LOGIN`, `AI_PROVIDER`, `AI_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `CONTACT_EMAIL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_PRICE_ID`, `STRIPE_PRO_ANNUAL_PRICE_ID`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Never bake server secrets into `Dockerfile` `ARG`s or image layers; supply them at runtime via `.env.local` or your orchestrator's secret store. |

> **What happens if a `NEXT_PUBLIC_*` variable is missing at build time?**
> - If `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is omitted during `docker build`, the compiled client bundle will contain empty/placeholder Supabase credentials even if you supply those variables later at container runtime — browser auth and portal hydration will fail, and production server startup (`instrumentation.ts`) will exit fast if the runtime env is also missing.
> - If `NEXT_PUBLIC_APP_URL` or legal identity vars (`NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_JURISDICTION`) are omitted at build time, links/metadata will fall back to `http://localhost:3000` and neutral operator text until you rebuild the image with the updated values.

### 6.2 — Using Docker Compose (Recommended)
```bash
cp .env.example .env.local
# Edit .env.local with your real Supabase, NEXT_PUBLIC_APP_URL, legal identity, and optional keys

# Pass --env-file so Docker Compose injects ALL NEXT_PUBLIC_* build args AND runtime env_file
docker compose --env-file .env.local up -d --build

# Check container health and logs
docker compose ps
docker compose logs -f scopedesk
curl -s http://localhost:3000/api/health   # {"ok":true,"db":true}
```

### 6.3 — Using Plain Docker CLI
```bash
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="https://your-project-id.supabase.co" \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="your-supabase-anon-key" \
  --build-arg NEXT_PUBLIC_APP_URL="https://app.yourdomain.com" \
  --build-arg NEXT_PUBLIC_COMPANY_NAME="Your Company LLC" \
  --build-arg NEXT_PUBLIC_SUPPORT_EMAIL="support@yourdomain.com" \
  --build-arg NEXT_PUBLIC_LEGAL_JURISDICTION="State of Delaware, United States" \
  -t scopedesk:latest .

docker run -d \
  --name scopedesk \
  --restart unless-stopped \
  --env-file .env.local \
  -p 3000:3000 \
  scopedesk:latest
```

Place Nginx, Caddy, or Traefik in front of port `3000` for HTTPS termination (passing `X-Forwarded-Proto: https` so `proxy.ts` enables `upgrade-insecure-requests` in the CSP), and schedule a daily call to `/api/cron/cleanup-demo` if demo logins are enabled.

---

## 7. Target 3 — Vercel Deployment

1. Push the repository to GitHub, GitLab, or Bitbucket, then import it in [vercel.com/new](https://vercel.com/new) (Next.js framework is auto-detected).
2. Add your Production environment variables in **Project Settings → Environment Variables** (at minimum `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `AUDIT_SALT`, `CRON_SECRET`, and your `NEXT_PUBLIC_COMPANY_NAME` / `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_LEGAL_JURISDICTION`).
3. **Align Function Region with Supabase (important for latency):**
   - In **Project Settings → Functions → Function Region**, pick the region closest to your Supabase database (e.g., `sin1` for Supabase `ap-southeast-1`, `iad1` for `us-east-1`, `fra1` for `eu-central-1`). `vercel.json` intentionally does not hardcode `"regions"` so you can match any Supabase region.
4. **Automatic Daily Cron:** `vercel.json` configures Vercel Cron to call `GET /api/cron/cleanup-demo` daily at `03:00 UTC`. Setting `CRON_SECRET` in Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` on cron invocations.
5. **Auth Redirect URL:** Add `https://<your-vercel-domain>/auth/callback` in Supabase **Authentication → URL Configuration**.
6. **Optional Stripe Webhook:** In Stripe **Developers → Webhooks**, point `https://<your-vercel-domain>/api/stripe/webhook` at these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
   Copy the signing secret into `STRIPE_WEBHOOK_SECRET` and redeploy.

---

## 8. First Account Creation & Workspace Owner / Admin Model

### How Roles & Tenancy Work (Actual Implementation)
ScopeDesk uses **workspace-owner multi-tenancy** enforced by Supabase Auth and PostgreSQL Row Level Security:

- Every registered agency user owns a single workspace (`profiles.id = auth.uid()` and `projects.user_id = auth.uid()`).
- There is **no separate super-admin UI panel**. Privileged operations (signing proposals on `/p/[slug]`, writing immutable `audit_events`, syncing Stripe subscription tiers, storing `/contact` messages, and provisioning/cleaning up demo sandboxes) execute strictly in trusted Next.js server code using `SUPABASE_SERVICE_ROLE_KEY` (`lib/supabase/admin.ts`).
- End-user JWTs cannot escalate privileges: `profiles` restricts authenticated `UPDATE` grants exclusively to `(full_name, agency_name, brand_color, currency)`.

### Creating Your First Workspace Account
1. Open `/signup` on your deployed app.
2. Enter your full name, agency/studio name, email, and password (minimum 8 characters), check the Terms & Privacy agreement box, and submit.
3. Click the confirmation link sent by Supabase Auth (redirects to `/auth/callback` → `/dashboard`), or sign in immediately if email confirmation is disabled in local development.
4. Open `/dashboard/settings` to configure your agency display name, default currency, and (on Pro) custom portal brand color.

### Optional: Manually Promoting an Operator Account to Pro (Without Stripe)
If you self-host without Stripe and want to grant Pro tier to your own operator account, run this in the Supabase SQL Editor (never possible from the browser):

```sql
update public.profiles
set plan_tier = 'pro', subscription_status = 'active'
where id = (select id from auth.users where email = 'you@yourdomain.com');
```

---

## 9. Branding & Legal Customization

1. **Company, Support Email & Legal Pages**: Set `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SUPPORT_EMAIL`, and `NEXT_PUBLIC_LEGAL_JURISDICTION` in your environment. These drive `/privacy`, `/terms`, `/contact`, the site footer (`components/layout/site-footer.tsx`), and transactional email footers (`lib/site-config.ts`). Update `LEGAL_LAST_UPDATED` in `lib/site-config.ts` whenever you edit legal copy, and **have a qualified lawyer review `/privacy` and `/terms`** before serving live customers.
2. **Logo & Metadata**: Update `components/brand/logo.tsx`, `app/layout.tsx`, `app/opengraph-image.tsx`, and `app/page.tsx`.
3. **Theme Colors & Plan Limits**: Update CSS variables in `app/globals.css` and plan constants (`FREE_MAX_ACTIVE_PROJECTS`, `FREE_MAX_CHANGE_ORDERS_PER_PROJECT`, `PRO_MONTHLY_PRICE_USD`, `DEFAULT_BRAND_COLOR`) in `lib/plans.ts`.

---

## 10. Authentication, Public Client Portal Security, RLS & Demo Sandbox

### Database RLS & Trigger Matrix (`database/schema.sql` / `supabase/schema.sql`)

| Table | `anon` | `authenticated` | `service_role` (Server-only) |
| --- | --- | --- | --- |
| `profiles` | None | `SELECT` own row; `UPDATE (full_name, agency_name, brand_color, currency)` only | Full (Stripe webhooks, demo provisioning) |
| `projects` | None (`get_public_project` RPC only) | CRUD own rows (`user_id = auth.uid()`); locked fields protected by `guard_project_integrity` | Full (client signature lock) |
| `scope_items` | None | CRUD on own unlocked projects; `is_completed` / `sort_order` only when locked (`guard_locked_scope_items`) | Full |
| `milestones` | None | CRUD on own unlocked projects; `status` / `sort_order` only when locked (`guard_locked_milestones`) | Full |
| `change_orders` | None | Create pending `agency` orders, quote client requests, revise declined orders (`supersedes_id`), delete pending (`guard_change_order_integrity`) | Full (client requests & atomic decision RPC) |
| `audit_events` | None | `SELECT` on own projects only (no insert/update/delete) | Insert-only audit trail |
| `stripe_events` | None | None | Webhook idempotency log |
| `contact_messages` | None | None | Public `/contact` storage |

### Mutating Endpoints & Authorization Model

| Endpoint / Action | Auth Mechanism | Protection Layers |
| --- | --- | --- |
| `app/dashboard/actions.ts` (all workspace Server Actions) | Required Supabase Auth session (`requireAuthUser()`) | Zod validation, `user_id = user.id` scoping, PostgreSQL RLS, scope-lock triggers, Free/Pro plan gating; `toggleDemoPlanAction` & `resetDemoWorkspaceAction` additionally enforce `profiles.is_demo === true` |
| `POST /api/ai/draft-scope` | Required Supabase Auth session (`401` if unauthenticated) | Zod validation, per-user/IP rate limit (`10/min`), deterministic template fallback |
| `POST /api/stripe/checkout` | Required Supabase Auth session (`401` if unauthenticated) | Zod validation, per-user/IP rate limit (`10/min`), server-owned Stripe session creation |
| `POST /api/stripe/webhook` | Stripe HMAC signature (`constructEvent`) | Event-ID idempotency in `stripe_events`, service-role plan sync |
| `GET`/`POST /api/cron/cleanup-demo` | `Authorization: Bearer <CRON_SECRET>` | Zod header format + SHA-256 `timingSafeEqual` |
| `POST /api/portal/[slug]/approve` *(intentional no-login client action)* | Unguessable public slug (never exposes `draft`) | Rate limit (`10/min/IP`), Zod validation, `canApproveProposal` state guard, atomic conditional `UPDATE` (`status = 'sent' AND locked_at IS NULL`), SHA-256 canonical snapshot + `audit_events` |
| `POST /api/portal/[slug]/change-orders` *(intentional no-login client action)* | Unguessable public slug | Rate limit (`10/min/IP`), Zod validation, `canRequestChangeOrder` (`approved` only), `audit_events` |
| `POST /api/portal/[slug]/change-orders/[orderId]/decision` *(intentional no-login client action)* | Unguessable public slug + change order UUID | Rate limit (`15/min/IP`), Zod validation, `canDecideChangeOrder`, atomic Postgres RPC `decide_change_order_atomic` (row lock + milestone creation in one transaction), `audit_events` |
| `POST /api/contact` *(intentional public contact form)* | Public | Rate limit (`5 / 10 min / IP`), Zod validation, salted IP hash, service-role insert into `contact_messages` |

### Isolated One-Click Demo Sandbox (`ENABLE_DEMO_LOGIN=true`)
- Clicking **Enter Demo Workspace** (`demoSignInAction`) enforces a per-IP limit (`5` sandboxes/hour) and a global cap (`200` active `is_demo = true` profiles).
- Creates a unique passwordless auth user (`demo-<hex>@demo.scopedesk.invalid`), seeds 3 realistic **Northstar Studio** projects (with real canonical SHA-256 `signed_document_hash` and `audit_events`), and signs the browser in via a single-use server-side OTP (`generateLink` + `verifyOtp`).
- Demo accounts always start on the **Free** tier; when Stripe is unconfigured, only `is_demo` users can toggle simulated Pro upgrades (`toggleDemoPlanAction` returns `403` for regular signups).
- Demo users older than 24 hours are purged by `/api/cron/cleanup-demo` (cascading all workspace data). Set `ENABLE_DEMO_LOGIN=false` to disable demo logins completely.

---

## 11. Reviewer Guide — Accessing the Live Demo

A Vibe96 reviewer can test every workflow immediately with **no credentials required**:

1. Visit **https://scopedesk-one.vercel.app** and click **Try Demo** (or go directly to **https://scopedesk-one.vercel.app/login** and click **Enter Demo Workspace**).
2. You will enter a private, isolated **Northstar Studio** sandbox (Free tier) pre-seeded with 3 proposals:
   - **Marketing Website Redesign** (`sent`): Click **Try the client view** on the dashboard banner to open `/p/[slug]` in a new tab, inspect the Scope-Creep Shield, type any signer name, check the electronic signature consent box, and click **Approve & Lock Scope** to generate a SHA-256 Signature Certificate and lock the scope.
   - **Brand Identity Refresh** (`approved`): Test toggling deliverables, clicking **Mark Paid** on a milestone (watch **Paid to date** update immediately and persist across reloads + log `milestone_paid` in **Activity & Audit Trail**), opening `/p/[slug]` to inspect the seeded SHA-256 Signature Certificate, submitting a client change request, and seeing Free-tier quoting protection + declined change order **Revise and re-send**.
   - **Mobile App MVP Discovery Sprint** (`completed`): Verify completed projects are read-only until **Reopen Project** is clicked (logging `project_reopened`).
3. Visit **/dashboard/projects/new** to test the **AI Scope Drafter** and 3 starter templates (**Website**, **Branding**, **App MVP**).
4. Visit **/dashboard/billing** to test **Simulate Pro upgrade (Demo only)**, then return to **/dashboard/settings** to test Pro custom portal brand colors.
5. Click **Reset demo data** in the top banner at any time to restore the initial 3-project state, or register a fresh non-demo account at **/signup** to verify real-account behavior (no demo banner, no simulated Pro toggle).

---

## 12. Creating a Clean Submission Archive

Run the included verification and packaging scripts before uploading a ZIP archive:

```bash
npm run check:schema   # Ensures database/ and supabase/ SQL files are byte-for-byte identical
npm run check:hygiene  # Verifies no .env files, secrets, or build artifacts are present
npm run package:zip    # Builds ScopeDesk-v<version>.zip + .sha256 checksum and verifies every entry
```

`npm run package:zip` builds a deterministic ZIP rooted at `ScopeDesk/` (pass `--from-head` to package committed Git `HEAD` only), programmatically verifies CRC-32 checksums, required files, SQL parity, PNG screenshot validity, zero forbidden paths (`.env`, `.env.local`, `node_modules/`, `.next/`, `.git/`, `build/`, `dist/`, `test-results/`, `playwright-report/`, `*.tsbuildinfo`, `*.zip`, `*.sha256`), and zero embedded secrets, and writes `<archive>.sha256`.

---

## 13. Troubleshooting

- **Startup error: `ScopeDesk startup failed due to invalid production environment variables`**
  - `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is unset or still a placeholder. Set real values and restart (for Docker, rebuild with `--build-arg` as well).
- **Email confirmation redirects to `localhost`**
  - Verify `NEXT_PUBLIC_APP_URL` matches your live HTTPS origin and that `<YOUR_APP_URL>/auth/callback` is listed in Supabase **Authentication → URL Configuration → Redirect URLs**.
- **Portal signing, demo login, or `/contact` returns `503`**
  - `SUPABASE_SERVICE_ROLE_KEY` is missing or invalid in server environment variables.
- **Database trigger error (`insufficient_privilege` / `This proposal is signed and locked`)**
  - Expected protection when attempting to edit frozen deliverables/pricing on an `approved` or `completed` project — use **Change Orders** instead. If milestone status updates fail on an older database, re-run `database/schema.sql` so `guard_locked_milestones()` is installed.
- **Testing Stripe webhooks locally**
  - Run `stripe listen --forward-to localhost:3000/api/stripe/webhook`, paste the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET` in `.env.local`, restart `npm run dev`, and trigger events with `stripe trigger checkout.session.completed` or `stripe trigger invoice.payment_failed`.
- **Resend email not configured**
  - Intentional no-crash behavior: **Send to client** still marks proposals `sent` and presents a toast with a one-click **Copy link** button.
- **Slow responses on Vercel**
  - Confirm **Vercel Project Settings → Functions → Function Region** matches your Supabase database region (for example, `sin1` for Supabase `ap-southeast-1`).
