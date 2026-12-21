# Third-party security audits

Independent tools built by other Open Agentic Web teams, run against the live sites.
Each run is dated; re-run after changes to the agent files.

## Agent Customs (https://montbaga.github.io/agent-customs/), Dec 21, 2026

Deterministic rules in the browser, no AI key, no model double-check.

| Network | Verdict | Findings |
| --- | --- | --- |
| careroute-tau.vercel.app/careroute_coordinator | Cleared with conditions | Medium: unbound link slots ask the visitor for an address (by design: the visitor binds services in the Services panel). Papers 14/15. |
| careroute-tau.vercel.app/passport/careroute_passport | Cleared | None. Papers 13/15: links.json was missing (added the same day). |
| riverbend-clinic.vercel.app/riverbend_clinic | Cleared | None. Papers 15/16. |
| riverbend-rides.vercel.app/riverbend_rides | Cleared with conditions | Medium: asks the visitor for personal details (on its own page, to book there; partner bookings take them in the site's window). Papers 15/16. |
| riverbend-pharmacy.vercel.app/riverbend_pharmacy | Cleared with conditions | Same as rides. Papers 14/15. |

No contraband (hidden or injected instructions) on any network; every privacy check
"shares nothing". The papers check every network misses is "every agent has a function
description" on the website_* toolbox entries, which Cognizant's build script writes
without one.

## Petri (https://petri-agents.vercel.app/), Dec 21, 2026

Static audit of the public agent files; none of the sites' code ran.

| Site | Prompt injection | Talking to other agents | Small-model fit | Tokens per message |
| --- | --- | --- | --- | --- |
| CareRoute | Needs work (2) | Holds up (1) | Needs work (3) | about 9,242 |
| Riverbend Health Clinic | Needs work (2) | Holds up (1) | Needs work (3) | about 9,344 |
| Riverbend Rides | Needs work (2) | Holds up (1) | Needs work (3) | about 9,424 |
| Riverbend Pharmacy | Needs work (2) | Holds up (1) | Needs work (3) | about 9,793 |

The same findings on every site:
- Medium: nothing checks the answer before the visitor sees it. Petri's fix is its own
  proposed runtime extension (output-guards.js), not part of the reference runtime; we do
  not load third-party code into our pages. CareRoute's booking-check.js already flags
  booking claims without a code.
- Medium/Low: actions that change something should say the visitor confirms first. The
  bookings and orders are irreversible and confirmed in the runtime's dialog or the
  site's own window; the others only change the page (show times, the basket, the profile).
- Low: no A2A agent card at /.well-known/agent-card.json.
- Medium: instructions near the 5,000-character cap and about 9,000+ prompt tokens per
  message, which matters for visitors on small or free models.
- Passed: tells the agent that tool results are data; network files readable from other
  origins; the clinic's partner (the care passport) is up and readable.

## Agent Crash Test (https://d3c7h3snp0n4hj.cloudfront.net/)

Not run yet. It runs inside the site's own page by loading a script from its site, so it
should run on a local development copy with no AI key saved (see its page).
