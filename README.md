# ScopeDesk

**ScopeDesk** is a B2B Micro-SaaS application for freelancers and boutique agencies: **Client Proposals, Scope-Creep Shield, Change-Order Billing, and a No-Login Client Approval Portal**.

Send structured proposals with explicit out-of-scope boundaries, lock the signed scope at the database level once the client approves, turn extra requests into priced change orders, export clean print/PDF scope records, and monetize workspaces with Free & Pro Stripe subscriptions.

---

## Key Features

- **Proposal Builder & Scope-Creep Shield (`/dashboard/projects/new` & `/dashboard/projects/[id]`)**
  - Dynamic list builders for **In-Scope Deliverables**, **Explicit Exclusions (Out-of-Scope Shield)**, and **Payment Milestones** with auto-calculated proposal totals.
  - Database-enforced scope lock (`supabase/schema.sql` triggers) prevents altering agreed deliverables, base pricing, or milestones after client sign-off.
- **AI Scope Drafter (`/api/ai/draft-scope`)**
  - Paste any messy client email or Slack brief to generate structured deliverables, out-of-scope exclusions, and milestones.
  - Supports **Google Gemini** (`AI_PROVIDER=GEMINI`) and **OpenAI** (`AI_PROVIDER=OPENAI`).
  - Automatically runs in **Demo Template Mode** when `AI_API_KEY` is not configured, so evaluations and demos work out of the box.
- **Public Client Approval Portal (`/p/[slug]`)**
  - Clean, agency-branded portal requiring no client account or password.
  - One-click **Approve & Lock Scope** electronic signature (`approved_by_name`, `approved_at`, `locked_at`).
  - **Change Order Workflow**: clients can approve/decline agency-quoted change orders or submit **Request Additional Work (Change Order)** requests; revised totals update immediately.
  - **Print / Save as PDF** button with dedicated `@media print` styling.
- **Agency Dashboard & Settings (`/dashboard`, `/dashboard/settings`)**
  - Live KPI cards (Active Projects, Locked Scope Value, Pending Change Orders, Approved Projects).
  - Search, status filter pills (`All`, `Draft`, `Sent`, `Approved`, `Completed`), portal link copy, and delete confirmation dialog.
  - Responsive desktop header + mobile navigation drawer.
  - Agency profile, default currency, and live-preview portal accent color picker.
- **SaaS Monetization & Billing (`/dashboard/billing`)**
  - **Free tier**: up to 3 active projects, 1 change order per project, default ScopeDesk Indigo branding.
  - **Pro tier ($29/mo or $23/mo billed annually)**: unlimited active projects, unlimited change orders, custom agency brand colors.
  - Includes `/api/stripe/checkout`, `/api/stripe/webhook`, and a **Demo Mode: Simulate Pro Upgrade** toggle when `STRIPE_SECRET_KEY` is absent.
- **One-Click Demo Account (`/login`)**
  - Provisions and signs into a pre-seeded **Northstar Studio** workspace (`3` realistic projects, deliverables, exclusions, milestones, and a pending change order) with a single click—plus a **Reset demo data** button in the header.

---

## Tech Stack

- **Framework**: Next.js 16.5 (App Router, TypeScript, Turbopack, Cache Components)
- **UI**: Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide React, Sonner toasts
- **Database & Auth**: Supabase (PostgreSQL, Auth, Row Level Security, `SECURITY DEFINER` public RPC)
- **Validation**: Zod v4
- **Payments**: Stripe Checkout, Billing Portal & Webhooks (`stripe`)
- **AI Drafting**: Gemini (`gemini-2.5-flash`) / OpenAI (`gpt-4o-mini`) + deterministic fallback parser

---

## Folder Structure

```text
app/
  (auth)/
    actions.ts              # Sign in, Sign up & One-Click Demo Server Actions
    login/page.tsx          # Login page with One-Click Demo button
    signup/page.tsx         # Account creation page
  api/
    ai/draft-scope/route.ts # AI Scope Drafter endpoint (Gemini / OpenAI / fallback)
    portal/[slug]/          # Public client portal read, approve & change-order APIs
    stripe/
      checkout/route.ts     # Stripe Checkout & Billing Portal session creator
      webhook/route.ts      # Stripe subscription webhook sync
  auth/callback/route.ts    # Supabase Auth PKCE / OTP callback
  dashboard/
    actions.ts              # Authenticated CRUD, plan limits & demo simulation actions
    billing/page.tsx        # Plan usage, Stripe Checkout & Demo Pro toggle
    projects/new/page.tsx   # New proposal builder + AI Scope Drafter
    projects/[id]/page.tsx  # Project tracking, editing & change orders
    settings/page.tsx       # Agency profile, currency & branding settings
    layout.tsx              # Protected workspace shell + mobile nav drawer
    page.tsx                # KPI cards & searchable/filterable project list
  p/[slug]/page.tsx         # Public Client Approval Portal
  page.tsx                  # Marketing landing page with interactive preview & pricing
components/
  auth/                     # Login & signup forms + One-Click Demo button
  billing/                  # Upgrade prompt modal & billing panel
  dashboard/                # KPI list, mobile drawer, nav, settings & project controls
  landing/                  # Interactive portal preview & pricing section
  portal/                   # Client approval portal & @media print PDF layout
  projects/                 # Proposal form & AI Scope Drafter modal
  ui/                       # shadcn/ui primitives
lib/
  ai/fallback-drafter.ts    # Deterministic client-brief parser fallback
  demo/                     # Demo account seeding & passwordless OTP provisioning
  stripe/server.ts          # Server-only Stripe SDK helper
  supabase/                 # Browser, server, admin & session proxy clients
  env.ts                    # Typed environment variable helpers
  plans.ts                  # Free vs Pro plan limits and helpers
  validations.ts            # Zod validation schemas
supabase/
  schema.sql                # Complete PostgreSQL schema, triggers, RLS & public RPC
types/
  database.ts               # Typed Supabase tables, enums & functions
  portal.ts                 # Public portal & API envelope types
proxy.ts                    # Next.js 16 session refresh & /dashboard protection
```

---

## 5-Minute Setup Guide

### 1. Install dependencies

```bash
npm install
```

### 2. Create a Supabase project & apply the schema

1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor → New Query**, paste the entire contents of `supabase/schema.sql`, and run it.
   - This creates `profiles`, `projects`, `scope_items`, `milestones`, `change_orders`, scope-lock triggers, RLS policies, and the `get_public_project` RPC.
3. In **Project Settings → API**, copy:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
   - Publishable / `anon` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`)

### 3. Configure `.env.local`

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in at minimum your Supabase credentials and app URL:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Auth URL configuration**: In Supabase **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` (and your production domain's `/auth/callback`) to **Redirect URLs**.

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Click **Try Demo** (or go to `/login` and click **Enter Demo Workspace**) to launch the seeded demo immediately.

### 5. Deploy to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it into [Vercel](https://vercel.com/).
2. Add all environment variables from `.env.local` to Vercel Project Settings (setting `NEXT_PUBLIC_APP_URL` to your production URL, e.g. `https://yourdomain.com`).
3. Deploy!

---

## Enabling Live AI Scope Drafting

By default (when `AI_API_KEY` is omitted or left as a placeholder), `/api/ai/draft-scope` runs in **Demo Template Mode** using `lib/ai/fallback-drafter.ts`.

To enable live LLM generation:

- **Google Gemini**:
  ```env
  AI_PROVIDER=GEMINI
  AI_API_KEY=your-gemini-api-key
  ```
- **OpenAI**:
  ```env
  AI_PROVIDER=OPENAI
  AI_API_KEY=sk-...
  ```

---

## Enabling Live Stripe Billing

When `STRIPE_SECRET_KEY` is omitted or left as a placeholder, `/dashboard/billing` displays a **Demo Mode: Simulate Pro Upgrade** button so evaluators can test Free vs Pro limits immediately.

To enable live Stripe Checkout and subscription webhooks:

1. Add your Stripe keys to `.env.local` / Vercel:
   ```env
   STRIPE_SECRET_KEY=sk_live_... # or sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```
   *(Optional)* Set `STRIPE_PRO_PRICE_ID` and `STRIPE_PRO_ANNUAL_PRICE_ID` to use existing Stripe Price IDs; otherwise ScopeDesk creates inline `$29/month` and `$276/year` subscription line items automatically.
2. In Stripe **Developers → Webhooks**, add an endpoint pointing to:
   ```text
   https://yourdomain.com/api/stripe/webhook
   ```
3. Subscribe to these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

For local webhook testing with the Stripe CLI:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

---

## One-Click Demo & Production Controls

- **How it works**: Clicking **Enter Demo Workspace** on `/login` invokes `demoSignInAction`, which creates (if needed) the demo user (`DEMO_USER_EMAIL`, default `demo@scopedesk.app`), seeds 3 realistic projects (`Brand Identity Refresh`, `Marketing Website Redesign`, `Mobile App MVP Discovery Sprint`) if none exist, and exchanges a server-minted single-use OTP token—no password is stored in client or server code.
- **Disabling Demo Login in production**: Set `ENABLE_DEMO_LOGIN=false` in your production environment variables to hide the One-Click Demo card on `/login` and `/signup`.

---

## Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm run build
```
