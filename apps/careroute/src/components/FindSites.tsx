"use client";
/**
 * "Find care sites": the page's section, one click away in the navigation, that shows the
 * care sites on Cognizant's public list of agentic websites, checks which ones work with
 * CareRoute now and connects them (public/js/directory-search.js).
 *
 * Nothing is read until the visitor comes here through a link, searches or presses the
 * button: checking a site reads its public files, and just opening the page is not a yes.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import type { CarePageModule, CarePageObject, ServiceRole } from "@/lib/careroute-page-types";

/** A site on the public list, with the role it fits. */
interface ListedSite {
  name: string;
  url: string;
  description: string;
  slot: string;
}

type Search = { ok: true; total: number; sites: ListedSite[] } | { ok: false; reason: string };
type Check = { ok: boolean; reason: string };

interface DirectoryModule {
  searchSites(words: string): Promise<Search>;
  checkSite(url: string): Promise<Check>;
}

/** The section's id: links to it start the search. */
const SECTION = "find-sites";

/** Cards shown before "Show more". */
const FIRST_CARDS = 6;

export function FindSites() {
  const { page } = usePageObject(async () => (await importPublicModule<CarePageModule>("/js/careroute-page.js")).App.ready());
  return page ? <Finder page={page} /> : <p role="status">Loading…</p>;
}

/** The search, once the page object is there. */
function Finder({ page }: { page: CarePageObject }) {
  return <Results page={page} services={usePageSnapshot(page).services} />;
}

/** The search form and the sites it finds. */
function Results({ page, services }: { page: CarePageObject; services: ServiceRole[] }) {
  const [found, setFound] = useState<ListedSite[]>([]);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [message, setMessage] = useState("");
  const [all, setAll] = useState(false);
  /** The newest search: an older one that answers late is dropped. */
  const latest = useRef(0);

  /** Show the care sites, or what a search finds, then check each one. */
  async function show(words: string) {
    const turn = ++latest.current;
    setMessage("Reading the public list…");
    const directory = await importPublicModule<DirectoryModule>("/js/directory-search.js");
    const result = await directory.searchSites(words);
    if (turn !== latest.current) return;
    if (!result.ok) {
      setFound([]);
      setMessage(result.reason);
      return;
    }
    setFound(result.sites);
    setAll(false);
    setMessage(
      words
        ? result.sites.length
          ? `${result.sites.length} of ${result.total} listed sites fit best.`
          : `None of the ${result.total} listed sites fits. Try other words.`
        : `${result.sites.length} of ${result.total} listed sites are about care.`,
    );
    for (const { url } of result.sites) {
      directory.checkSite(url).then((check) => setChecks((known) => ({ ...known, [url]: check })));
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void show(String(new FormData(event.currentTarget).get("words") ?? "").trim());
  }

  async function connect(event: FormEvent<HTMLFormElement>, site: ListedSite) {
    event.preventDefault();
    const slot = String(new FormData(event.currentTarget).get("slot"));
    setMessage(`Reading ${site.name}'s agent files…`);
    const result = await page.connections.connect(slot, site.url);
    const role = services.find((service) => service.slot === slot)?.title ?? "another service";
    setMessage(result.ok ? `${site.name} is connected for “${role}”. Ask the assistant about it: CareRoute checks with you before it contacts the site.` : result.reason);
  }

  const connected = new Set(services.flatMap(({ connection }) => (connection ? [new URL(connection.siteUrl).origin] : [])));
  // Sites that work first; the rest keep their order.
  const sites = [...found].sort((a, b) => Number(checks[a.url]?.ok === false) - Number(checks[b.url]?.ok === false));
  const shown = all ? sites : sites.slice(0, FIRST_CARDS);

  // A link to the section (the navigation's, or the one in Services) is the visitor's request.
  useEffect(() => {
    const start = () => location.hash === `#${SECTION}` && !latest.current && void show("");
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest(`a[href$="#${SECTION}"]`) : null;
      if (link && !latest.current) void show("");
    };
    start();
    window.addEventListener("hashchange", start);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", start);
      document.removeEventListener("click", onClick);
    };
    // Listening starts once; show() only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="finder">
      <form className="finder-search" role="search" onSubmit={search}>
        <label className="visually-hidden" htmlFor="find-words">
          Search every agentic site
        </label>
        <input id="find-words" name="words" type="search" placeholder="What do you need? Try “medical bills”" />
        <button type="submit" className="btn btn-dark">
          Search
        </button>
        <button
          type="button"
          className="btn btn-light"
          onClick={(event) => {
            event.currentTarget.form?.reset();
            void show("");
          }}
        >
          Show all care sites
        </button>
      </form>
      <p role="status" className="finder-status">
        {message}
      </p>
      <ul className="finder-cards">
        {shown.map((site) => {
          const check = checks[site.url];
          return (
            <li key={site.url}>
              <span className={check?.ok ? "badge" : "badge badge-off"}>{check ? (check.ok ? "Works with CareRoute" : "Not compatible now") : "Checking…"}</span>
              <h3>
                <a href={site.url} target="_blank" rel="noreferrer">
                  {site.name}
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </h3>
              <p>{check && !check.ok ? check.reason : site.description}</p>
              {connected.has(new URL(site.url).origin) ? (
                <p className="finder-connected">Already connected</p>
              ) : check?.ok ? (
                <form onSubmit={(event) => connect(event, site)}>
                  <select key={site.slot} name="slot" aria-label={`Use ${site.name} for`} defaultValue={site.slot}>
                    {services.map((service) => (
                      <option key={service.slot} value={service.slot}>
                        {service.title}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-dark btn-small">
                    Connect<span className="visually-hidden"> {site.name}</span>
                  </button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
      {sites.length > shown.length ? (
        <button type="button" className="btn btn-light" onClick={() => setAll(true)}>
          Show {sites.length - shown.length} more
        </button>
      ) : null}
      <p className="finder-status">From Cognizant&apos;s public list, read each time you look, so new sites appear here. CareRoute has not reviewed what they say.</p>
    </div>
  );
}
