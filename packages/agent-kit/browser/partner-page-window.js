// A partner's booking finished on the site's real page, inside the site's booking window.
//
// When a partner site's assistant (CareRoute) asks a site to book something, a window
// opens on the site's own origin (the runtime's action bridge). PartnerWindow draws a
// small form there. This class shows the site's real page instead, with what to book
// already chosen, so the visitor books in the same page they would use on their own.
//
// The page runs in a frame of this window, on the same origin. It tells the window when
// it has booked (protocol careroute-partner-booking/v1), and the window returns to the
// calling assistant only what the site chooses (a code and public details), never what
// the visitor typed. A slim bar above the page says which site asked, and offers Cancel.

import { PartnerWindow } from "./partner-window.js";

/** The protocol of the page's messages to this window. */
const PROTOCOL = "careroute-partner-booking/v1";

/**
 * How long the visitor has to finish here, in seconds. The calling page's runtime waits
 * 3 minutes for a website action (its default, which a bridge cannot change), counted
 * from when it shows the Open button, then closes this window. This window cannot see
 * when that was, so it counts down from 2:30, leaving half a minute for the Open click,
 * and the bar shows the time left instead of letting the window close unannounced.
 */
const TIME_LIMIT_SECONDS = 150;

/** When the time left is announced to screen readers and read aloud. */
const WARN_AT_SECONDS = 60;

/**
 * One booking finished on the site's page. Build it with the page's URL, then await open().
 */
export class PartnerPageWindow {
  /**
   * @param {object} config
   * @param {string} config.siteName - The site's name.
   * @param {string} config.title - What is being booked, such as "Book your appointment".
   * @param {string} config.callerOrigin - The calling site's origin, from the bridge.
   * @param {string} config.pageUrl - The site's page, on this origin, with what to book in its hash.
   * @param {string} config.task - What to do on the page, such as "Check the time, then type the patient's details and press Book.".
   * @param {string[]} config.summaryLines - What is being booked, read aloud for voice users.
   * @param {(receipt: object) => {heading: string, lines: string[]}} config.confirmation - What the bar shows once booked.
   * @param {(receipt: object) => object} config.resultForAgent - What the calling assistant gets. No personal data.
   * @param {string} config.cancelReason - The reason the assistant gets when the visitor cancels.
   * @param {string} config.stylesheet - URL of the site's window stylesheet.
   */
  constructor(config) {
    this.config = config;
    // Reuse the form window's voice: it speaks through the calling page.
    this.voice = new PartnerWindow({ ...config, fields: [] });
    this.caller = PartnerWindow.hostOf(config.callerOrigin);
    this.done = false;
  }

  /**
   * Show the page and wait for the visitor.
   *
   * @returns {Promise<object>} The result for the agent, or {ok: false, reason} on cancel.
   */
  open() {
    return new Promise((resolve) => {
      this.resolve = resolve;
      document.title = `${this.config.title} · ${this.config.siteName}`;
      PartnerWindow.applyDisplaySettings();
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = this.config.stylesheet;
      document.head.append(sheet);
      document.body.classList.add("page-window");

      this.bar = PartnerWindow.element("section", "", "page-bar");
      this.bar.setAttribute("aria-label", "Booking for another site");
      this.text = PartnerWindow.element("p", `${this.caller} asked ${this.config.siteName} to book this for you. ${this.config.task} Your details stay on this site; the chat gets only the code and times.`);
      this.cancelButton = PartnerWindow.element("button", "Cancel", "secondary");
      this.cancelButton.type = "button";
      this.cancelButton.addEventListener("click", () => this.cancel());
      this.clock = PartnerWindow.element("p", "", "time-left");
      this.bar.append(this.text, this.clock, this.cancelButton);
      this.startClock();

      this.frame = document.createElement("iframe");
      Object.assign(this.frame, { src: this.config.pageUrl, title: `${this.config.siteName}: ${this.config.title}` });
      this.frame.className = "page-frame";
      document.body.append(this.bar, this.frame);

      window.addEventListener("message", (event) => this.onMessage(event));
      this.voice.speak(
        [`${this.config.siteName} opened its page: ${this.config.title}.`, ...this.config.summaryLines, this.config.task, "To stop, choose Cancel at the top."].join(" "),
        true,
      );
      this.frame.addEventListener("load", () => this.frame.focus(), { once: true });
    });
  }

  /**
   * The page booked: show the code above it and return the result.
   *
   * @param {MessageEvent} event
   */
  onMessage(event) {
    // Only the site's own page in this window's frame can finish the booking.
    if (event.origin !== window.location.origin || event.source !== this.frame.contentWindow) {
      return;
    }
    const data = event.data;
    if (this.done || data?.protocol !== PROTOCOL || data.type !== "booked" || !data.receipt) {
      return;
    }
    this.done = true;
    this.stopClock();
    const shown = this.config.confirmation(data.receipt);
    const box = PartnerWindow.element("div", "", "confirmation");
    box.setAttribute("role", "status");
    box.append(PartnerWindow.element("h2", shown.heading));
    for (const line of [...shown.lines, `This window closes now. The chat on ${this.caller} shows the code too.`]) {
      box.append(PartnerWindow.element("p", line));
    }
    this.bar.replaceChildren(box);
    this.voice.speak([shown.heading, ...shown.lines].join(" "), true);
    this.resolve(this.config.resultForAgent(data.receipt));
  }

  /** Count down the time the calling page waits, and warn once when it is short. */
  startClock() {
    const endsAt = Date.now() + TIME_LIMIT_SECONDS * 1000;
    let warned = false;
    const tick = () => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (left === 0) {
        this.stopClock();
        this.clock.textContent = `Time is up. Nothing was booked; this window closes. Ask ${this.caller} again to start over.`;
        return;
      }
      this.clock.textContent = `Finish within ${clock}`;
      if (left <= WARN_AT_SECONDS && !warned) {
        warned = true;
        this.clock.classList.add("low");
        // Announced once, not every second.
        this.clock.setAttribute("role", "alert");
        this.voice.speak(`About one minute left to finish this booking.`, true);
      }
    };
    tick();
    this.clockTimer = setInterval(tick, 1000);
  }

  /** Stop the countdown once the booking is done or cancelled. */
  stopClock() {
    clearInterval(this.clockTimer);
    this.clockTimer = null;
  }

  /** End without booking, after the visitor clicks Cancel. */
  cancel() {
    if (this.done) {
      return;
    }
    this.done = true;
    this.stopClock();
    this.bar.replaceChildren(PartnerWindow.element("p", `Cancelled. Nothing was booked. This window closes now, and the chat on ${this.caller} carries on.`));
    this.voice.speak("Cancelled. Nothing was booked.", true);
    this.resolve({ ok: false, reason: this.config.cancelReason });
  }
}
