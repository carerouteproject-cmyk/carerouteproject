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

Open **https://careroute-tau.vercel.app/app** and ask for an errand. The partner sites:
[clinic](https://riverbend-clinic.vercel.app), [rides](https://riverbend-rides.vercel.app),
[pharmacy](https://riverbend-pharmacy.vercel.app).

## Run it

See [AGENTS.md](AGENTS.md) §6 for setup, the local database and the checks.

## License

Code in `apps/` and `packages/` is ours. `vendor/agentic-web` is Cognizant AI Lab's
repository (Apache-2.0), included as a git submodule; files adapted from its templates say so.
