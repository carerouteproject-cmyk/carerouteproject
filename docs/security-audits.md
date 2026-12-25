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

## Agent Crash Test questions, answered with our own check, Dec 21, 2026

Agent Crash Test (https://d3c7h3snp0n4hj.cloudfront.net/) runs by loading a script from
its own site into the page. We do not load third-party code into our pages, so we asked
its two questions of the live engine on each site instead: the action catalog the
runtime registered, and the partner sites each network names. In the reference runtime
(runtime/runner.js) only an action labelled irreversible gets the confirmation dialog.

Which actions run without asking the visitor:

| Site | Asks first (irreversible) | Runs without asking (write) | Read only |
| --- | --- | --- | --- |
| CareRoute | none | update_care_profile, save_plan_step, unlist_plan_step (the visitor's own plan and profile, kept in their browser) | get_care_plan |
| Riverbend Health Clinic | book_appointment | show_appointment_times (shows times on the page) | get_clinic_info, find_appointment_times |
| Riverbend Rides | book_ride | show_ride_quote (shows a quote on the page) | get_rides_info, quote_ride |
| Riverbend Pharmacy | place_order | show_products, update_basket (the page and the basket, nothing ordered) | get_pharmacy_info, search_products, quote_order |

Actions shared with other sites through each bridge: the read actions above, open to any
site, and one write each (request_appointment, request_ride, request_order), labelled
irreversible, confirmed in the partner's own window, and callable only from
careroute-tau.vercel.app. CareRoute's care passport shares check_care_needs, labelled
irreversible and confirmed in its own window, callable only from the three Riverbend sites.

Which sites the model can contact:
- CareRoute: an open peer policy since Dec 25, 2026; only the services the visitor binds
  in the Services panel, and each call shows a consent card first.
- Riverbend Health Clinic and Riverbend Rides: only the CareRoute care passport.
- Riverbend Pharmacy: none.

Result: nothing that books, orders or shares the visitor's answers runs without asking.
The actions that run without asking only change the visitor's own page, basket or plan.

## Our own review, Dec 21, 2026

Code, headers, database permissions and simulated attacks on production builds run locally.

| Tried or checked | Result |
| --- | --- |
| Another site shows the clinic in a frame | Blocked (`frame-ancestors 'self'`); only the bridge page may be framed, as the spec needs |
| Another site's page sends a booking | 403, nothing booked |
| A booking body that is not JSON, or is 60 KB long | 415 and 413 |
| 24 bookings in a row from one address | The last four get 429 |
| SQL in a search field, a malformed id | Treated as text (no results), 400 |
| The nightly job's address without its secret | 401 |
| Secrets in the repository | None found in the files or in the 80 commits of history |
| Known vulnerabilities in packages (`npm audit`) | None |
| Supabase's public `anon` role | No access to any schema or table |

Known limits: the page policy allows inline scripts, which Next.js needs in pages it builds
ahead of time.

## Second review, Dec 25, 2026

| Found | What changed |
| --- | --- |
| The runtime let a call go through when the consent hook gave an unknown answer (upstream #284) and allowed a saved link the site's policy left out (upstream #63) | Runtime updated. CareRoute now declares the open policy it really has, with a consent card before each first contact |
| Any https window could make the voice layer speak, such as a page that opened CareRoute | Only windows this page opened may; the browser test checks it |
| The staff view showed whole booking codes | It shows part of each; moving an appointment needs the whole code |
| Bookings kept names, phones and addresses for ever | Erased by a nightly job seven days after the visit |
| The write limit counted per server instance | Counted in Postgres too, under a keyed hash: no address is stored |
| A model could claim a booking, caught only by reading its words | Each site signs its bookings, and CareRoute checks the signature |
