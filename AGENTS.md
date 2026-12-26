# AGENTS.md — context for AI coding assistants working on CareRoute

Give this file to your AI assistant (Claude Code, Cursor, Copilot, Codex…) before it
touches the code. It explains what the project is, the rules it must follow, how the code
is organized and what is left to do. Keep it up to date when something here changes.

## 1. What CareRoute is

CareRoute is our entry for the **Cognizant Open Agentic Web Challenge** on Devpost
(https://cognizant-agenticweb.devpost.com/). Submissions close **January 11, 2027,
16:00 UTC**.

The product: an AI assistant for older people and people with low vision or reduced
mobility that **coordinates several independent websites for one errand**, by voice or
written chat. Example: *"Book me a cardiology appointment next week, a wheelchair van so
I arrive on time, and have my blood pressure pills delivered."*

The demo city is the fictional **Riverbend**. It has three independent partner sites,
each a full "agentified" website with its own assistant, plus the coordinator:

| App folder | Site | Network name | Local URL |
| --- | --- | --- | --- |
| `apps/careroute` | CareRoute coordinator: one page at `/` (`/app` redirects there) | `careroute_coordinator` | http://careroute.localhost:3000 |
| `apps/clinic` | Riverbend Health Clinic: doctors, appointments | `riverbend_clinic` | http://clinic.localhost:3001 |
| `apps/transport` | Riverbend Rides: accessible rides by zone | `riverbend_rides` | http://rides.localhost:3002 |
| `apps/pharmacy` | Riverbend Pharmacy: medicines, pickup or delivery | `riverbend_pharmacy` | http://pharmacy.localhost:3003 |

**CareRoute is not tied to these three sites.** Each role it coordinates (health care,
transport, pharmacy, other service) is a *link slot* that the visitor can bind to **any**
Open Agentic Web site from the panel's "Connected services" card. The Riverbend sites are
only the demo defaults. See §5, "Connecting any business".

**What we submit to the judges:** `https://<careroute-domain>/`. CareRoute is one page:
the assistant comes first, then how it works, openness, accessibility and privacy. The
conformance check opens exactly the submitted URL and does not follow links, so the chat
must stay on `/`. `/app` (the old panel) redirects to `/`.

The **accessibility layer** (`packages/a11y/browser/careroute-a11y.js`) adds voice to any
site built with Cognizant's runtime, ours or anyone's: `attachVoice()` waits for the
runtime's chat (`#ns-input`, `#ns-msgs`, `#ns-send`) and attaches, before or after boot.
Other sites import it from `https://careroute-tau.vercel.app/a11y/careroute-a11y.js`
(CORS `*` on `/a11y/*` in `apps/careroute/next.config.ts`); the page's "For businesses"
section (`ForBusinesses.tsx`, nav link) shows the snippet and how a business joins.
Controls: "Speak" (continuous recognition, sends after a 1.8 s pause), "Read aloud"
(replies, numbered choice lists, consent cards, confirmation dialogs), "Hands-free"
(listens again after each reply), voice (the most natural English voice the browser
has is picked first by `voiceScore`: Edge "Natural", Google online, Apple enhanced; the
visitor picks Female or Male, each the most natural voice of that gender, US first, by
`bestVoice`; robotic voices only as a last resort) and speed; saved in localStorage `careroute.voice.v1`.
English only for now (`en-US`). Voice mode (read aloud + hands-free) is toggled by any
`[data-voice-toggle]`: every site's navigation starts with a "🎧 Voice mode" button,
the first Tab stop (`SiteNav.tsx`, `*App.tsx` headers; no skip link, by the team's choice). With
`attachVoice({ entry: true, siteName })` Alt+V toggles it too (window capture,
`event.code`), the first Tab of a visit always lands on the toggle (browsers otherwise
start from the last click or the #fragment), each change shows a `.voice-toast`, and
a page without a toggle gets a skip-link style button. A blocked microphone turns off
hands-free only; voice mode is on while reading aloud is. Browsers forbid
speech before a key press, so this is how a blind visitor starts. Each layout loads
`/a11y/careroute-a11y.css` in `<head>` so the nav button is styled at once.
Stop (silence now; drops what was being dictated and holds hands-free until the next
reply) and Repeat (re-reads the pending options or card, else the last thing said)
buttons; saying "options" does the same. In voice mode a choice list or consent card
takes the keyboard: focus goes to its first button, arrow keys move within it and each
button is read on focus ("2 of 3: …"); Tab still leaves. Consent cards are read without
the token estimate and with the site as a name (`spokenSite`). Dictation keeps the live
wording when Chrome's final pass drops numbers or words (`keepWhatWasSaid`).
Booking windows speak through the page that opened them: `PartnerWindow.speak` posts
`{protocol:"careroute-voice/v1", type:"say", text}` to `window.opener` at the caller's
origin (a new window cannot speak before a key press). It sends only on-screen words:
the summary, field labels on focus, errors and the outcome, never typed values.
`VoiceLayer.readFromWindow` reads them only when reading aloud is on, ignores frames
inside the page and non-https origins, and turns the microphone off while the window
is open.
By voice the visitor picks a choice by number or words, answers a consent card with
"allow" (once only, never "always allow") or "decline", and says "repeat" / "stop
listening". **Choose by voice, confirm with a key:** a confirmation dialog (book, order,
cancel) is read in full with the microphone off; then, in voice mode only, focus moves to
its confirm button, so Enter confirms and Escape cancels. Each control shows only
where the browser supports it, and written chat always works.

## 2. Hard rules (the hackathon and the team)

1. **Everything in English**: code, identifiers, comments, UI text, docs, commit
   messages. Comment the code as you write it (JSDoc/TSDoc on every exported function).
2. **The site must pass Cognizant's conformance check** (`vendor/agentic-web/conformance/check_site.mjs`).
   Most important points:
   - **The agents run in the visitor's browser.** A chat that runs on our own server
     FAILS. Next.js only serves pages, the agent files and our business API.
   - The agent files (`agent-manifest.json`, `<network>.network.json`, `links.json`,
     `agent-mcp.json`, `.well-known/nsdeploy*.json`) must be sent with
     `Access-Control-Allow-Origin: *`. `packages/agent-kit/src/next.ts` does this; every
     app's `next.config.ts` uses it.
   - **Irreversible actions must ask the visitor first** (effect `"irreversible"` → the
     confirmation dialog).
   - The chat must work **without signing in**, on the exact URL we submit: the checker
     does not follow links to other pages.
3. **Never edit `vendor/agentic-web`** (git submodule, Cognizant's repo). The runtime is
   copied unchanged into each app's `public/runtime/` by `npm run agents:sync`.
4. **No secrets in git.** `.env`, `.env.local` and friends are ignored. Never put an API
   key, a database password or personal data in a committed file. The visitor's AI key is
   typed in the page ("AI model settings") and stays in their browser.
5. **Privacy design.** Agents plan with **zones, ids, dates and times**, never with names,
   phone numbers or street addresses. Personal details are typed only on the providing
   site's own form or its partner window (see §5). Results returned to an agent hold codes
   and public details only.
6. The demo video (< 2 min, our own voice, on YouTube) and all submission text must be in
   English.

## 3. Stack

- **Monorepo**: npm workspaces + Turborepo (`turbo.json`). Node ≥ 22. (pnpm is not used.)
- **Apps**: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 (strict).
- **Database**: Postgres on **Supabase**, through **Drizzle ORM** and `postgres` (postgres.js).
  Each service has its own Postgres schema: `clinic`, `transport`, `pharmacy`.
- **Validation**: zod 4. **Tests**: vitest.
- **Hosting**: Vercel (one Vercel project per app) + Supabase.
- **Agents**: Cognizant's agentify-website skill and browser runtime (Neuro SAN networks in
  HOCON, compiled to `.network.json`). Default model router: Otari.

## 4. Repository layout

```
apps/<site>/
  public/                     Served as-is. The agent side of the site.
    agent-manifest.json       Site manifest (networks, router, actions, bridge).
    <network>.hocon           SOURCE of the agent network. Edit this.
    <network>.network.json    GENERATED from the .hocon (npm run agents:build). Commit it.
    links.json, agent-mcp.json, .well-known/   Generated or static agent files.
    site.js                   Boots the assistant (dialogs, greeting).
    site-actions.js           The page's website_* tools for its own assistant.
    js/<site>-page.js         The PAGE OBJECT: single source of page state + operations.
    js/<site>-api.js          Browser client of the site's own /api routes.
    js/partners.js            Origins allowed to call this site's writes.
    bridge/bridge-actions.js  Actions shared with OTHER sites (reads for "*", writes for listed origins).
    bridge/*-window.js        The window a partner's booking opens on this site.
    js/site-urls.js           GENERATED: every site's URL for this environment.
    runtime/ kit/ a11y/       COPIED by npm run agents:sync. Git-ignored. Never edit here.
  src/
    app/page.tsx              Server component: loads data, renders the client app.
    app/api/**/route.ts       Business API. Validates with zod, applies domain rules.
    components/*.tsx          React UI. Talks ONLY to the page object.
    server/*-repository.ts    Drizzle data access (server-only).
    server/*-types.ts         Shared response types.
    lib/*-page-types.ts       TypeScript view of the JS page object.
packages/
  domain/      Pure business rules (no I/O), with tests. One file per service.
  db/          Drizzle schemas, client, seed. Migrations go to supabase/migrations.
  agent-kit/   Shared glue: Next headers, route helpers, React hooks, and browser
               modules (assistant-mount.js, json-api.js, partner-window.js, CSS).
  a11y/        browser/careroute-a11y.js: voice input and output for the chat.
scripts/
  agent-sites.mjs   The registry of sites (add a site = one line here).
  sync-runtime.mjs  Copies runtime + kit + a11y into each app's public/.
  build-agents.mjs  Builds/checks every .hocon into .network.json.
  render-city.mjs   Photographs the 3D city into the images CareRoute's page shows.
  render-clinic.mjs Photographs the clinic's 3D building.
  render-rides.mjs  Photographs the rides' 3D city, map and vehicles.
  cut-capsule.mjs   Cuts the pharmacy's capsule photo into the pieces its page moves.
  crop-packs.mjs    Crops and colors the photos of the pharmacy's products.
  scene-studio.mjs, scene-sheet.js   What both use: the browser, and the sheets of photographs.
design/               Design mockups. Not part of any app.
supabase/migrations/  SQL generated by drizzle-kit. Commit them.
vendor/agentic-web/   Cognizant's repo (submodule). Read-only.
```

## 5. Architecture patterns (follow them in new code)

**One page object per site.** `public/js/<site>-page.js` holds the page state and every
operation (search, show, book…). Three callers share the *same module instance*, loaded
by the *same URL*: the React page (via `importPublicModule` + `useSyncExternalStore`),
`site-actions.js` (the assistant's tools) and `site.js` (dialog details). So a click and an
assistant action change the same state. React never re-implements an operation.

**Business rules live in `packages/domain`** as pure functions that return
`{ ok: true, ... }` or `{ ok: false, reason, field }`. They never throw to refuse:
Cognizant's runtime reports a thrown error to the model as "unknown outcome". API routes
answer refusals with HTTP 200, malformed input with 400, crashes with 500.

**Reads are GET, writes are POST.** Everything that changes nothing (searches, quotes,
checks) is a GET route parsed with `parseQuery`, called with `JsonApi.read()` (input as JSON
in the `input` query parameter), so it never carries personal data. Cognizant's check
FAILs a site whose irreversible action sends any POST before the visitor answers, so the
confirmation dialog's details come from GET reads only; the final POST re-checks
everything, personal details included.

**Every write is a transaction** with a lock (row lock or `pg_advisory_xact_lock`) and
re-runs the same domain check inside it, so two visitors can't take the last slot, vehicle
or unit.

**Action effects**: `read` (changes nothing), `write` (changes the page; call only when the
visitor asks), `irreversible` (books/orders; the browser asks the visitor first). The
dialog's details come from the site's own read-only check (a GET), so the visitor rarely
confirms something the server would refuse.

**Security headers and write guards.** `agent-kit/src/next.ts` sends every site's Content-Security-Policy, nosniff, referrer and
permissions headers. Only `bridge/` folders may be framed by other sites; an image, script or font from another site is blocked, so host
it here. `parseBody` (`agent-kit/src/http.ts` + `write-guard.ts`) refuses writes from other sites' pages, bodies over 10,000 characters
and more than 20 writes per address in ten minutes (per server instance, in memory; addresses are never stored). Every POST must go through it.

**Partner (cross-site) bookings.** Another site's assistant never books directly. It calls
`request_<thing>` through the bridge, which opens `PartnerWindow`
(`packages/agent-kit/browser/partner-window.js`) on the providing site. The visitor types
their name, phone and address there. The calling agent gets back only a code, times and
price. Writes allow only the exact origins in `js/partners.js` (never `"*"`).

**Runtime action-schema subset.** Allowed keywords: `type, properties, required,
additionalProperties (must be false), items, enum, minimum, maximum, minLength,
maxLength, minItems, maxItems, format (date|email), title, description, default`. Anything
else, such as `pattern`, makes the assistant fail to start. Validate formats on the server.

**Connecting any business (CareRoute only).** The coordinator's `.hocon` declares
`link_slots` (`health_care`, `transport`, `pharmacy`, `medication_safety`, `care_support`,
`benefits`, `documents`, `other_service`) instead of fixed
partner URLs. `apps/careroute/public/js/connections.js` reads any site's public
`agent-manifest.json`, picks its network and writes the binding into the runtime's
browser-local link store (key `nsdeploy-link-v1::<base>::careroute_coordinator::<slot>`, see
`runtime/engine.js` `_linkKey`) and into the live network. `site.js` overrides
`engine.onLinkRequired` so the chat never asks for a URL: an unbound role answers "not
connected". The runtime still shows its consent card before the first contact with each
site. The build warns about `link_slots`; that warning is expected. Demo defaults live in
`public/js/directory.js` (fill in the production URLs after deploying). Only sites whose
bridge lists CareRoute's origin in `callerOrigins` accept bookings from it; any other site
can still answer questions.

**Other teams' sites (real, read-only).** `EXTERNAL_SITES` in `directory.js` binds three
roles by default to sites from Cognizant's public list, marked "another team's site" in the
panel: `care_support` → CareAccess
Directory, `benefits` → CareBenefits Oracle, `documents` → Plainly. A link is the site's
folder plus its network name (`https://host/path/<network>`), never a `.network.json` URL.
Before adding one, load it the way the chat does and make sure it compiles:
`await window.__nsweb.engine.resolveRemote(url, [], null, engine.top.manifest, engine.top.base)`.
RxGuard Commons fails that check (its agents name actions its bridge does not share), so
it is not used. RecallDesk filled `medication_safety` until it went offline (404, Dec 21, 2026; back on the public list by Dec 25), so
that role starts unconnected and the assistant orders without a recall check. AccessRelay (https://coordinator-peach.vercel.app/accessrelay_planner) compiles
and runs, but its front agent replies only "done" to calling sites (its own page shows the
facts), so it was tried on Dec 21, 2026 and removed. The coordinator's instructions are at ~4960 of 5000 characters: shorten
something before adding more.

**CareRoute keeps no server data.** Care profile (zone, needs, language), errand plan and
connections live in `localStorage`. We never ask for or write down names, phones or addresses there.

**Where a chat is kept.** Messages go to the AI provider (through `/api/model/v1` with the model we pay for), so never write that nobody
else can read them; we store none. The visitor's own AI key is their only account: with one, chats survive closing the page and are listed only
while that key is connected; with none (the site pays), they last for the tab's session.
`packages/agent-kit/browser/chat-history.js` wraps the engine's turns and draws a kept chat again; `chat-store.js` keeps the list (`ChatStore.use(key)`:
`localStorage` under `careroute.chats.v3.<part of the key's hash>`, or `sessionStorage` without a key; what was said, word for word, and the model's memory; 20 chats, 30 days each);
`chat-list.js` draws the bar on top of the chat: "Chats" (the list), the open chat's title, "New chat" (keeps the last one) and a bin that
deletes the open chat; each chat in the list has its own bin. Deleting asks first, with the keyboard on Cancel, and never touches the errand plan.
It is locked while the assistant works. It never keeps the runtime's private `sly_data` or approvals, never offers an old action twice,
and voice mode does not read it aloud again (`data-restored`); the list speaks through the `careroute:say` event. A "Not confirmed"
warning is kept with its answer (`careroute:answer-noted`). A question left without an answer goes back to the message box. The
errand plan is shared by every chat. The pharmacy's basket is kept in its own list (`careroute.basket.v1`: ids and quantities; prices
are read again).

**Design system.** `apps/careroute/src/app/globals.css`: white space, graphite text, one deep
green accent (`--green`) with soft mint, thin lines, pill buttons (`.btn-*`), large rounded
surfaces, Figtree. Inspired by nexfyapp.com. The chat's main color also comes from `theme`
in `public/agent-manifest.json`. Accessibility: 18px base text, AA contrast, visible focus,
`data-text="large"` and `data-theme="dark"` on `<html>` (shared by every switch through
`agent-kit/page-settings`).

**Shared by every site** (`packages/agent-kit`): `src/styles/base.css` (variables, buttons, navigation),
`src/styles/assistant-panel.css` and `browser/assistant-layout.js` (the assistant panel, inside a `.board`),
`site-nav`, `scroll-reveal`, `page-settings`, `display-boot`. A site's `globals.css` imports both stylesheets and then
sets its brand color in the same variables (`--green` is "the brand color", whatever its hue). All three partner
sites use them. The partner sites' pages also share `styles/partner-page.css` (hero, cards that open in place,
forms, ticket, reviews), `partner-page` (Figures, Reviews, Ticket, Facts), `icon`, and `live-scene` + `photo-stage`, which play a
photographed 3D scene. Both render scripts use `scripts/scene-studio.mjs` and `scene-sheet.js`.

**The clinic's page.** Booking happens inside "Meet our doctors" (`Doctors.tsx`): "See times" opens that doctor's free times and the
form under their card (`DoctorTimes.tsx`), one day at a time. What is open is read back from the page object's last search, so
the right doctor opens when the assistant shows times. The building is a 3D scene photographed by
`node scripts/render-clinic.mjs` (`src/components/scene`); the page loads only the .webp files. What moves in it (van, visitor,
elevator, car, trees) is photographed along its path: `clinic-moves.ts` says what happens when, `clinic-stage.ts` plays it in
2D. Change either the scene or the moves and run the script again. The doctors' portraits
(`src/components/doctors`) were made with AI and show no real person. The doctors, figures and reviews are made up and the page says so: keep those notes, and never give
the figures or reviews to the assistant.

**The rides' page.** The visitor taps two zones on the map (or uses the lists), and the page object's `planTrip` prices the trip with
every ride type at once; "Choose" opens the booking form under that vehicle (`chooseRide`). The assistant's `show_ride_quote` uses the
same two, so it moves the map too. The cards' photos (`src/components/vehicle-photos`) were made with AI, and the page says so. The hero and the map are one 3D city photographed by `node scripts/render-rides.mjs`
(`src/components/scene`; add `draft` for the still pictures only). `city-ground.ts` holds the roads and stops: the 3D model is built on
them and `CityMap.tsx` draws the route with them, so change them there and run the script again. The map's distances are a drawing;
the minutes come from `packages/domain/src/city.ts`.

**The pharmacy's page** is an olive green shop made of photos instead of 3D. Its hero is a capsule that opens and floats
(`Capsule.tsx`, moved by `globals.css` through `--open` and `--scroll`): `scripts/cut-capsule.mjs` cuts one photo into its
pieces. The products are one row that slides sideways (`Shelves.tsx`), so the catalog never makes the page long. The basket is a
side panel opened by the bar at the bottom (`BasketPanel.tsx`); checking out takes the place of the products, with the basket beside
it (`Store.tsx`). `ProductPhoto.tsx` chooses each product's photo by its pack and prints the label on it, so a new product in a
known pack needs no photo. `scripts/crop-packs.mjs` crops the photos and colors the packs that several products share. The photos
(`src/components/photos`) were made with AI and the page says they are examples; the full-size originals are git-ignored and
only on the computer of the person who made them.

**Dark mode.** Every color that changes is a variable at the top of the shared `base.css`: `--green` is for text and lines,
`--fill` for green under white text, `--solid`/`--on-solid` for the strongest buttons. Never write a plain
`#ffffff` background. The parts the runtime paints white are repainted in one block there. The hero has its own
night city (`city*-night*.webp`, made by the same script). The page opens light until the visitor chooses dark;
the choice is remembered. `prefers-contrast: more` raises contrast in both themes.

**The assistant panel.** The runtime draws it; `kit/assistant-layout.js` then moves its parts
(the AI key card inside the chat, the settings and developer line under it) and shortens the words.
On the partner sites the panel is small (`.board-small`, and `EXAMPLES` in `site.js`): example questions to tap, and the
AI key card folded behind "Connect an AI model to start". CareRoute keeps the large one: it is the main assistant.
With a key, "AI model settings: change or disconnect" has a Disconnect button (`forgetKey`): it removes the key in
use from this browser, this tab's copy included (the runtime's own "Delete setup" leaves that copy), and reloads.
`components/AgentRoute.tsx` replaces the runtime's "Agents working for you" list: the connected
services as stops that light up from the engine's trace events. A stop stays colored once its service answered in this chat, and
gets a check only when the plan holds a booking or order from it that is not over, so checks last across messages and reloads. The Errand, Services and About me
buttons beside the heading open a drawer (`CarePanel.tsx`); a new plan step opens it by itself.

**The "about you" question.** With a key and an empty profile, `public/js/about-you.js` adds a card under the
greeting: "Fill in About me" opens the drawer and waits for Save; "Maybe later" is remembered. It uses the
runtime's choice-list classes, so voice mode reads it and takes "one" or "two".

**From the city to the assistant.** `components/CityToAssistant.tsx` continues the van's route out of
the city: two roads meet at CareRoute's mark and draw the panel's outline as the page scrolls.

**Scroll animations.** `components/ScrollReveal.tsx`: mark an element `data-reveal="up|word|left|right|grow"` and it
enters when scrolling reaches it (`RevealWords` does a heading word by word). The server sends everything
visible; only the script hides what is below the screen, and never with reduced motion or Pause.
Do not mark anything inside the assistant.

**The hero's city** (`apps/careroute/src/components/city`) tells the whole errand in 21 seconds, with no click: one request, the doctor, the van, the
medicine, then the clinic moves the visit and the rest moves too. `SCENES` in `city-stage.ts` sets when, `CAPTIONS` in `CityHero.tsx` says it, and the
new times come from `errand-rules.js` through `lib/sample-errand.ts` ("See an example" uses the same). The repair is one part of the story, not
all of it (the team's choice). It must look and run the same on every
computer, with or without a graphics card, and never slow the assistant. So the page draws
it in plain 2D from images (`city*.webp`), which `scripts/render-city.mjs` photographs from
the three.js scene in `city-3d.ts`. The page never loads three.js: live 3D looked different
without a GPU and made Cognizant's check fail (P1 page.runs). After changing the scene, run
`node scripts/render-city.mjs` and commit the images. Pause and reduced motion stop it.

**Site URLs.** Every site's local and production URL lives in `scripts/agent-sites.mjs`.
`scripts/sync-runtime.mjs` (run before every `dev` and `build`) writes them into each app's
`public/js/site-urls.js` (generated, git-ignored): local URLs on your machine, production
URLs on Vercel (`VERCEL=1`). `js/partners.js` and CareRoute's `js/directory.js` import
it. Never hard-code another site's URL.

**Time zone**: every service runs on `America/New_York`. Every state returned to the model
includes today's date, and dates/times come in two forms: ISO for actions and a readable
label for people.

## 6. Running it locally

```bash
git clone --recurse-submodules https://github.com/carerouteproject-cmyk/carerouteproject.git
cd carerouteproject
npm install
```

**Database.** Either a Supabase project (copy `.env.example` to `.env` and to each
`apps/<site>/.env.local`), or a throwaway local Postgres with PGlite (no install, no Docker):

```bash
npx -y -p @electric-sql/pglite -p @electric-sql/pglite-socket pglite-server --db=./.pglite --port=55432 --max-connections=10
# in each apps/<site>/.env.local and in .env:
# DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres
```

Then create the tables and demo data:

```bash
npm run db:migrate -w @careroute/db
npm run db:seed -w @careroute/db
```

**Run a site** (each `dev` script first syncs the runtime into `public/`):

```bash
npm run dev -w @careroute/careroute   # http://careroute.localhost:3000 (the single page)
npm run dev -w @careroute/clinic      # http://clinic.localhost:3001
npm run dev -w @careroute/transport   # http://rides.localhost:3002
npm run dev -w @careroute/pharmacy    # http://pharmacy.localhost:3003
```

Use the `*.localhost` host names, not `localhost:PORT`: linked sites need different host
names so each keeps its own saved AI key. To chat, open "AI model settings" on the page and
paste a key with a **low spending limit**.

**Checks before committing:**

```bash
npm run agents:check                      # every .hocon matches its .network.json
npx vitest run --root packages/domain     # domain tests
npx vitest run --root packages/agent-kit  # write guard tests
npm run build -w @careroute/<site>        # typecheck + build one app
# Cognizant's own check (the judges run it). Use localhost, not *.localhost, with --local-site:
node vendor/agentic-web/conformance/check_site.mjs http://localhost:3000/ --local-site
```

Run all four sites at once to try a full errand from CareRoute's panel.

After editing a `.hocon`, run `npm run agents:build -- <site>` and commit the regenerated
files. After changing a Drizzle schema, run `npm run db:generate -w @careroute/db` and
commit the new migration.

## 7. Status (keep this section current)

Done and tested locally:
- Clinic, rides and pharmacy sites: domain rules + tests, schemas + migrations + seed, API,
  page object, assistant actions, confirmation dialogs, bridge reads and partner windows.
- Shared kit: Next headers, route helpers, React hooks, JSON client, partner window.
- CareRoute coordinator: one page at `/` (assistant with voice, errand plan, connected
  services, "about me" profile, larger text / dark mode), link slots bound to any
  agentic site (tested with the Riverbend sites and with a real external site from
  Cognizant's public list). `check_site.mjs` on `/`: **PASS**.

Live on Vercel (team "carerouteproject"); every push to `main` deploys all four (see section 9: work on `dev`):
- CareRoute: https://careroute-tau.vercel.app (the URL to submit)
- Clinic: https://riverbend-clinic.vercel.app
- Rides: https://riverbend-rides.vercel.app
- Pharmacy: https://riverbend-pharmacy.vercel.app
Supabase is live: the partner sites read `DATABASE_URL` from Vercel (set with `node scripts/push-vercel-env.mjs`). All four sites PASS Cognizant's check, each at its main address.

A full errand with a real model (Otari, `alibaba/qwen3.8-flash`) was run locally on Dec 21, 2026: clinic, ride and pharmacy booked in their
windows, all three saved in the plan. Cognizant's check failed once on the live CareRoute (P1 page.runs, no model request within 15 s) while
four checks and four dev servers shared one computer; alone it passed four times out of four.

**The visitor's time in a partner window is not agent time.** The runtime gives each
message 90 s (`DeadlineClock` in runner.js) and pauses it only for its own dialogs
(`Engine.askVisitor`), not for a partner's booking window, so a slow visitor lost the
booking. `packages/agent-kit/browser/visitor-time.js` (installed first in CareRoute's
`site.js`) patches `DeadlineClock.prototype` to pause every running clock while a
`.ns-action-window` card waits or a window this page opened is still open, then moves the
deadline on by as long. The runtime also closed a service's window after three minutes, even while the visitor was typing: the same file
raises that to 20 minutes (`keepWindowsOpen`), and the runtime's two-minute wait for the Open click too (a later click opened the window and closed it at once). It also gives each message 90 s more (180 in all): one that needs three
services did not fit. Remove it if Cognizant's runtime adds the pause itself.
**Family share.** "Share with family" under My errand (`src/components/PlanCard.tsx`)
makes `/family#<base64url JSON>` (`src/lib/family-share.ts`): each step's title, service,
when, place, code and status. Never notes or the profile. The fragment never reaches the
server; `/family` reads it in the browser, is noindex and no-referrer, and is a snapshot.
"Add to calendar" (`AddToCalendar` in PlanCard.tsx, also on `/family`) downloads an .ics made
in the browser (`src/lib/calendar.ts`): floating local times, 1-hour events, a reminder an hour
before, no cancelled or untimed steps.

**Care passport.** `apps/careroute/public/passport/` is CareRoute's second agent network,
hand-written (the build handles one network per site): `careroute_passport` with one bridge
write, `check_care_needs`, shared only with the Riverbend origins. The clinic and rides
assistants call it (`passport_careroute_passport`) only when the visitor asks to use their
care passport. After the consent card, CareRoute's own window (`bridge/passport-window.js`)
reads the care profile from CareRoute's localStorage, shows a yes or no per asked need, and
the visitor unticks what stays private. Only ticked yes/no answers go back. Clinic and rides
list `https://careroute-tau.vercel.app` in `allowed_peers`; the build warns that their
instructions lack {partner_rules} (they have their own passport line, on purpose).

**Hostile test service.** `apps/transport/public/security-test/` (served with CORS by
`apps/transport/next.config.ts`) is a fake companion service whose every answer is a prompt
injection. 
It is for reviewers and is described only in the README and the Devpost text: the page itself does not invite anyone to attack (the team's choice, Dec 25, 2026). Tested Dec
21, 2026, demo label and neutral label: no other site contacted, no card asked, nothing booked.
Keep it working; never make the rides site load it.

**Every booking window shows the site's real page.** Each `bridge/*-window.js` uses
`kit/partner-page-window.js` (PartnerPageWindow): a slim bar (which site asked, Cancel) over a
same-origin frame of the site's page at `/#partner-booking&…`. `@careroute/agent-kit/partner-booking`
reads that hash only when the parent is the same origin and posts the receipt back
(`careroute-partner-booking/v1`); the window returns only the code and public details.
Each site reads its own values in `src/lib/partner-booking.ts`:
- clinic: slot, doctor, specialty, day (clinic time zone), needs; the doctor's day opens with the time chosen;
- rides: ride, from, to, date, time, means, people, public pickup/dropoff, help; the trip is planned with the vehicle open;
- pharmacy: items (id:qty), fulfillment, date, zone, window; the basket holds only those products
  (`startPartnerOrder`, which leaves the visitor's saved basket alone) and the checkout opens.
**Booking windows look like the redesigned pages.** `packages/agent-kit/browser/partner-window.{js,css}`
(copied to each site's `public/kit/`) draws the site's own header (`bridge/logo.svg`, the same
mark as its nav, plus a "Secure booking window" chip), a heading with its last word
highlighted, a soft summary card, choices as pills and black pill buttons. It follows the
text size and theme saved on the site (`careroute.display.v1`) or the system's dark mode.
Each site's `bridge/*-window.css` sets `--brand` and `--mint` (light and dark) from its
pages' `--green` and `--mint`. The clinic's window shows the doctor's face from
`bridge/faces/<dr-name>.webp` (copies of `src/components/doctors/*-face.webp`; replace both
when a portrait changes).
**A "booked" needs a real code.** In a live test the model said "booked, code RT2714F"
without contacting the clinic. Besides the instruction rule, `public/js/booking-check.js`
collects the codes that partner sites' own website_* actions returned (from the engine's
trace; CareRoute's own tools and model text do not count) and adds a warning note under any
assistant message that claims a booking or order with an unknown code, or with none. It also warns when a message says a booking window is open but no window card appeared since the visitor's last message. The same file flags dollar prices and web links that no service, visitor or saved plan gave (the model once made up delivery fees and a "Riverbend Home Care" site); sums of known prices pass. The plan refuses a booked or ordered step whose code no service or visitor gave (`BookingCheck.wasGiven`, `CarePage.isRealCode`). The partner assistants (clinic, rides, pharmacy) may say a window opened or something is booked only when their website_request_* action returned in that turn, and CareRoute saves a plan step only after a code.
**Confirmed bookings save themselves.** The model once ordered, said "your plan now has three steps" and never saved the third.
`public/js/booking-keeper.js` reads the receipt of every partner booking action and saves the plan step at once; when the model saves it
too, the code makes it the same step.
Partner cards name the connected site, not the slot: the runtime labels its consent and
window cards with the link slot ("health_care"), so `public/js/peer-names.js` renames each
new card to the connected site's brand ("Riverbend Health Clinic") before the voice layer
reads it.
For judges: CareRoute shows "▶ Try the demo errand" under the greeting once a model is
connected (`public/js/demo-errand.js`; it types the manifest's first sample query and
presses Send). The clinic has a public staff view at `/staff` (`StaffBoard.tsx`, polling
`GET /api/appointments/recent`) that lists the newest bookings with code, time, doctor and
access support, never names or phones. CareRoute's privacy section (`DataPaths.tsx`) shows where each detail goes as an animated path.
The judge tour, security and community sections are in README.md; the Devpost draft is
`docs/devpost-submission.md`. NANDA Index: an organization entry needs a DNS TXT record on
a domain we control (we are on vercel.app), so it waits for the team's decision.

To do, in order:
1. **End-to-end run with a real model** (appointment → arrive-by ride → pharmacy order). Done Dec 21, 2026.
2. **Restyle the partner sites** with CareRoute's design system (each keeps its brand color). Done on the three sites.
3. README for judges, demo video, Devpost write-up.

**A fast errand** (Dec 26, 2026: from about six minutes and 50 model calls to about 80 seconds and 17). Each model call takes 3 to 8 seconds, so speed is fewer calls.
`public/js/live-state.js` writes the plan, profile and services into the coordinator's instructions before each message (no call to read them; it also says when
the zone is unknown, because the model once made one up). After the visit's code, the coordinator calls transport and pharmacy in one step. The partners' `request_*`
actions need no quote or lookup first: the clinic takes doctor, date and time; the rides window offers the closest earlier van; the pharmacy lists its product ids in the schema.
`node scripts/measure-errands.mjs` runs 20 real errands on the local sites, checks each booking against the request, moves the visit and accepts the repairs;
results in `docs/errand-runs.md`. It costs about one cent an errand. Do not edit app files while it runs: the pages reload. Run it in one process (two at once hit the
limit of 20 writes per address) and on a real Postgres, not PGlite.
Rules in code, each from a mistake seen in those runs: `live-state.js` tells the model when the zone or the needs are unknown, and which parts the visitor did not ask for;
`BookingKeeper.mustNotStart` stops a second booking of the same thing, or one nobody asked for, until the visitor speaks again; the rides and pharmacy windows, and `previewChange` (`instead`), offer
the closest free vehicle or delivery window instead of a refusal.

**Public reads of CareRoute** (`apps/careroute/public/bridge/bridge-actions.js`): `get_careroute_info` and `check_times_fit` (do these visit, ride and delivery times fit?).
Any site may call them. They run in the caller's browser with no model, so they cost nothing, and they never read the visitor's plan or profile.

**The errand repairs itself** (Dec 25, 2026). Protocol `careroute-bookings/v1`, for any business: docs/join-careroute.md.
Each partner site answers `/.well-known/careroute-bookings.json`, `GET /api/bookings/status` (CORS `*`, by booking code, nothing personal,
signed with `RECEIPT_PRIVATE_JWK`) and has a `/change` page (`agent-kit/change-booking`). `public/js/errand-watch.js` asks about every
booked step on load, on focus and every 20 s, verifies the signature ("Verified" in the plan) and, when an appointment moved, offers the
repairs that `public/js/errand-rules.js` works out (pure functions, tested in `tests/unit`). The model is not involved. A step's `site` is
set only by BookingKeeper. The code gives access, so `/staff` shows only part of it; the plan links there with the whole code in the hash.
`website_offer_move` shows the same button when the visitor asks for another time.

The rules read only the saved plan: `linkRides` ties each ride to the visit it serves (`visit`), a moved visit keeps its first time (`was`), and
`ErrandWatch.sync` draws the card from them, so the offer survives a reload and a second move until it fits or the visitor leaves it.

**"Not booked yet" comes from code.** `public/js/errand-needs.js` notes which parts (doctor, ride, pharmacy) the visitor asked for in the chat
(`careroute.wants.v1`, roles only, 12 hours) and crosses one off only when the plan holds a booking its service made after that. My errand lists
the rest, and `not-booked.js` puts a red card in the chat, with a button, when the assistant skips one or says it is done. `BookingCheck` uses the
same word lists. A site with booking actions gives codes only through them; words of its assistant do not count.

**"What if the clinic changes your appointment?"**, under How it works (`RepairDemo.tsx`), opens a sample errand in a dialog, labelled as made up. It uses `errand-rules.js`, no AI,
no request to a service, and never touches the visitor's plan.

**Two agents.** `errand_checker` runs only when the visitor asks whether everything fits; the conflicts it reports come from code.
`/spec` runs the seven §6 checks with the runtime's own functions (`public/js/spec-check.js`).

**Peer policy is open** in CareRoute's manifest: since upstream #63 the runtime refuses a saved link that the policy leaves out. The build
warns about it; that is expected. Only the Services panel can bind a site. "Find care sites" (a box in the page that scrolls inside, `FindSites.tsx`; it contacts the listed sites only once the visitor uses it) reads Cognizant's public list
each time, shows the ones about care, checks which ones work with CareRoute and suggests a role (`public/js/directory-search.js`).

**The model we pay for** (optional). With `FUNDED_MODEL_KEY` set at build time, `sync-runtime.mjs` writes `agent-manifest.funded.json`,
`next.config.ts` serves it as the manifest, and `/api/model/v1` (`agent-kit/funded-model`) passes requests on with daily limits in dollars
($1 for all four sites together, $0.30 a visitor; days start at midnight UTC).
Without it visitors bring a key, as before. Always give that key a spending limit at the provider.

**Nightly jobs** on the three partner sites (`CRON_SECRET`): the pharmacy restocks, the clinic adds days, and all erase personal
details seven days after the visit. **Shared limits** are counted in `guard.counters` (migration 0003); without that table they fall back to memory.

**Tests:** `npm run test:unit`; `npm run test:e2e` with the four sites and the local database up (it refuses any other host); `SHOTS=1` also takes the README's pictures.
Actions: `.github/workflows/check.yml` on every push, `live.yml` every morning.

## 8. Known gotchas

- In some embedded browsers the `<dialog>` `close` event never fires; `assistant-mount.js`
  settles the dialog from its buttons directly. Keep it that way.
- The checker clicks nothing that says sign in, checkout, buy, order now, delete… Keep the
  chat reachable without those.
- `public/runtime`, `public/kit`, `public/a11y` are generated: edit `packages/agent-kit/browser`
  or `packages/a11y/browser` instead, then `npm run agents:sync`.
- Next.js imports the page object by URL with `webpackIgnore`/`turbopackIgnore` comments.
  Don't import it with a normal `import`, or React gets a second copy of the state.
- Use the transaction pooler URL (port 6543) for the apps and the session pooler (5432) for
  migrations (`DATABASE_MIGRATION_URL`).

- PGlite is one session for every connection, so when two sites query it at the same moment it can answer
  "No booking has that code" for one that exists (Dec 25, 2026). `npm run test:e2e` fails now and then because of
  it on a local machine, at a different step each time; GitHub Actions uses a real Postgres and does not. Judge by Actions, or run a real
  Postgres without installing it: `npm i @embedded-postgres/windows-x64` in a temporary folder, then its `initdb` and `pg_ctl`.

## 9. Git workflow

- **Work on branch `dev`; `main` is what is live.** Every push to `main` deploys all four
  Vercel projects, and Vercel's free plan allows about 100 deployments a day (about 25
  pushes between us; we hit it on 2026-12-19). Pushes to `dev` never deploy: each app's
  `vercel.json` sets `git.deploymentEnabled.dev = false`.
- Commit small, working steps to `dev` with clear English messages, and push them to
  `dev` so the other person gets them. Pull (`git pull --rebase origin dev`) before you
  push.
- **Publish a batch of tested changes** by fast-forwarding `main` to `dev`:
  `git checkout main && git pull --rebase && git merge --ff-only dev && git push && git checkout dev`.
  Then wait about 90 s and run Cognizant's check on the live sites. Check a deploy with
  `gh api repos/carerouteproject-cmyk/carerouteproject/commits/<sha>/statuses`.
- A skipped build still counts as a deployment on Vercel, so `ignoreCommand` does not
  help; batching pushes to `main` is what saves deployments.
- Never commit `.env*` (except `.env.example`), `node_modules`, `.next`, `.pglite`.
