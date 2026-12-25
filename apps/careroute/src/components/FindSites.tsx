"use client";
/**
 * "Find care sites": the care sites on Cognizant's public list of agentic websites, in a box
 * of fixed height that scrolls inside, so the page stays short (public/js/directory-search.js).
 *
 * The list is read from GitHub when the section comes into view. The sites themselves are
 * not contacted by scrolling past: the check of which ones work, which reads their public
 * files, waits until the visitor uses the box, searches or comes through a link to it.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import { Icon, roleIcon } from "./Icon";
import type { CarePageModule, CarePageObject, ServiceRole } from "@/lib/careroute-page-types";

/** A site on the public list, with the role it fits. */
interface ListedSite {
  name: string;
  url: string;
  description: string;
  slot: string;
  /** One of the Riverbend demo sites, which this team made. */
  own?: boolean;
}

type Search = { ok: true; total: number; sites: ListedSite[] } | { ok: false; reason: string };
type Check = { ok: boolean; reason: string };

interface DirectoryModule {
  searchSites(words: string): Promise<Search>;
  checkSite(url: string): Promise<Check>;
}

/** The section's address: following a link to it counts as using it. */
const ADDRESS = "#find-sites";

/** Where the connected services live. */
function originsOf(services: ServiceRole[]): Set<string> {
  return new Set(services.flatMap(({ connection }) => (connection ? [new URL(connection.siteUrl).origin] : [])));
}

export function FindSites() {
  const { page } = usePageObject(async () => (await importPublicModule<CarePageModule>("/js/careroute-page.js")).App.ready());
  return page ? <Finder page={page} /> : null;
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
  const box = useRef<HTMLDivElement>(null);
  /** True once the visitor uses the box: only then the listed sites are contacted. */
  const [used, setUsed] = useState(false);
  /** The newest search: an older one that answers late is dropped. */
  const latest = useRef(0);

  /** Show the care sites, or what a search finds, then check each one. */
  async function show(words: string) {
    const turn = ++latest.current;
    setMessage("Reading the public list…");
    const directory = await importPublicModule<DirectoryModule>("/js/directory-search.js");
    const result = await directory.searchSites(words);
    const listed = result.ok ? result.sites.filter((site) => !site.own).length : 0;
    if (turn !== latest.current) return;
    if (!result.ok) {
      setFound([]);
      setMessage(result.reason);
      return;
    }
    // Our demo sites first, then the connected ones, or in a search the best match. The order never changes after that: a row that moves under a
    // finger gets the wrong site connected.
    const mine = originsOf(page.getSnapshot().services);
    const first = (site: ListedSite) => (site.own ? 0 : !words && mine.has(new URL(site.url).origin) ? 1 : 2);
    setFound(result.sites.toSorted((a, b) => first(a) - first(b)));
    setMessage(
      words
        ? result.sites.length
          ? `${result.sites.length} sites fit best, from our demo and ${result.total} listed by other teams.`
          : `None of the ${result.total} listed sites fits. Try other words.`
        : `Our three demo sites, and ${listed} of the ${result.total} that other teams have listed.`,
    );
  }

  // Check each site shown, once the visitor uses the box.
  useEffect(() => {
    if (!used || !found.length) return;
    void importPublicModule<DirectoryModule>("/js/directory-search.js").then((directory) => {
      for (const { url } of found) {
        void directory.checkSite(url).then((check) => setChecks((known) => ({ ...known, [url]: check })));
      }
    });
  }, [used, found]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUsed(true);
    void show(String(new FormData(event.currentTarget).get("words") ?? "").trim());
  }

  async function connect(event: FormEvent<HTMLFormElement>, site: ListedSite) {
    event.preventDefault();
    const slot = String(new FormData(event.currentTarget).get("slot"));
    setMessage(`Reading ${site.name}'s agent files…`);
    const result = await page.connections.connect(slot, site.url);
    const role = services.find((service) => service.slot === slot)?.title ?? "another service";
    setMessage(
      result.ok ? `${site.name} is connected for “${role}”. Ask the assistant about it: CareRoute checks with you before it contacts the site.` : result.reason,
    );
  }

  const connected = originsOf(services);

  useEffect(() => {
    // The list alone, when the section comes into view.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !latest.current) void show("");
    });
    if (box.current) seen.observe(box.current);
    const onClick = (event: MouseEvent) => event.target instanceof Element && event.target.closest(`a[href$="${ADDRESS}"]`) && setUsed(true);
    if (location.hash === ADDRESS) setUsed(true);
    document.addEventListener("click", onClick);
    return () => {
      seen.disconnect();
      document.removeEventListener("click", onClick);
    };
    // Listening starts once; show() only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="finder" ref={box} onPointerDown={() => setUsed(true)} onFocus={() => setUsed(true)}>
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
          All care sites
        </button>
      </form>
      <p role="status" className="finder-status">
        {message}
      </p>
      {/* Focusable, so the arrow keys scroll it. */}
      <ul className="finder-cards" tabIndex={0} aria-label="Care sites" onScroll={() => setUsed(true)}>
        {found.map((site) => {
          const check = checks[site.url];
          return (
            <li key={site.url} data-own={site.own ? site.slot : undefined}>
              <div className="finder-top">
                <Icon name={roleIcon(site.slot)} boxed />
                {site.own ? (
                  <span className="badge">By CareRoute · demo</span>
                ) : check ? (
                  <span className={check.ok ? "badge" : "badge badge-off"}>{check.ok ? "Works with CareRoute" : "Not available now"}</span>
                ) : null}
              </div>
              <h3>
                <a href={site.url} target="_blank" rel="noreferrer">
                  {site.name}
                  <span className="visually-hidden"> (opens in a new tab)</span>
                </a>
              </h3>
              <p>{check && !check.ok ? check.reason : site.description}</p>
              {connected.has(new URL(site.url).origin) ? (
                <p className="finder-connected">
                  <Icon name="link" /> Connected
                </p>
              ) : check?.ok === false ? null : (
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
              )}
            </li>
          );
        })}
      </ul>
      <p className="finder-status">
        Riverbend is our fictional demo. The others come from Cognizant&apos;s public list, always up to date, and CareRoute has not reviewed them.
      </p>
    </div>
  );
}
