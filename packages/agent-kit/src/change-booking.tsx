"use client";
/**
 * The page where a visitor moves a booking they already made (/change on each site).
 *
 * CareRoute opens it when another part of the errand moved, with the booking's code and
 * the time that now fits in the hash, which never reaches the server. The visitor sees the
 * booking as it is and as it would be, can choose another time, and confirms here, on the
 * site that made it. The code is what gives access; no personal details are shown or asked.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { importPublicModule } from "./react";

/**
 * A preview or a finished change, as the site's API answers. A refused preview may hold
 * values that would work instead, such as an earlier time.
 */
type Answer = { ok: true; current?: string; next: string } | { ok: false; reason: string };

/** Props of {@link ChangeBooking}. */
export interface ChangeBookingProps {
  siteName: string;
  /** What is being moved, such as "ride". */
  what: string;
  /** The site's change route, such as "/api/rides/change". */
  api: string;
  /** The names of the values in the hash and in the route's input, besides the code. */
  fields: string[];
  /** The controls that choose the time. */
  children: (values: Record<string, string>, set: (name: string, value: string) => void) => ReactNode;
  /** Turn the API's answer into the two times' words. */
  words?: (value: unknown) => string;
}

/** Speak through CareRoute's page, which opened this one: a new window may not speak yet. */
async function sayThroughOpener(text: string): Promise<void> {
  if (!window.opener) {
    return;
  }
  try {
    const { SITE_URLS } = await importPublicModule<{ SITE_URLS: Record<string, { origin: string } | null> }>("/js/site-urls.js");
    const origin = SITE_URLS.careroute?.origin;
    if (origin) {
      window.opener.postMessage({ protocol: "careroute-voice/v1", type: "say", text, interrupt: true }, origin);
    }
  } catch {
    // The words are on the screen too.
  }
}

export function ChangeBooking({ siteName, what, api, fields, children, words = String }: ChangeBookingProps) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  /** True while the site checks the time just chosen: the button waits for the answer. */
  const [checking, setChecking] = useState(false);
  /** Why the time below is not the one asked for. */
  const [replaced, setReplaced] = useState("");
  const spoken = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const focused = useRef(false);

  // The first possible change puts the keyboard on its button, once: later, the visitor may
  // be choosing another time, and the keyboard stays there.
  useEffect(() => {
    if (answer?.ok && !focused.current) {
      focused.current = true;
      button.current?.focus();
    }
  }, [answer]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    setValues(Object.fromEntries(["code", ...fields].map((name) => [name, params.get(name) ?? ""])));
    // The fields are fixed for each site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const read = (body: { ok: boolean; reason?: string; current?: unknown; next?: unknown }): Answer =>
    body.ok ? { ok: true, current: body.current ? words(body.current) : undefined, next: words(body.next) } : { ok: false, reason: body.reason ?? "Please try again." };

  // Show what the change would be each time the visitor chooses another time.
  useEffect(() => {
    if (!values || ["code", ...fields].some((name) => !values[name])) {
      return;
    }
    const stop = new AbortController();
    setChecking(true);
    fetch(`${api}?input=${encodeURIComponent(JSON.stringify(values))}`, { cache: "no-store", signal: stop.signal })
      .then((response) => response.json())
      .then((body) => {
        // The time that fits the errand is taken: offer the site's own closest one, once.
        if (!body.ok && body.instead && !spoken.current && !replaced) {
          setReplaced("Nothing is free at that time. This is the closest one that is.");
          setValues({ ...values, ...body.instead });
          return;
        }
        const shown = read(body);
        setAnswer(shown);
        setChecking(false);
        if (!spoken.current) {
          spoken.current = true;
          void sayThroughOpener(
            shown.ok
              ? `${siteName}. ${replaced ? `${replaced} ` : ""}Your ${what} is now ${shown.current}. Move it to ${shown.next}? Press Enter to move it, or close this window to leave it.`
              : `${siteName}. ${shown.reason}`,
          );
        }
      })
      .catch(() => {
        if (stop.signal.aborted) return;
        setChecking(false);
        setAnswer({ ok: false, reason: "The site did not answer. Please try again." });
      });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  async function confirm() {
    setBusy(true);
    try {
      const response = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const result = read(await response.json());
      if (result.ok) {
        setDone(result.next);
        void sayThroughOpener(`Done. Your ${what} is now ${result.next}.`);
      } else {
        setAnswer(result);
      }
    } catch {
      setAnswer({ ok: false, reason: "The site did not answer, so please check your booking before trying again." });
    }
    setBusy(false);
  }

  if (!values) {
    return <p role="status">Loading…</p>;
  }
  if (!values.code) {
    return <p role="alert">This page needs a booking code. Open it from your errand in CareRoute.</p>;
  }
  if (done) {
    return (
      <div className="change-card" role="status">
        <h1>Your {what} is moved</h1>
        <p className="change-time">{done}</p>
        <p>Your code is still {values.code}.</p>
        <button type="button" className="btn btn-dark" autoFocus onClick={() => window.close()}>
          Close and go back
        </button>
      </div>
    );
  }
  return (
    <div className="change-card">
      <h1>Move your {what}</h1>
      <p>Code {values.code}. Nothing changes until you press the button.</p>
      {replaced && answer?.ok ? <p>{replaced}</p> : null}
      {answer?.ok ? (
        <dl className="change-times" role="status">
          <div>
            <dt>Now</dt>
            <dd>{answer.current}</dd>
          </div>
          <div>
            <dt>After the change</dt>
            <dd>
              <strong>{answer.next}</strong>
            </dd>
          </div>
        </dl>
      ) : null}
      {answer && !answer.ok ? <p role="alert">{answer.reason}</p> : null}
      <fieldset className="change-fields">
        <legend>Choose another time</legend>
        {children(values, (name, value) => {
          setReplaced("");
          setValues({ ...values, [name]: value });
        })}
      </fieldset>
      {/* Drawn once the change is known to be possible, so its focus means "ready". */}
      {answer?.ok ? (
        <button ref={button} type="button" className="btn btn-dark" aria-disabled={busy || checking} onClick={() => !busy && !checking && confirm()}>
          {busy ? "Moving…" : `Move my ${what}`}
        </button>
      ) : null}
      <button type="button" className="link-button" onClick={() => window.close()}>
        Leave it as it is
      </button>
    </div>
  );
}
