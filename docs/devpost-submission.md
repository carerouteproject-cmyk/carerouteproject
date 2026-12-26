# Devpost submission (draft)

Copy each part into the Devpost form. Judges read this first, then watch the video, then
try the site, and they can search entries by keyword, so the key terms are kept in.

**Submission URL:** https://careroute-tau.vercel.app/

## Tagline

One assistant, many websites, any ability: a voice-first agent that books a care errand across
independent websites, and keeps it together when one of them changes.

## Inspiration

About 3.6 million people in the U.S. go without medical care in a year because of
transportation, and they are more often older and poorer (Wallace et al., 2005,
https://doi.org/10.3141/1924-10). The websites do not help: 95.9% of the million most
visited home pages have accessibility errors a machine can find (WebAIM Million, 2026).

"See a heart doctor" is really three websites: a clinic, an accessible ride and a pharmacy. For
someone who sees little, or cannot use a mouse, that is three forms to fight, and three times that
have to fit. The open agentic web lets each business keep its own site and rules while one
assistant coordinates them. No single company has to own the clinic, the van and the pharmacy.

## What it does

You ask once, by voice or in writing: "a cardiology appointment next week, a wheelchair van to get
there, and my blood pressure monitor delivered."

- **It asks each business's own agent**, after you allow the contact: a free time with a step-free
  room, a van that arrives 15 minutes early, a delivery after the visit.
- **It books in each business's own window.** You type your name there. CareRoute and the AI only
  get the code.
- **It works without looking and without a mouse.** Voice mode is the first Tab stop. Everything is
  read aloud, you choose by voice and confirm with Enter.
- **It is honest about what is booked.** Code, not the model, decides. A part with no code from its
  service shows "Not booked yet", with a button to book it.
- **It connects to any business.** Each role can be filled by any Open Agentic Web site; "Find care
  sites" reads the public list and connects the ones that work now.
- **It includes the family**, with a read-only link and a calendar file.

**And when one booking moves, the rest follows.** Booking is the easy part. If the clinic
moves the appointment, the van and the delivery are now wrong. CareRoute notices, says so aloud and
offers the moves that make the errand fit again, each confirmed on that service's page.

## Does it work? Twenty real errands

We sent twenty differently worded requests to the real assistant with a real model, on December 26,
2026, and checked every booking against what was asked.

- **19 of 20** errands were booked right, start to finish.
- **18 of 18** times the clinic then moved the visit, the ride and the delivery were moved to fit.
- **83 seconds** is the median time, with about one cent of AI for each errand. A script did the clicking,
  so a person takes longer.

The one mistake is already fixed. The visitor said "my daughter drives me", and it booked a van anyway.
Code now stops any booking nobody asked for, and the same errand was right when we ran it again.

Every request, time and mistake: docs/errand-runs.md in the repository.

## Against the four criteria

- **Technological implementation.** Four independent sites, each with its own agents, passing
  Cognizant's check; the seven §6 interoperability checks run live at /spec; signed bookings,
  transactions with locks, a browser test of the whole errand on every push.
- **Design.** Four finished sites with one design system: dark mode, large text, phone layouts, and a
  voice made to be used without looking.
- **Potential impact.** Older people and people with low vision or reduced mobility, on an errand
  where missing one part loses the rest. (Add here what the people who tried it said, only if they did.)
- **Quality of the idea.** One errand across businesses that do not know each other, kept whole after
  the booking, when real life moves one part of it.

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
- When CareRoute books, names, phones and addresses are typed only in the business's own
  window and never reach a model. Agents plan with zones, ids, dates and times.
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
- No sign-in and no account: judges can use it with no AI key. CareRoute stores no chat; without a
  key it lasts for the tab's session, and with one it stays in the browser under that key.

## Built for the community

- careroute-bookings/v1: two public addresses that let any site's bookings be verified and
  moved by any assistant, with code to copy (docs/join-careroute.md). Everything is Apache-2.0.
- A voice and keyboard accessibility layer any site on the runtime can add with one script.
- An accessible partner booking window that keeps personal details on the providing site
  and is read aloud through the page that opened it.

## Challenges we ran into

- **A model that says "booked" when nothing is.** We stopped trying to prompt it away. Code reads the
  receipts each service returns, and the page shows only those.
- **Six minutes for one errand.** Each model call takes a few seconds, and an errand took about 50. The
  plan now goes into the instructions instead of a call, partners accept a booking without a quote
  first, and the ride and the pharmacy are asked at the same time.
- **A voice before the first click.** Browsers forbid speech until a key is pressed, so voice mode is the
  first Tab stop, and booking windows speak through the page that opened them.
- **Numbers lost in dictation.** Speech recognition dropped "10 AM" in its final pass; we keep the live
  words.

## Accomplishments we are proud of

- The repair works with no AI at all: the rules are plain functions with tests, so a wrong answer from
  the model cannot break it.
- The voice layer, the booking window and the booking protocol work on any site on the runtime, not
  only ours.

## What we learned

- Let the model talk and let code decide. Each time we moved a decision from the prompt to code, the
  errand got faster and more reliable.
- An assistant's job does not end at the booking.

## What's next

Spanish and other languages in voice mode, more businesses answering `careroute-bookings/v1`, and the
voice layer as a package.

## Otari

- Otari account email: **(fill in)**
- A problem we faced with Otari and how it could improve **(check that it matches your own
  experience, and put it in your own words)**: on December 20, 2026 sign-in moved from otari.ai to
  api.otari.ai with no redirect, so "Connect with Otari" answered 404 on every site running the
  runtime from before that day, ours included. A redirect for a few weeks, or a notice to
  registered sites, would have avoided it.

## Video (under 2 minutes, your own voice)

1. 0:00 The figure and the problem in one sentence.
2. 0:10 Voice mode with Tab. Ask for the errand by voice.
3. 0:30 Consent card, the clinic's times read aloud, pick one by voice, confirm with Enter.
4. 0:50 Ride and pharmacy (sped up, say so). The plan, with its Verified marks.
5. 1:05 The clinic's front desk moves the appointment. CareRoute speaks: the van would be early.
   One key moves the van, one moves the delivery.
6. 1:30 The hostile service tries to make it order and ask for a card. Nothing happens.
7. 1:42 /spec: seven of seven. "Any business can join." The closing line.

The runtime's screens must be a real run. Do not film the scripted browser test as if a model answered.
