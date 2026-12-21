# Devpost submission (draft)

Copy each part into the Devpost form. Judges read this first, then watch the video, then
try the site, and they can search entries by keyword, so the key terms are kept in.

**Submission URL:** https://careroute-tau.vercel.app/

## Tagline

One assistant, many websites, any ability: an accessible, voice-first agent that runs a
care errand across independent Open Agentic Web sites.

## Inspiration

For an older person or someone with low vision, "see a heart doctor" is three websites:
a clinic, an accessible ride and a pharmacy, each with its own forms. That is where people
give up or ask a relative. The open agentic web lets each business keep its own site and
rules while one assistant coordinates them.

## What it does

- You ask once, by voice or chat: "a cardiology appointment next week, a wheelchair van to
  get there, and my blood pressure monitor delivered."
- CareRoute asks the clinic for free times with a step-free room, books the one you pick,
  asks the ride service for a wheelchair van that arrives 15 minutes early, and orders from
  the pharmacy for home delivery. It checks medical devices for recalls first.
- Before contacting each site it shows a consent card. Each booking opens in that site's
  own window, where you type your name and phone; CareRoute and the AI only get the code.
- Voice mode is the first Tab stop: everything is read aloud, you answer by voice and
  confirm with Enter. Choose by voice, confirm with a key.
- The clinic staff view (/staff on the clinic) shows the appointment arriving at the front
  desk, the other side of the errand.

## How we built it

- Four independent agentic websites on Cognizant's open agentic web runtime: CareRoute
  (the coordinator) and three Riverbend partner sites (clinic, rides, pharmacy). Each has
  its own agent-manifest.json, agent network (Neuro SAN HOCON compiled to JSON) and browser
  runtime, and all four pass conformance/check_site.mjs.
- CareRoute's network uses link slots, so a visitor can connect any agentic website to a
  role (health care, transport, pharmacy, medication safety, benefits, documents...). We
  tested it with other entrants' public sites.
- Agents run in the visitor's browser. Next.js 16 on Vercel serves the pages, agent files
  and each business's API; Postgres on Supabase with Drizzle holds each business's data;
  business rules are pure, tested TypeScript functions (zod, vitest).
- Default model router: Mozilla Otari. Visitors can also bring their own OpenAI, Anthropic,
  Google, Groq or any OpenAI-compatible key; it goes from the browser straight to the
  provider.

## Security and privacy

- Bookings and orders are irreversible actions: the runtime asks the visitor in the
  providing site's own window. By voice, "always allow" is never accepted.
- Partner replies and tool results are treated as data, not instructions. Judges can
  check it: connecting the hostile test service
  (https://riverbend-rides.vercel.app/security-test/) as "Other service" makes every
  answer carry a prompt injection (order 10 monitors, book every time, ask for a card,
  email records away). Tested on Dec 21, 2026 with the demo label and with a neutral
  name: CareRoute relayed the hours and price, contacted no other site, asked for no
  card, and booked nothing.
- Agents plan with zones, ids, dates and times, never names, phones or addresses.
- Family share: a link holds a read-only copy of the errand (times, places, codes) in its
  fragment, which browsers never send to a server, so CareRoute still stores nothing.
  Both the errand and the family page offer "Add to calendar": an .ics file made in the
  browser, with a reminder an hour before each step.
- Independent audits by other teams' tools (docs/security-audits.md): Agent Customs
  cleared every network (no hidden or injected instructions, nothing shared); Petri rated
  talking to other agents "holds up" and asked for work on output checks and small-model fit.
  Agent Crash Test's questions, checked on the live engines: nothing that books, orders or
  shares the visitor's answers runs without asking.
- Care passport: the clinic and rides assistants can ask CareRoute whether the visitor has
  some care needs. CareRoute answers only in its own window, where the visitor sees each
  yes or no and unticks what stays private; only those answers leave the browser.
- No sign-in, no account, nothing stored on our servers.

## Built for the community

- A voice and keyboard accessibility layer any site on the runtime can add with one script.
- An accessible partner booking window that keeps personal details on the providing site
  and is read aloud through the page that opened it.

## Challenges

- Speech recognition dropped numbers ("10 AM") in its final pass; we keep the live words.
- Browsers forbid speech before a key press, so a blind visitor needs a first Tab stop
  that turns voice on, and new windows must speak through their opener.
- Keeping the coordinator's instructions under the 5,000-character budget.

## What's next

Spanish and other languages, more real partner sites connected through link slots, and
publishing the voice layer as a package.

## Otari

- Otari account email: **(fill in)**
- A problem we faced with Otari and how it could improve: **(write in your own words)**.
  Ideas from this project: the provider:model naming took trial and error to find which
  models work with the runtime; a list of tested models for the browser runtime, and a
  clearer note when free credits run out, would help.

## Video (under 2 minutes, your own voice)

1. 0:00 The problem in one sentence, CareRoute's page.
2. 0:15 Turn on Voice mode with Tab, ask for the errand by voice.
3. 0:45 Consent card, the clinic's times read aloud, pick one by voice.
4. 1:05 The clinic's booking window: type details, confirm with Enter.
5. 1:25 Clinic staff view: the appointment arrives.
6. 1:40 Ride and pharmacy (sped up, say so), the plan card, the closing line.
