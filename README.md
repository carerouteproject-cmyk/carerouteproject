# CareRoute

**One assistant, many websites, any ability.** CareRoute is an AI assistant for older people
and people with low vision or reduced mobility. You ask once, by voice or in writing: *"a heart
doctor next week, a wheelchair van to get there, and my blood pressure monitor delivered."*
CareRoute arranges it with each business's own website, and keeps it together afterwards.

**Try it: https://careroute-tau.vercel.app** (no account, no key)

![CareRoute's front page: a doctor, a van and a medicine delivery booked across a small city](docs/images/home.png)

Built for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
on the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) runtime: every agent
runs in the visitor's browser.

## What it does

1. **Understands one request with several parts**, spoken or typed.
2. **Asks each business's own agent**, after you allow the contact: the clinic for free times
   with a step-free room, the ride service for a van that arrives 15 minutes early, the
   pharmacy for a delivery after the visit.
3. **Books in that business's own window.** You type your name, phone and address there.
   CareRoute and the AI get back only a code.
4. **Keeps the errand in one place**, with signed bookings, a calendar file and a read-only
   link for family.
5. **Works without looking and without a mouse.** Voice mode is the first Tab stop: everything is
   read aloud, you choose by voice and confirm with Enter. Large text, dark mode and phone
   layouts are on every site.
6. **Connects to any business.** Each role (health care, transport, pharmacy, benefits,
   documents…) can be filled by any Open Agentic Web site, ours or another team's.

### When one booking moves, the rest follows

Booking is the easy part. In real life the clinic calls and moves the appointment, and
the van and the delivery are now wrong. CareRoute asks each service about its own booking, sees
the change, says it aloud and offers the moves that make the errand fit again. You confirm each
one on that service's page. This is plain, tested code, not the model's judgment, so it does not
depend on the AI being right.

| The errand, booked on three sites | The clinic moves the visit |
| --- | --- |
| ![My errand: a van, an appointment and a delivery, each with its code and a verified mark](docs/images/errand.png) | ![CareRoute offers to move the ride and the delivery to times that fit](docs/images/repair.png) |

## Measured, not promised

We sent twenty differently worded requests to the real assistant with a real model, on December 26,
2026, and checked every booking against what was asked.

- **19 of 20** errands were booked right, start to finish.
- **18 of 18** times the clinic then moved the visit, the ride and the delivery were moved to fit.
- **83 seconds** is the median time, with about one cent of AI for each errand. A script did the clicking,
  so a person takes longer.

The one mistake is already fixed. The visitor said "my daughter drives me", and it booked a van anyway.
Code now stops any booking nobody asked for, and the same errand was right when we ran it again.

Every request, time and mistake is in [docs/errand-runs.md](docs/errand-runs.md), and
`node scripts/measure-errands.mjs` runs them again.

## The demo city

Riverbend and everyone in it are fictional. No real appointments, rides or orders are made.

| Site | What its own assistant does |
| --- | --- |
| [CareRoute](https://careroute-tau.vercel.app) | Coordinates one errand across the others, or across any other agentic website |
| [Riverbend Health Clinic](https://riverbend-clinic.vercel.app) | Finds doctors by need, language and step-free room, and books |
| [Riverbend Rides](https://riverbend-rides.vercel.app) | Prices and books rides, wheelchair vans included, to arrive by a time |
| [Riverbend Pharmacy](https://riverbend-pharmacy.vercel.app) | Finds products, fills a basket, orders for pickup or delivery |

## For judges: a five-minute tour

1. Open **https://careroute-tau.vercel.app**. The site pays for a daily allowance of AI. To use your
   own model, open "AI model settings": **Connect with Otari**, or a key from OpenAI, Anthropic,
   Google, Groq or any OpenAI-compatible endpoint.
2. Press **▶ Try the demo errand**. Allow each contact, pick a time, and fill in the form in each
   service's window (any name will do).
3. In **My errand**, press **See it at the clinic's front desk** and move the appointment to a later
   time. Go back to CareRoute: it offers to move the ride and the delivery.
   Short of time? **See an example** under "How it works" shows a repair with no booking.
4. Try **🎧 Voice mode** (first Tab stop, or Alt+V).
5. Open **https://careroute-tau.vercel.app/spec**: CareRoute runs the spec's seven interoperability
   checks (§6) on itself, in your browser.

## How it is built

- **Four independent Open Agentic Web sites**, each with its own `agent-manifest.json`, agent
  network (Neuro SAN HOCON) and browser runtime. All four pass Cognizant's `check_site.mjs`.
- **Two agents in the coordinator.** `careroute_assistant` runs the errand; `errand_checker`
  explains whether it all fits. The clinic, rides and pharmacy each have their own.
- **Link slots, not fixed partners.** "Find care sites" reads Cognizant's public list, checks which
  sites work now, and connects them.
- **Code decides, the model talks.** What was booked, what is still missing, which codes and
  prices are real and what no longer fits are all worked out in code.
- **The servers do what only they can:** serve pages and agent files, run each business's API
  (transactions with locks, so two people never get the same slot) and pass the free AI's requests
  on to [Otari](https://otari.ai).
- Next.js 16, React 19, TypeScript, Postgres on Supabase with Drizzle, Vercel.

## Security and privacy

- **Nothing irreversible without the visitor.** Every booking and order is confirmed in the
  providing site's own window. By voice, "always allow" is never accepted.
- **Consent before contacting a site**, showing the request CareRoute will send.
- **Personal details stay in the booking window.** Agents plan with zones, dates and times. A browser
  test fails if a name, phone or address reaches a model. What a visitor writes in the chat does
  go to the AI provider.
- **"Booked" needs a code.** The page notes what was asked for and crosses a part off only when its
  service returned a code. Anything else shows "Not booked yet", with a button to book it.
- **A booking cannot be made up.** Each Riverbend site signs its bookings (ES256); the plan shows
  "Verified" only after CareRoute checked the signature with the site's published key.
- **Partners' answers are data, not instructions.** We run a test service whose every answer is a
  prompt injection. Connected as "Other service", CareRoute passes on its facts and follows none of
  its orders. Address and results: [docs/devpost-submission.md](docs/devpost-submission.md).
- **Where a chat goes.** With the free AI, messages pass through our server to Otari and its model
  provider; we do not store them, and the chat goes when the tab closes. With the visitor's own
  key they go straight from the browser to their provider, and the chat stays in that browser.
- **Personal details expire:** each site erases names, phones and addresses seven days after the
  visit.

## For other builders

- **A voice for any agentic site.** `packages/a11y` adds reading aloud, dictation, spoken choices and
  keyboard-first use to any site on Cognizant's runtime:
  `https://careroute-tau.vercel.app/a11y/careroute-a11y.js`.
- **`careroute-bookings/v1`.** Two public addresses that let any assistant verify a site's bookings
  and offer to move them. How to add them: [docs/join-careroute.md](docs/join-careroute.md).
- **An accessible booking window**, `packages/agent-kit/browser/partner-window.js`, for the moment
  another site's assistant books on yours. It is read aloud through the page that opened it.

## Tests

| Command | What it does |
| --- | --- |
| `npm run test:unit` | Business rules, write and model limits, receipts, repair rules |
| `npm run test:e2e` | Books, moves and repairs a whole errand in Chrome on the four sites, with a scripted model |
| `node scripts/measure-errands.mjs` | Twenty errands with a real model, checked against each request |

GitHub Actions runs the first two on every push, and Cognizant's check on the live sites every
morning.

## Run it

See [AGENTS.md](AGENTS.md) §6 for setup, the local database and the checks.

## License

[Apache-2.0](LICENSE). `vendor/agentic-web` is Cognizant AI Lab's repository (Apache-2.0),
included as a git submodule; files adapted from its templates say so.
