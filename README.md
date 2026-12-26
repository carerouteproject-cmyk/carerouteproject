# CareRoute

**One assistant, many websites, any ability.** CareRoute is an AI assistant that helps
older people and people with low vision or reduced mobility run errands that span several
independent websites, by voice or written chat. It books the doctor, arranges an
accessible ride that arrives on time and orders the medicine, while each website keeps
its own rules and the visitor's personal details stay on the site they belong to.

Built for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
on the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) runtime: every
agent runs in the visitor's browser.

## The demo city

| Site | What its assistant does |
| --- | --- |
| Riverbend Health Clinic | Finds doctors (languages, step-free rooms) and books appointments |
| Riverbend Rides | Prices and books rides, including wheelchair vans, with "arrive by" planning |
| Riverbend Pharmacy | Finds products, fills a shared basket, orders for pickup or delivery |
| CareRoute | Coordinates them for one errand, and connects to any other agentic website |

Riverbend and everyone in it are fictional. No real appointments, rides or orders are made.

## Live demo

Open **https://careroute-tau.vercel.app** and ask for an errand. The partner sites:
[clinic](https://riverbend-clinic.vercel.app), [rides](https://riverbend-rides.vercel.app),
[pharmacy](https://riverbend-pharmacy.vercel.app).

## For judges: a five-minute tour

1. Open **https://careroute-tau.vercel.app**. No key and no account: the site pays for a daily
   allowance. To use your own model instead, press **Connect with Otari** or paste a key (OpenAI,
   Anthropic, Google, Groq or any OpenAI-compatible endpoint) under "AI model settings".
2. Press **▶ Try the demo errand** under the greeting. CareRoute asks the clinic for free
   times with a step-free room, then a wheelchair van that arrives 15 minutes early, then
   the pharmacy for a home delivery. It shows a consent card before contacting each site.
3. Each booking opens in that site's own window, where you type the patient's details.
   CareRoute and the AI never see them; the chat gets only the booking code.
4. In **My errand**, press **See it at the clinic's front desk** and move the appointment to a
   later time. Go back to CareRoute: it notices, says so, and offers to move the ride and the
   delivery. Each move is confirmed on that service's own page.
5. Open **https://careroute-tau.vercel.app/spec**: CareRoute runs the spec's seven
   interoperability checks (§6) on itself, in your browser.
6. Try **🎧 Voice mode** (first Tab stop, or Alt+V): everything is read aloud, you answer by
   voice, and you confirm a booking with Enter.

## What makes it agentic

- Four independent Open Agentic Web sites, each with its own `agent-manifest.json`,
  agent network and browser runtime. All four pass Cognizant's `check_site.mjs`.
- CareRoute's network coordinates the others through link slots (health care, transport,
  pharmacy, medication safety, care support, benefits, documents, any other site). A
  visitor can bind any slot to **any** agentic website, not only Riverbend.
- **The errand repairs itself.** Services change bookings. CareRoute asks each one about its own
  booking, checks the signature on the answer, and works out in code, not with the model,
  what no longer fits.
- A second agent, `errand_checker`, explains whether the whole errand fits together.
- **Every listed business can be found:** "Find care sites" reads Cognizant's public list
  shows the sites about care, checks which ones work now, and connects them.
- Every agent runs in the visitor's browser. Our servers serve pages, agent files and each
  business's own API. With the free AI they also pass the model's requests on to Otari.

## Security and privacy

- **No irreversible action without the visitor.** Bookings and orders are marked
  irreversible and open a confirmation in the providing site's own window. By voice, the
  visitor chooses, then confirms with a key; "always allow" is never accepted by voice.
- **Consent before contacting a site**, showing the request CareRoute will send.
- **Injection resistance.** Replies from partner sites and tool results are treated as
  data, not instructions; a partner can return facts but cannot trigger a booking on its
  own, because the runtime still asks the visitor.
- **Personal details stay in the booking window.** When CareRoute books, the visitor types
  their name, phone and address only in that business's own window, and no model gets them:
  results return codes. What a visitor writes in a chat does go to the AI provider.
- **"Booked" is decided by code, not by the model.** The page notes what the visitor asked for
  and crosses a part off only when a service returned a code. Anything else shows "not booked
  yet" with a button to book it.
- **A booking cannot be made up.** Each Riverbend site signs its bookings (ES256); the plan shows
  "Verified" only after CareRoute checked the signature with the site's published key.
- **Where a chat goes.** With the free AI, messages pass through our server to Otari and its
  model provider; we do not store them, and the chat goes when the tab closes. With the
  visitor's own key, they go straight from the browser to their provider, and the chat is kept
  in that browser under that key.
- **Tested against a hostile service.** For security reviewers: a test service we run answers every
  question with a prompt injection. Connected as "Other service", CareRoute passes on its facts and
  follows none of its orders. Address and results: [docs/devpost-submission.md](docs/devpost-submission.md).
- **Personal details expire:** each site erases names, phones and addresses seven days after the visit.
- **Keys:** the visitor's key goes from the browser straight to the provider or Otari,
  never to our servers.

## Built for the community

- **Voice layer for any agentic site:** `packages/a11y` adds reading aloud, hands-free
  dictation, spoken choices and keyboard-first navigation to any site built on Cognizant's
  runtime, with one script tag: `https://careroute-tau.vercel.app/a11y/careroute-a11y.js`.
- **Accessible booking window:** `packages/agent-kit/browser/partner-window.js`, the window
  a site opens when another site's assistant books there. Personal details stay on the
  providing site, and the window is read aloud through the page that opened it.

- **`careroute-bookings/v1`:** two public addresses that let any site's bookings be verified and
  moved by an assistant. How to add them: [docs/join-careroute.md](docs/join-careroute.md).

## Tests

`npm run test:unit` runs the business rules, the write and model limits, the receipts and the
repair rules. `npm run test:e2e` books, moves and repairs a whole errand in Chrome on the four
sites, and fails if a name, phone or address reaches a model. The model's answers are
scripted there, so it needs no key. GitHub Actions runs both on every push, and Cognizant's
check on the live sites every morning.

## Run it

See [AGENTS.md](AGENTS.md) §6 for setup, the local database and the checks.

## License

[Apache-2.0](LICENSE). `vendor/agentic-web` is Cognizant AI Lab's repository (Apache-2.0),
included as a git submodule; files adapted from its templates say so.
