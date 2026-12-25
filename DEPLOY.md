# Deploying CareRoute (Supabase + Vercel)

One Supabase project holds the database for every service (one Postgres schema each).
Four Vercel projects, one per app, deploy from this GitHub repository on every push to
`main`.

| Vercel project (suggested name) | Root Directory | Environment variables |
| --- | --- | --- |
| `careroute` | `apps/careroute` | optional: `FUNDED_MODEL_KEY` and `DATABASE_URL` (visitors chat with no key) |
| `riverbend-clinic` | `apps/clinic` | `DATABASE_URL`, `CRON_SECRET`, `RECEIPT_PRIVATE_JWK` |
| `riverbend-rides` | `apps/transport` | `DATABASE_URL`, `CRON_SECRET`, `RECEIPT_PRIVATE_JWK` |
| `riverbend-pharmacy` | `apps/pharmacy` | `DATABASE_URL`, `CRON_SECRET`, `RECEIPT_PRIVATE_JWK` |

Never paste a password or connection string into a chat, an issue or a committed file.

## 1. Supabase

1. Create a project at https://supabase.com/dashboard (any region; the demo city runs on
   US Eastern time, so `us-east-1` keeps latency low). Save the database password in your
   password manager.
2. Open **Connect** and copy two connection strings, with your password filled in:
   - **Transaction pooler** (port 6543): this is `DATABASE_URL`.
   - **Session pooler** (port 5432): this is `DATABASE_MIGRATION_URL`.
3. Put both in a file named `.env` at the repository root (git-ignored), as in
   `.env.example`.
4. Create the tables and the demo data:

   ```bash
   npm run db:migrate -w @careroute/db
   npm run db:seed -w @careroute/db
   ```

   The services' schemas (`clinic`, `transport`, `pharmacy`) are not exposed through
   Supabase's Data API: only the apps' server code reads them, with the connection string.

## 2. Vercel

For each row of the table above:

1. https://vercel.com/new → import `carerouteproject-cmyk/carerouteproject` (give Vercel's
   GitHub app access to the repository the first time).
2. Set the **Project Name** and the **Root Directory**. Leave the framework (Next.js),
   build and install commands at their defaults: Vercel installs the npm workspaces from
   the repository root and clones the `vendor/agentic-web` submodule.
3. Add the environment variables for that project:
   - `DATABASE_URL`: the **transaction pooler** string (port 6543).
   - `CRON_SECRET` (clinic only): any long random string. Vercel sends it to
     `/api/cron/refresh-slots` once a day (`apps/clinic/vercel.json`), which adds the
     appointment slots for new days.
4. Deploy.

### Setting the secrets from the command line

Instead of typing them in the dashboard, once `.env` is filled in and you are logged in
to the Vercel CLI (`npx vercel login`), run from the repository root:

```bash
node scripts/push-vercel-env.mjs
```

The first time add `--receipt-keys`, and `--free-model` to pay for visitors' chats (put an
Otari key with a low spending limit in `.env` as `FUNDED_MODEL_KEY`). It sets `DATABASE_URL`
and a random `CRON_SECRET` on the three partner projects, through stdin, without printing them. Supabase's pooler host depends on the
project (`aws-0`, `aws-1` or `aws-2`): copy it from **Connect**, don't guess it.

## 3. Link the sites to each other

Each site needs the others' production URLs: the partner sites accept bookings only from
CareRoute's exact origin, and CareRoute connects the Riverbend sites by default.

1. Copy each project's production domain, such as `https://riverbend-clinic.vercel.app`.
2. Put them in `productionUrl` in `scripts/agent-sites.mjs` (no trailing slash).
3. Commit and push: Vercel redeploys all four. On Vercel builds (`VERCEL=1`),
   `scripts/sync-runtime.mjs` writes those URLs into each app's `public/js/site-urls.js`.

## 4. Check

```bash
node vendor/agentic-web/conformance/check_site.mjs https://<careroute-domain>/
```

Submit `https://<careroute-domain>/` to Devpost: the check opens exactly that URL.
