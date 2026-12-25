"use client";
/**
 * "Find a site": searches Cognizant's public list of agentic websites and connects the one
 * the visitor chooses to a role (public/js/directory-search.js).
 */
import { useState, type FormEvent } from "react";
import { importPublicModule } from "@careroute/agent-kit/react";
import type { CarePageObject, ServiceRole } from "@/lib/careroute-page-types";

/** A site on the public list. */
interface ListedSite {
  name: string;
  url: string;
  description: string;
}

type Search = { ok: true; total: number; sites: ListedSite[] } | { ok: false; reason: string };

export function FindSites({ page, services }: { page: CarePageObject; services: ServiceRole[] }) {
  const [found, setFound] = useState<ListedSite[]>([]);
  const [message, setMessage] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = String(new FormData(event.currentTarget).get("words") ?? "");
    setMessage("Searching…");
    const { searchSites } = await importPublicModule<{ searchSites(words: string): Promise<Search> }>("/js/directory-search.js");
    const result = await searchSites(words);
    setFound(result.ok ? result.sites : []);
    setMessage(result.ok ? (result.sites.length ? `${result.sites.length} of ${result.total} listed sites fit best.` : `None of the ${result.total} listed sites fits. Try other words.`) : result.reason);
  }

  async function connect(event: FormEvent<HTMLFormElement>, site: ListedSite) {
    event.preventDefault();
    const slot = String(new FormData(event.currentTarget).get("slot"));
    setMessage(`Reading ${site.name}'s agent files…`);
    const result = await page.connections.connect(slot, site.url);
    setMessage(result.ok ? `${site.name} is connected. CareRoute asks you before it contacts it.` : result.reason);
  }

  return (
    <details className="find-sites">
      <summary>Find a site on the public list</summary>
      <form className="connect-form" role="search" onSubmit={search}>
        <label htmlFor="find-words">What do you need?</label>
        <div className="row">
          <input id="find-words" name="words" type="search" placeholder="medicine recalls" required />
          <button type="submit" className="btn btn-dark btn-small">
            Search
          </button>
        </div>
      </form>
      <p role="status" className="card-sub">
        {message}
      </p>
      <ul className="list">
        {found.map((site) => (
          <li key={site.url} className="service">
            <p className="service-name">
              <a href={site.url} target="_blank" rel="noreferrer">
                {site.name}
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </p>
            <p className="service-desc">{site.description}</p>
            <form className="row" onSubmit={(event) => connect(event, site)}>
              <select name="slot" aria-label={`Use ${site.name} for`} defaultValue="other_service">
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
          </li>
        ))}
      </ul>
      <p className="card-sub">Listed by Cognizant, built by many teams. CareRoute has not reviewed them.</p>
    </details>
  );
}
