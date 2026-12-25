"use client";
/**
 * "Find a site": the care sites on Cognizant's public list of agentic websites, a search in
 * the whole list, and a check of which ones work with CareRoute now
 * (public/js/directory-search.js). The list is read when the visitor opens this, so new
 * sites appear by themselves.
 */
import { useRef, useState, type FormEvent } from "react";
import { importPublicModule } from "@careroute/agent-kit/react";
import type { CarePageObject, ServiceRole } from "@/lib/careroute-page-types";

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

export function FindSites({ page, services }: { page: CarePageObject; services: ServiceRole[] }) {
  const [found, setFound] = useState<ListedSite[]>([]);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [message, setMessage] = useState("");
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
    setMessage(result.ok ? `${site.name} is connected. CareRoute asks you before it contacts it.` : result.reason);
  }

  const connected = new Set(services.flatMap(({ connection }) => (connection ? [new URL(connection.siteUrl).origin] : [])));
  // Sites that work first; the rest keep their order.
  const sites = [...found].sort((a, b) => Number(checks[a.url]?.ok === false) - Number(checks[b.url]?.ok === false));
  return (
    <details className="find-sites" onToggle={(event) => event.currentTarget.open && !found.length && void show("")}>
      <summary>Find more care sites</summary>
      <form className="connect-form" role="search" onSubmit={search}>
        <label htmlFor="find-words">Search every agentic site</label>
        <div className="row">
          <input id="find-words" name="words" type="search" placeholder="medicine recalls" />
          <button type="submit" className="btn btn-dark btn-small">
            Search
          </button>
        </div>
      </form>
      <p role="status" className="card-sub">
        {message}
      </p>
      <ul className="list">
        {sites.map((site) => {
          const check = checks[site.url];
          return (
            <li key={site.url} className="service">
              <p className="service-name">
                <a href={site.url} target="_blank" rel="noreferrer">
                  {site.name}
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </p>
              <p>
                <span className={check?.ok ? "badge" : "badge badge-off"}>{check ? (check.ok ? "Works with CareRoute" : "Not compatible now") : "Checking…"}</span>
              </p>
              <p className="service-desc">{check && !check.ok ? check.reason : site.description}</p>
              {connected.has(new URL(site.url).origin) ? (
                <p className="card-sub">Already connected.</p>
              ) : check?.ok ? (
                <form className="row" onSubmit={(event) => connect(event, site)}>
                  <select key={site.slot} name="slot" aria-label={`Use ${site.name} for`} defaultValue={site.slot}>
                    {services.map((service) => (
                      <option key={service.slot} value={service.slot}>
                        {service.title}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-light btn-small">
                    Connect<span className="visually-hidden"> {site.name}</span>
                  </button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="card-sub">From Cognizant&apos;s public list, built by many teams. CareRoute has not reviewed what they say.</p>
    </details>
  );
}
