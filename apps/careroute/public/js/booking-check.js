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

/** A booking or order reference such as "CL-7KQ2M9" (letters or digits, with a digit). */
const CODE = /\b(?=[A-Z0-9-]*\d)[A-Z]{1,4}-?[A-Z0-9]{4,10}\b/g;

/** Words that say something already happened. */
const CLAIM = /\b(booked|reserved|ordered|is confirmed|are confirmed|confirmation (code|number)|booking code|order (code|number))\b/i;

/** Words that say it did not happen, so there is nothing to check. */
const DENIAL = /\b(nothing (was|is|has been) (booked|ordered)|not (been )?(booked|ordered)|(wasn't|was not|isn't|didn't|did not) (book|order)|no booking)\b/i;

/** Words that say a partner's booking window is open, which only its card can make true. */
const WINDOW_CLAIM = /\b(window (is|was|has been) (already |now )?open(ed)?|opened (a|its|the|their) (booking |appointment |order |ride )?window|(booking|appointment|order|ride) window (is|was) (already |now )?open)/i;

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
 * Whether a message claims a booking that the codes seen so far do not back up.
 *
 * @param {string} text - The assistant's message.
 * @param {Set<string>} seen - Codes that tools returned.
 * @returns {boolean}
 */
export function isUnconfirmedClaim(text, seen) {
  if (!CLAIM.test(text) || DENIAL.test(text)) {
    return false;
  }
  const codes = text.match(CODE) || [];
  if (!codes.length) {
    // "It is booked" with no code at all: only a real code backs a booking.
    return /\b(booked|reserved|ordered)\b/i.test(text);
  }
  return codes.some((code) => !seen.has(code.toUpperCase()));
}

/** Watches the runtime's trace and the chat, and flags unconfirmed claims. */
export class BookingCheck {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat already in it.
   * @param {EventTarget & { events?: object[] }} trace - The engine's trace bus.
   */
  constructor(root, trace) {
    this.messages = root.querySelector("#ns-msgs");
    this.trace = trace;
    this.seen = new Set();
    this.timers = new Map();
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
    if (isUnconfirmedClaim(text, this.seen)) {
      warning = UNCONFIRMED_NOTE;
    } else if (isWindowClaimWithoutCard(text, BookingCheck.windowCardSince(message))) {
      warning = NO_WINDOW_NOTE;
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
