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

1. Open **https://careroute-tau.vercel.app**. Connect a model with **Connect with Otari**, or
   paste your own key (OpenAI, Anthropic, Google, Groq or any OpenAI-compatible endpoint)
   under "AI model settings". The key stays in your browser.
2. Press **▶ Try the demo errand** under the greeting. CareRoute asks the clinic for free
   times with a step-free room, then a wheelchair van that arrives 15 minutes early, then
   the pharmacy for a home delivery. It shows a consent card before contacting each site.
3. Each booking opens in that site's own window, where you type the patient's details.
   CareRoute and the AI never see them; the chat gets only the booking code.
4. Open the **clinic staff view**, https://riverbend-clinic.vercel.app/staff, to see the
   appointment arrive at the front desk (the other side of the errand).
5. Try **🎧 Voice mode** (first Tab stop, or Alt+V): everything is read aloud, you answer by
   voice, and you confirm a booking with Enter. It works with your eyes closed.

## What makes it agentic

- Four independent Open Agentic Web sites, each with its own `agent-manifest.json`,
  agent network and browser runtime. All four pass Cognizant's `check_site.mjs`.
- CareRoute's network coordinates the others through link slots (health care, transport,
  pharmacy, medication safety, care support, benefits, documents, any other site). A
  visitor can bind any slot to **any** agentic website, not only Riverbend.
- Every agent runs in the visitor's browser. Our servers only serve pages, agent files and
  each business's own API.

## Security and privacy

- **No irreversible action without the visitor.** Bookings and orders are marked
  irreversible and open a confirmation in the providing site's own window. By voice, the
  visitor chooses, then confirms with a key; "always allow" is never accepted by voice.
- **Consent before contacting a site**, showing the request CareRoute will send.
- **Injection resistance.** Replies from partner sites and tool results are treated as
  data, not instructions; a partner can return facts but cannot trigger a booking on its
  own, because the runtime still asks the visitor.
- **Personal data never reaches the AI.** Agents plan with zones, ids, dates and times.
  Names and phone numbers are typed only in each site's window; results return codes.
- **Keys:** the visitor's key goes from the browser straight to the provider or Otari,
  never to our servers.

## Built for the community

- **Voice layer for any agentic site:** `packages/a11y` adds reading aloud, hands-free
  dictation, spoken choices and keyboard-first navigation to any site built on Cognizant's
  runtime, with one script tag: `https://careroute-tau.vercel.app/a11y/careroute-a11y.js`.
- **Accessible booking window:** `packages/agent-kit/browser/partner-window.js`, the window
  a site opens when another site's assistant books there. Personal details stay on the
  providing site, and the window is read aloud through the page that opened it.

## Run it

See [AGENTS.md](AGENTS.md) §6 for setup, the local database and the checks.

## License

Code in `apps/` and `packages/` is ours. `vendor/agentic-web` is Cognizant AI Lab's
repository (Apache-2.0), included as a git submodule; files adapted from its templates say so.
