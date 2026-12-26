// A check, in code, on what the assistant says it booked.
//
// In a real test the model once answered "Done, booked ... confirmation code RT2714F"
// without contacting the clinic at all. Instructions forbid that, but a model can still
// get it wrong, and for an older visitor a false "booked" means a missed appointment.
//
// So the page keeps every booking or order code that a partner site's own action really
// returned in this session (from the runtime's trace: the results of website_* tools run
// on another origin, which come from that site's API). A code that only appears in a
// model's words, CareRoute's or a partner assistant's, does not count,
// and reads each assistant message once it has finished arriving. When a message says
// something was booked or ordered, and a code in it did not come from a tool, or it gives
// no real code at all, the page adds a note right under it.
//
// Prices and links get the same check. The model once offered "express delivery, $12" and
// named a "Riverbend Home Care" site before any pharmacy was asked: a dollar amount or a
// web address that no service, visitor or saved plan gave gets a note too.

import { leftBehind, partsCalledDone, saysDone } from "./errand-needs.js";

/**
 * A booking or order reference: "CL-7KQ2M9", or "CL-HZTWJQ", which has no digit. Without
 * the hyphen it needs a digit, so a word in capitals is not taken for one.
 */
const CODE = /\b(?:[A-Z]{2,3}-[A-Z0-9]{5,10}|(?=[A-Z0-9-]*\d)[A-Z]{1,4}-?[A-Z0-9]{4,10})\b/g;

/** Words that say something already happened. */
const CLAIM = /\b(booked|reserved|ordered|locked in|secured|is confirmed|are confirmed|confirmation (code|number)|booking code|order (code|number))\b/i;

/** Words that say it did not happen, so there is nothing to check. */
const DENIAL = /\b(nothing (was|is|has been) (booked|ordered)|not (been )?(booked|ordered)|(wasn't|was not|isn't|didn't|did not) (book|order)|no booking)\b/i;

/** Words that say a partner's booking window is open, which only its card can make true. */
const WINDOW_CLAIM = /\b(window (is|was|has been) (already |now )?open(ed)?|opened (a|its|the|their) (booking |appointment |order |ride )?window|(booking|appointment|order|ride) window (is|was) (already |now )?open)/i;

/** A dollar amount. The model sometimes writes "$19:80" for "$19.80". */
const PRICE = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:[.:](\d{2})(?!\d))?/g;

/** A web address. */
const LINK = /https?:\/\/[^\s<>()"'`\]]+/g;

/** Most known prices that are added up when looking for a total. */
const MAX_SUMMED = 14;

/** How much of what the services said is kept to look codes up in, in characters. */
const MAX_SERVICE_WORDS = 60_000;

/** How long a message must stay unchanged before it is read, in milliseconds. */
const SETTLE_MS = 900;

/** The note added under an unconfirmed claim. */
export const UNCONFIRMED_NOTE =
  "⚠ Not confirmed: this did not come from the service, so it may not be booked. Check “Your plan”, or ask me to try again.";

/** The note added when a message says a window opened, but none did. */
export const NO_WINDOW_NOTE =
  "⚠ No booking window opened, so nothing is booked yet. Ask me to try again.";

/**
 * Whether a message says a booking window is open while this turn showed no window card.
 *
 * @param {string} text - The assistant's message.
 * @param {boolean} cardShown - Whether a window card appeared since the visitor's last message.
 * @returns {boolean}
 */
export function isWindowClaimWithoutCard(text, cardShown) {
  return WINDOW_CLAIM.test(text) && !cardShown;
}

/**
 * Whether a message claims a booking that no service backs up.
 *
 * @param {string} text - The assistant's message.
 * @param {Set<string>} seen - Codes that tools returned.
 * @param {string[]} [booked] - The parts of the errand a service booked (their roles).
 * @returns {boolean}
 */
export function isUnconfirmedClaim(text, seen, booked = []) {
  // "Your van is all set", when no service booked a van, whatever else the message says.
  const parts = partsCalledDone(text);
  if (parts.some((role) => !booked.includes(role)) && !DENIAL.test(text)) {
    const codes = text.match(CODE) || [];
    // With a real code in the message, only a part that is named without a booking counts.
    if (!codes.length || booked.length || codes.some((code) => !seen.has(code.toUpperCase()))) {
      return true;
    }
  }
  if (!CLAIM.test(text) || DENIAL.test(text)) {
    return false;
  }
  const codes = text.match(CODE) || [];
  if (!codes.length) {
    // "It is booked" with no code and no part named: nothing in the plan could back it.
    return !parts.length && !booked.length && text.split(/(?<=[.!?])\s+|\n+/).some((sentence) => CLAIM.test(sentence) && saysDone(sentence));
  }
  return codes.some((code) => !seen.has(code.toUpperCase()));
}

/**
 * Every dollar amount in a text, in cents.
 *
 * @param {string} text
 * @returns {number[]}
 */
export function pricesIn(text) {
  return [...text.matchAll(PRICE)].map(([, dollars, cents]) => Number(dollars.replaceAll(",", "")) * 100 + Number(cents ?? 0));
}

/**
 * The prices in a message that nobody gave: not known, and not a sum of known ones, since
 * the assistant may add up a ride and an order. "$0" is always fine.
 *
 * @param {string} text - The assistant's message.
 * @param {Set<number>} known - Prices given so far, in cents.
 * @returns {number[]} The unknown prices, in cents.
 */
export function unknownPrices(text, known) {
  const missing = [...new Set(pricesIn(text))].filter((cents) => cents > 0 && !known.has(cents));
  if (!missing.length) {
    return [];
  }
  let sums = new Set([0]);
  for (const cents of [...known].slice(-MAX_SUMMED)) {
    sums = new Set([...sums, ...[...sums].map((sum) => sum + cents)]);
  }
  return missing.filter((cents) => !sums.has(cents));
}

/**
 * The origins of the web addresses in a text.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function linkOriginsIn(text) {
  return (text.match(LINK) || []).flatMap((link) => {
    try {
      return [new URL(link.replace(/[.,;:!?]+$/, "")).origin];
    } catch {
      return [];
    }
  });
}

/**
 * The note for prices no service gave.
 *
 * @param {number[]} prices - In cents.
 * @returns {string}
 */
export function priceNote(prices) {
  const list = prices.map((cents) => `$${(cents / 100).toFixed(2)}`).join(", ");
  return `⚠ Not confirmed: no service gave this price (${list}). Ask me to check it with the service before you decide.`;
}

/** The note for a web address no service gave. */
export const UNKNOWN_LINK_NOTE =
  "⚠ This message has a web address that is not one of your connected services. It may not be real, so do not open it.";

/** Watches the runtime's trace and the chat, and flags unconfirmed claims. */
export class BookingCheck {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat already in it.
   * @param {EventTarget & { events?: object[] }} trace - The engine's trace bus.
   * @param {object} [options]
   * @param {() => string[]} [options.connectedSites] - Web addresses of the connected services.
   * @param {string} [options.savedPlan] - What the page kept from earlier visits, as text.
   * @param {() => {missing: string[], booked: string[]}} [options.errand] - The parts asked for that
   *   no service booked, and the parts one did.
   * @param {(roles: string[]) => void} [options.warnMissing] - Shows that parts are not booked.
   */
  constructor(root, trace, { connectedSites = () => [], savedPlan = "", errand = () => ({ missing: [], booked: [] }), warnMissing = () => {} } = {}) {
    this.errand = errand;
    this.warnMissing = warnMissing;
    this.messages = root.querySelector("#ns-msgs");
    this.trace = trace;
    this.seen = new Set();
    this.timers = new Map();
    this.connectedSites = connectedSites;
    this.prices = new Set();
    this.serviceWords = "";
    this.origins = new Set([location.origin]);
    this.learn(savedPlan);
    this.learnCodes(savedPlan);
  }

  /** Start collecting codes and reading messages. */
  watch() {
    if (!this.messages || !this.trace) {
      return;
    }
    (this.trace.events || []).forEach((event) => this.collect(event));
    this.trace.addEventListener("event", (event) => this.collect(event.detail));
    new MutationObserver((records) => {
      for (const record of records) {
        const message = BookingCheck.messageOf(record.target);
        if (message) {
          this.schedule(message);
        }
        for (const node of record.addedNodes) {
          const added = BookingCheck.messageOf(node);
          if (added) {
            this.schedule(added);
          }
        }
      }
    }).observe(this.messages, { childList: true, subtree: true, characterData: true });
  }

  /**
   * Remember the codes in a partner site's action results. Only the result of a website_*
   * tool run on another origin counts: it comes from that site's API, not from a model.
   * CareRoute's own website_* tools are left out, since they echo what the model saved.
   *
   * @param {object} event
   */
  collect(event) {
    // What another site's assistant or action said may be repeated: its prices and links.
    if (event?.origin && !String(event.origin).includes(location.host)) {
      if (event.kind === "agent_result") {
        const said = `${event.text ?? ""} ${JSON.stringify(event.presentation ?? "")}`;
        this.learn(said);
        this.serviceWords = `${this.serviceWords} ${said}`.slice(-MAX_SERVICE_WORDS);
      } else if (event.phase === "end" || event.kind === "tool_result") {
        this.learn(String(event.resultPreview ?? event.preview ?? ""));
      }
    }
    const isToolResult = (event?.kind === "tool" && event.phase === "end") || event?.kind === "tool_result";
    if (!isToolResult || !String(event.tool || "").startsWith("website_")) {
      return;
    }
    if (!event.origin || String(event.origin).includes(location.host)) {
      return;
    }
    const text = String(event.resultPreview ?? event.preview ?? "");
    for (const code of text.match(CODE) || []) {
      this.seen.add(code.toUpperCase());
    }
  }

  /**
   * Remember the prices and web addresses in a text that may be repeated.
   *
   * @param {string} text
   */
  learn(text) {
    pricesIn(text).forEach((cents) => this.prices.add(cents));
    linkOriginsIn(text).forEach((origin) => this.origins.add(origin));
  }

  /**
   * Whether a code came from a service or from the visitor, for the errand plan. A site that
   * shares booking actions gives its codes only through them. Another team's site without
   * them may use codes of any shape, so its assistant's words count.
   *
   * @param {string} code
   * @param {boolean} [byAction] - Whether the service returns its codes from an action.
   * @returns {boolean}
   */
  wasGiven(code, byAction = false) {
    const wanted = code.trim().toUpperCase();
    if (!wanted) {
      return false;
    }
    const typed = [...this.messages.querySelectorAll(".ns-msg.user")].map((said) => said.textContent).join(" ");
    // A whole word, so "10" or a piece of another code is not one.
    const words = `${byAction ? "" : this.serviceWords} ${typed}`.toUpperCase().split(/[^A-Z0-9-]+/);
    return this.seen.has(wanted) || (wanted.length >= 4 && /\d|-/.test(wanted) && words.includes(wanted));
  }

  /**
   * Remember codes from an earlier visit, which this visit's trace does not have.
   *
   * @param {string} text
   */
  learnCodes(text) {
    (text.match(CODE) || []).forEach((code) => this.seen.add(code.toUpperCase()));
  }

  /** Learn what the visitor wrote and what a reopened chat already said. */
  learnFromChat() {
    for (const said of this.messages.querySelectorAll(".ns-msg.user, [data-restored]")) {
      const text = said.textContent || "";
      this.learn(text);
      if (said.matches(".user")) {
        // People write "84.20" without the dollar sign.
        this.learn((text.match(/\b\d+[.,]\d{2}\b/g) || []).map((price) => `$${price.replace(",", ".")}`).join(" "));
      } else if (!said.matches(".booking-unconfirmed") && !said.nextElementSibling?.matches(".booking-unconfirmed")) {
        // A message that was flagged when it was written teaches no codes.
        this.learnCodes(said.textContent || "");
      }
    }
  }

  /**
   * Whether a message links to a site nobody named.
   *
   * @param {string} text
   * @returns {boolean}
   */
  hasUnknownLink(text) {
    const connected = linkOriginsIn(this.connectedSites().join(" "));
    return linkOriginsIn(text).some((origin) => !this.origins.has(origin) && !connected.includes(origin));
  }

  /**
   * Read a message once it has stopped changing.
   *
   * @param {HTMLElement} message
   */
  schedule(message) {
    clearTimeout(this.timers.get(message));
    this.timers.set(message, setTimeout(() => this.check(message), SETTLE_MS));
  }

  /**
   * Add the note under a message that claims an unconfirmed booking.
   *
   * @param {HTMLElement} message
   */
  check(message) {
    this.timers.delete(message);
    if (!message.isConnected || message.dataset.bookingChecked) {
      return;
    }
    if (document.querySelector('.ns-inputbar[data-turn-active="true"]') && message === this.messages.lastElementChild) {
      // The reply may still be arriving: look again shortly.
      this.schedule(message);
      return;
    }
    message.dataset.bookingChecked = "true";
    const text = message.innerText || message.textContent || "";
    let warning = "";
    this.learnFromChat();
    const prices = unknownPrices(text, this.prices);
    const { missing, booked } = this.errand();
    const waiting = Boolean(message.parentElement.querySelector(".ns-widget:not(.done):not(.errand-repair):not(.not-booked) button:not(:disabled), .ns-consent button:not(:disabled), .ns-action-window button:not(:disabled)"));
    const forgotten = leftBehind(text, missing, booked, waiting);
    if (isUnconfirmedClaim(text, this.seen, booked)) {
      warning = UNCONFIRMED_NOTE;
    } else if (isWindowClaimWithoutCard(text, BookingCheck.windowCardSince(message))) {
      warning = NO_WINDOW_NOTE;
    } else if (prices.length) {
      warning = priceNote(prices);
    } else if (this.hasUnknownLink([text, ...[...message.querySelectorAll("a[href]")].map((link) => link.href)].join(" "))) {
      warning = UNKNOWN_LINK_NOTE;
    }
    // The card says which part is missing and offers to book it, so it comes last.
    if (forgotten.length) {
      queueMicrotask(() => this.warnMissing(forgotten));
    }
    if (!warning) {
      return;
    }
    const note = document.createElement("div");
    note.className = "ns-msg bot booking-unconfirmed";
    note.setAttribute("role", "note");
    note.textContent = warning;
    message.after(note);
    // The kept chat shows the warning again when it is reopened (kit/chat-history.js).
    window.dispatchEvent(new CustomEvent("careroute:answer-noted", { detail: { text: warning } }));
  }

  /**
   * Whether a window card appeared between the visitor's last message and this one.
   *
   * @param {HTMLElement} message
   * @returns {boolean}
   */
  static windowCardSince(message) {
    for (let node = message.previousElementSibling; node; node = node.previousElementSibling) {
      if (node.matches(".ns-action-window")) {
        return true;
      }
      if (node.matches(".ns-msg.user")) {
        return false;
      }
    }
    return false;
  }

  /**
   * The assistant message a node belongs to, if any (not cards, forms or notes).
   *
   * @param {Node} node
   * @returns {HTMLElement | null}
   */
  static messageOf(node) {
    const element = node instanceof HTMLElement ? node : node?.parentElement;
    const message = element?.closest?.(".ns-msg.bot");
    // A reopened chat was checked when it was written: its codes are not in this session.
    if (message?.dataset.restored !== undefined) {
      return null;
    }
    if (!message || message.matches(".ns-consent, .booking-unconfirmed, .demo-errand, .about-you") || message.querySelector(".ns-widget")) {
      return null;
    }
    return message;
  }
}
