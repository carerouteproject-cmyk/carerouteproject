"use client";
/**
 * React glue between a Next.js page and a site's browser page object.
 *
 * The page object lives in a plain ES module under public/ (for example
 * /js/clinic-page.js), because the agent runtime, the site's actions and the page must
 * share one module instance, loaded by one URL. React loads that same module at runtime
 * (never bundled, or it would become a second copy) and subscribes to its changes.
 */
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

/** The contract every page object implements for React. */
export interface PageStore<Snapshot> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Snapshot;
}

/**
 * Import a browser module served from public/, by URL, at runtime.
 *
 * The bundler-ignore comments keep Next.js from bundling it: the browser must load the
 * exact same URL the agent runtime loads, so both get the same instance.
 *
 * @param url - An absolute path such as "/js/clinic-page.js".
 */
export function importPublicModule<T>(url: string): Promise<T> {
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url) as Promise<T>;
}

/**
 * Load a page object once, on the client.
 *
 * @param load - Resolves the page object, for example `App.ready(catalog)`.
 * @returns The page object, or null while it loads; an error if loading failed.
 */
export function usePageObject<T>(load: () => Promise<T>): { page: T | null; error: Error | null } {
  const [page, setPage] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let active = true;
    load()
      .then((loaded) => active && setPage(loaded))
      .catch((failure: unknown) => active && setError(failure instanceof Error ? failure : new Error(String(failure))));
    return () => {
      active = false;
    };
    // The loader runs once per mount: the page object is a singleton.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { page, error };
}

/**
 * Subscribe to a page object's snapshot.
 *
 * @param store - The page object.
 */
export function usePageSnapshot<Snapshot>(store: PageStore<Snapshot>): Snapshot {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.getSnapshot(),
    () => store.getSnapshot(),
  );
}

/**
 * The note over a chat: the promise in one line, and where the messages go when opened.
 * It says the same on every site, because they share the model and the chat's storage.
 */
export function MessagesNote({ promise }: { promise: string }) {
  return (
    <details>
      <summary>
        {promise} <span>Where your messages go</span>
      </summary>
      <p>
        With the free AI, your messages pass through our server to an AI provider; we do not store them, and the chat goes when you
        close this tab. With your own key they go straight to your provider, and the chat stays in this browser.
      </p>
    </details>
  );
}

/** Props of {@link AssistantSection}. */
export interface AssistantSectionProps {
  /** Visible heading, such as "Ask the clinic". */
  heading: string;
  /** One sentence on what the assistant can do here. */
  intro: ReactNode;
  /** The site's boot module under public/, usually "/site.js". */
  bootScript?: string;
  /** Load the boot module only once this is true (for example once the page object exists). */
  ready: boolean;
  /** Where the visitor's words go, and who decides. Replaces the default sentence. */
  note?: ReactNode;
  /** Buttons beside the heading. */
  actions?: ReactNode;
  /** A panel that those buttons open, placed right after them. */
  aside?: ReactNode;
  /** The site's own view of the agents at work, shown under the chat. */
  agents?: ReactNode;
}

/**
 * The assistant mount from the skill's templates/assistant-section.html, as React.
 *
 * Keep the ids: the boot script uses #assistant-status and #agent-app, and the runtime
 * fills the data-ns-slot elements. React renders the empty slots once and never touches
 * them again, so the runtime owns their content.
 */
export function AssistantSection({ heading, intro, bootScript = "/site.js", ready, note, actions, aside, agents }: AssistantSectionProps) {
  useEffect(() => {
    if (!ready) {
      return;
    }
    // A module script runs once per URL, so re-renders and Strict Mode cannot boot twice.
    importPublicModule(bootScript).catch((error: unknown) => {
      const status = document.querySelector("#assistant-status");
      if (status) {
        status.textContent = "The assistant could not load. You can still use the page directly.";
      }
      console.error("Assistant boot module failed", error);
    });
  }, [ready, bootScript]);

  return (
    <section id="assistant" className="assistant" aria-labelledby="assistant-heading">
      {actions ? (
        <div className="assistant-head">
          <h2 id="assistant-heading">{heading}</h2>
          {actions}
        </div>
      ) : (
        <h2 id="assistant-heading">{heading}</h2>
      )}
      {aside}
      <p>{intro}</p>
      <div className="assistant-note">
        {note ?? (
          <>
            Your messages and this page&apos;s data go to the AI provider you choose in the settings below. You confirm anything
            that cannot be undone before it happens.
          </>
        )}
      </div>
      <p id="assistant-status" role="status">
        Connecting the assistant… If this message stays, the assistant could not load. You can still use the page directly.
      </p>
      {/* suppressHydrationWarning: the runtime fills these slots after hydration. */}
      <div id="agent-app" suppressHydrationWarning>
        <div data-ns-slot="header" suppressHydrationWarning />
        <div className="assistant-panels" suppressHydrationWarning>
          <div data-ns-slot="chat" suppressHydrationWarning />
          <div data-ns-slot="agents" suppressHydrationWarning />
        </div>
        {agents}
        <div data-ns-slot="settings" suppressHydrationWarning />
      </div>
    </section>
  );
}
