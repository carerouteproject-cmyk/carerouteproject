"use client";
/**
 * "Find care sites": a window over the page that shows the care sites on Cognizant's public
 * list of agentic websites, checks which ones work with CareRoute now and connects them
 * (public/js/directory-search.js). Any link to #find-sites opens it: the navigation's, the
 * one in Services and the page's button.
 *
 * Nothing is read until it opens: checking a site reads its public files, and just opening
 * the page is not a yes.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import { Icon } from "./Icon";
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

/** Links to this address open the window. */
const ADDRESS = "#find-sites";

export function FindSites() {
  const { page } = usePageObject(async () => (await importPublicModule<CarePageModule>("/js/careroute-page.js")).App.ready());
  return page ? <Finder page={page} /> : null;
}

/** The search, once the page object is there. */
function Finder({ page }: { page: CarePageObject }) {
  return <Results page={page} services={usePageSnapshot(page).services} />;
}

/** The window: the search form and the sites it finds. */
function Results({ page, services }: { page: CarePageObject; services: ServiceRole[] }) {
  const [found, setFound] = useState<ListedSite[]>([]);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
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
    // Voice mode reads this, when it is on.
    window.dispatchEvent(
      new CustomEvent("careroute:say", {
        detail: { text: `Find care sites. ${result.sites.length} found. Press Tab to go through them, or Escape to close.` },
      }),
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
    setMessage(
      result.ok ? `${site.name} is connected for “${role}”. Ask the assistant about it: CareRoute checks with you before it contacts the site.` : result.reason,
    );
  }

  const connected = new Set(services.flatMap(({ connection }) => (connection ? [new URL(connection.siteUrl).origin] : [])));
  // Sites that work first; the rest keep their order.
  const sites = [...found].sort((a, b) => Number(checks[a.url]?.ok === false) - Number(checks[b.url]?.ok === false));

  useEffect(() => {
    const open = () => {
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
      if (!latest.current) void show("");
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest(`a[href$="${ADDRESS}"]`) : null;
      if (!link) return;
      // The page stays where it is: the window opens over it.
      event.preventDefault();
      open();
    };
    // The same address in a link from elsewhere.
    if (location.hash === ADDRESS) open();
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
    // Listening starts once; show() only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => dialog.current?.close();
  return (
    <dialog ref={dialog} className="finder" aria-labelledby="finder-heading" onClick={(event) => event.target === event.currentTarget && close()}>
      <div className="finder-top">
        <div className="finder-title">
          <h2 id="finder-heading">Find care sites</h2>
          <button type="button" className="round-toggle" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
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
      </div>
      <ul className="finder-list">
        {sites.map((site) => {
          const check = checks[site.url];
          return (
            <li key={site.url}>
              <div>
                <h3>
                  <a href={site.url} target="_blank" rel="noreferrer">
                    {site.name}
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                  <span className={check?.ok ? "badge" : "badge badge-off"}>{check ? (check.ok ? "Works" : "Not compatible now") : "Checking…"}</span>
                </h3>
                <p>{check && !check.ok ? check.reason : site.description}</p>
              </div>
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
      <p className="finder-foot">
        From Cognizant&apos;s public list, read each time, so new sites appear here. CareRoute has not reviewed what they say.{" "}
        <a href="#services" onClick={close}>
          Paste a site&apos;s address instead
        </a>
      </p>
    </dialog>
  );
}
