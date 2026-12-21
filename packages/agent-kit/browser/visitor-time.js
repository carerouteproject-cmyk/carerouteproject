// The visitor's time in a partner's window does not count against the agents' 90 seconds.
//
// Cognizant's runtime gives each message 90 seconds of agent time (runner.js,
// DeadlineClock). Its own dialogs (consent cards, confirmations) pause that clock through
// Engine.askVisitor, but a partner's booking window does not: the card that asks the
// visitor to open it, and the window itself, where they type their name and phone, run
// on the same clock. An older visitor who takes two minutes to type their details saw
// "The agents did not finish within the 90 seconds" and lost the booking.
//
// The runtime is vendored unchanged, so this module adds the missing pause from outside:
// while a window card waits for the visitor, or a window opened from this page is still
// open, every running clock is paused, and its deadline moves on by as long when the
// visitor is done, exactly as askVisitor does for the runtime's own dialogs.
//
// A message that needs two or three services also takes longer than 90 seconds with a small
// model, so each message gets EXTRA_MS more. The runtime's limits on how many calls a
// message can make stay as they are.

/** How often an open window is checked, in milliseconds. */
const POLL_MS = 500;

/** Agent time each message gets on top of the runtime's 90 seconds, in milliseconds. */
const EXTRA_MS = 90_000;

/** What the visitor reads when that time runs out too. */
const OUT_OF_TIME =
  "This took too long, so I stopped. Check “Your plan” to see what is already booked, then ask me for one thing at a time.";

/** Pauses the runtime's message clocks while the visitor is busy in a partner window. */
export class VisitorTime {
  /**
   * @param {typeof import("../runtime/runner.js").DeadlineClock} DeadlineClock - The runtime's clock class.
   */
  constructor(DeadlineClock) {
    this.clocks = new Set();
    this.extended = new WeakSet();
    this.popups = new Set();
    this.busySince = 0;
    this.patch(DeadlineClock);
  }

  /**
   * Install the pause for this page: load the runtime's clock and watch for windows.
   *
   * @param {string} siteBase - The site's folder URL, where runtime/ lives.
   * @returns {Promise<VisitorTime>}
   */
  static async install(siteBase) {
    const { DeadlineClock } = await import(new URL("runtime/runner.js", siteBase).href);
    const time = new VisitorTime(DeadlineClock);
    time.watchWindows();
    return time;
  }

  /**
   * Keep track of every clock, and keep a clock paused while the visitor is busy.
   *
   * @param {Function} DeadlineClock
   */
  patch(DeadlineClock) {
    const proto = DeadlineClock.prototype;
    if (proto.visitorTimePatched) {
      return;
    }
    proto.visitorTimePatched = true;
    const time = this;
    const resume = proto.resume;
    const end = proto.end;
    // The constructor calls resume(), so every clock passes through here.
    proto.resume = function resumeUnlessVisitorBusy() {
      if (!this.ended) {
        time.clocks.add(this);
      }
      if (!time.extended.has(this) && Number.isFinite(this.composition?.deadline)) {
        time.extended.add(this);
        this.composition.deadline += EXTRA_MS;
      }
      if (time.busySince) {
        this.pause();
        return;
      }
      if (!this.ended && !this.signal.aborted && this.composition.deadline <= Date.now()) {
        // The runtime's own words name 90 seconds.
        this.pause();
        this.controller.abort(new DOMException(OUT_OF_TIME, "TimeoutError"));
        return;
      }
      resume.call(this);
    };
    proto.end = function endAndForget() {
      time.clocks.delete(this);
      end.call(this);
    };
  }

  /** Watch the window cards in the chat and the windows this page opens. */
  watchWindows() {
    const open = window.open.bind(window);
    window.open = (...args) => {
      const popup = open(...args);
      if (popup) {
        this.popups.add(popup);
        this.update();
      }
      return popup;
    };
    new MutationObserver(() => this.update()).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "class"],
    });
    setInterval(() => this.update(), POLL_MS);
  }

  /** Whether a window card is waiting for the visitor, or a window is still open. */
  visitorBusy() {
    for (const popup of this.popups) {
      if (popup.closed) {
        this.popups.delete(popup);
      }
    }
    const waiting = [...document.querySelectorAll(".ns-action-window")].some((card) => card.querySelector("button:not([disabled])"));
    return waiting || this.popups.size > 0;
  }

  /** Pause the clocks when the visitor becomes busy; move deadlines on when they are done. */
  update() {
    const busy = this.visitorBusy();
    if (busy && !this.busySince) {
      this.busySince = Date.now();
      this.clocks.forEach((clock) => clock.pause());
    } else if (!busy && this.busySince) {
      const spent = Date.now() - this.busySince;
      this.busySince = 0;
      for (const clock of this.clocks) {
        if (Number.isFinite(clock.composition?.deadline)) {
          clock.composition.deadline += spent;
        }
        clock.resume();
      }
    }
  }
}
