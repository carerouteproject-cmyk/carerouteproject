// The errand that repairs itself.
//
// Every service keeps its own bookings, so any of them can move one: the doctor is delayed
// and the clinic gives another time. Then the ride arrives at the wrong hour and nobody
// tells the visitor. While this page is open, and each time the visitor comes back to it,
// CareRoute asks each service about its own booking, by its code. When an appointment
// moved, it says so in the chat (voice mode reads it) and offers to move the rest. Each
// move opens that service's own page, where the visitor confirms it with a key.
//
// Only services that already booked something for the visitor are asked, with nothing but
// the code they gave. The answer is signed: CareRoute checks the signature with the key the
// service publishes and shows "Verified" on the step (protocol careroute-bookings/v1, see
// packages/agent-kit/src/bookings.ts).

import { clockLabel, dayLabel, localTime, repairsFor } from "./errand-rules.js";

/** How often the services are asked while the page is in view, in milliseconds. */
const EVERY_MS = 20_000;

/** How long a service may take to answer, in milliseconds: one that hangs must not stop the rest. */
const ANSWER_MS = 8_000;

/** The protocol a service must publish to be asked. */
const PROTOCOL = "careroute-bookings/v1";

/** Turn base64url into bytes. */
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

/**
 * Check a signed receipt.
 *
 * @param {string | null} receipt - A compact JWS (ES256).
 * @param {JsonWebKey | null} publicKey - The key the service publishes.
 * @param {{code: string, startsAt: string, endsAt: string}} booking - What the service said in plain JSON.
 * @param {string} issuer - The service's origin.
 * @returns {Promise<boolean>} True when this service signed exactly this booking.
 */
export async function isGenuine(receipt, publicKey, booking, issuer) {
  try {
    const [head, body, signature] = receipt.split(".");
    if (JSON.parse(new TextDecoder().decode(bytes(head))).alg !== "ES256") {
      return false;
    }
    const key = await crypto.subtle.importKey("jwk", publicKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const signed = new TextEncoder().encode(`${head}.${body}`);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes(signature), signed))) {
      return false;
    }
    const claims = JSON.parse(new TextDecoder().decode(bytes(body)));
    return claims.iss === issuer && ["code", "startsAt", "endsAt"].every((field) => claims[field] === booking[field]);
  } catch {
    return false;
  }
}

/** Asks the services about their bookings and offers to repair the errand. */
export class ErrandWatch {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat in it.
   * @param {import("./careroute-page.js").CarePage} page - The page object.
   */
  constructor(root, page) {
    this.root = root;
    this.page = page;
    /** What each site publishes about its bookings, read once per visit. @type {Map<string, Promise<object | null>>} */
    this.sites = new Map();
    this.checking = false;
  }

  /** Start asking: now, on every return to the page, and every EVERY_MS while it is in view. */
  watch() {
    const check = () => document.visibilityState === "visible" && this.check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    // A step a service just confirmed gets its check at once.
    let steps = this.page.plan.length;
    this.page.subscribe(() => {
      if (this.page.plan.length > steps) check();
      steps = this.page.plan.length;
    });
    setInterval(check, EVERY_MS);
    check();
  }

  /**
   * How a site answers about its bookings, or null when it does not.
   *
   * @param {string} site - The site's home page.
   */
  describe(site) {
    if (!this.sites.has(site)) {
      this.sites.set(
        site,
        fetch(new URL(".well-known/careroute-bookings.json", site), { credentials: "omit", signal: AbortSignal.timeout(ANSWER_MS) })
          .then((response) => (response.ok ? response.json() : null))
          .then((found) => {
            const inside = (address) => typeof address === "string" && new URL(address, site).origin === new URL(site).origin;
            return found?.protocol === PROTOCOL && inside(found.status) && inside(found.change) ? found : null;
          })
          .catch(() => {
            // Offline for a moment: ask again next time.
            this.sites.delete(site);
            return null;
          }),
      );
    }
    return this.sites.get(site);
  }

  /** Ask about every booking that is still to come. */
  async check() {
    if (this.checking) {
      return;
    }
    this.checking = true;
    try {
      const now = Date.now();
      const open = this.page.plan.filter((step) => step.site && step.code && (step.status === "booked" || step.status === "ordered") && (!step.over || step.over > now));
      await Promise.all(open.map((step) => this.checkStep(step)));
    } finally {
      this.checking = false;
    }
  }

  /**
   * Ask one service about one booking, and act when it moved.
   *
   * @param {object} step - The plan step.
   */
  async checkStep(step) {
    const about = await this.describe(step.site);
    if (!about) {
      return;
    }
    let answer;
    try {
      const url = new URL(about.status, step.site);
      url.searchParams.set("input", JSON.stringify({ code: step.code }));
      answer = await (await fetch(url, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(ANSWER_MS) })).json();
    } catch {
      return;
    }
    const { booking } = answer ?? {};
    if (!answer?.ok || booking?.code !== step.code || !["appointment", "ride", "delivery", "pickup"].includes(booking.kind)) {
      return;
    }
    let facts;
    try {
      facts = {
        kind: booking.kind,
        startsAt: localTime(booking.startsAt, booking.timeZone),
        endsAt: localTime(booking.endsAt, booking.timeZone),
        over: Date.parse(booking.endsAt),
        verified: await isGenuine(answer.receipt, about.publicKey, booking, new URL(step.site).origin),
        changeUrl: new URL(about.change, step.site).href,
      };
    } catch {
      return; // Not a date or a time zone.
    }
    const before = this.page.plan.find((item) => item.id === step.id);
    if (!before) {
      return;
    }
    this.page.learnBooking(step.id, facts);
    // The first answer completes the step; a later, different one is a move.
    if (before.kind && before.startsAt !== facts.startsAt) {
      this.tell(before, facts);
    }
  }

  /**
   * Say that a booking moved, and offer to move what no longer fits.
   *
   * @param {object} before - The step as it was.
   * @param {{kind: string, startsAt: string}} facts - What the service says now.
   */
  tell(before, facts) {
    const when = `${dayLabel(facts.startsAt)} at ${clockLabel(facts.startsAt)}`;
    if (facts.kind !== "appointment") {
      const words = { ride: "Your ride now picks you up", delivery: "Your delivery now comes from", pickup: "Your order is now ready" }[facts.kind];
      this.say(`${words} ${when}. I updated your errand.`);
      return;
    }
    const repairs = repairsFor(this.page.plan, { stepId: before.id, oldStart: before.startsAt, oldEnd: before.endsAt });
    const news = `${before.place || "The clinic"} moved your appointment to ${when}. It was ${dayLabel(before.startsAt)} at ${clockLabel(before.startsAt)}.`;
    if (!repairs.length) {
      this.say(`${news} The rest of your errand still fits.`);
      return;
    }
    this.offer(`${news} ${[...new Set(repairs.map((repair) => repair.why))].join(" ")}`, repairs);
  }

  /**
   * Offer to move one booking to the time the visitor asked for (the assistant's
   * offer_move action). The service's own page checks the time and asks for the yes.
   *
   * @param {{stepId: string, date: string, time: string}} request
   */
  offerMove({ stepId, date, time }) {
    const step = this.page.plan.find((item) => item.id === stepId);
    if (!step) {
      return { ok: false, field: "stepId", reason: "No plan step has that stepId." };
    }
    if (!step.changeUrl || (step.kind !== "ride" && step.kind !== "delivery")) {
      return { ok: false, reason: "That booking cannot be moved from here. The visitor can ask the service itself." };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
      return { ok: false, field: "time", reason: "Give the date as YYYY-MM-DD and the time as HH:MM." };
    }
    const at = `${dayLabel(`${date}T${time}`)}, ${clockLabel(`${date}T${time}`)}`;
    const change = step.kind === "ride" ? { date, time, timeMeans: "arrive-by" } : { date, deliveryWindow: time < "12:00" ? "morning" : time < "15:00" ? "midday" : "afternoon" };
    this.offer("Nothing changes until you confirm it on the service's page.", [{ stepId, label: step.kind === "ride" ? `Move my ride: arrive by ${at}` : `Move my delivery: ${at}`, why: "", change }]);
    return { ok: true, note: "A button is in the chat now. Nothing has moved yet: tell the visitor to press it and confirm on the service's page." };
  }

  /**
   * Offer moves as a choice list, which voice mode reads and answers.
   *
   * @param {string} text - What happened.
   * @param {import("./errand-rules.js").Repair[]} repairs
   */
  offer(text, repairs) {
    const card = document.createElement("div");
    card.className = "ns-widget errand-repair";
    card.setAttribute("role", "group");
    const make = (tag, className, words) => Object.assign(document.createElement(tag), { className, textContent: words });
    const title = make("div", "ns-w-head", "Your errand needs a change");
    title.id = `repair-${crypto.randomUUID()}`;
    card.setAttribute("aria-labelledby", title.id);
    const choices = make("div", "ns-w-choices", "");
    const button = (label, act) => {
      const choice = make("button", "ns-w-choice", "");
      choice.type = "button";
      choice.append(make("span", "ns-w-ctitle", label));
      choice.addEventListener("click", act);
      choices.append(choice);
      return choice;
    };
    for (const repair of repairs) {
      const step = this.page.plan.find((item) => item.id === repair.stepId);
      const choice = button(repair.label, () => {
        const url = new URL(step.changeUrl);
        // In the hash, so the code never reaches a server log.
        url.hash = new URLSearchParams({ code: step.code, ...repair.change }).toString();
        if (!window.open(url.href, "_blank", "popup,width=720,height=820")) {
          this.say("Your browser blocked the window. Press Enter on the button to open it.");
          choice.focus();
        }
      });
      // Done when the service says the booking moved.
      const stop = this.page.subscribe(() => {
        const now = this.page.plan.find((item) => item.id === repair.stepId);
        if (!now || now.startsAt !== step.startsAt) {
          choice.disabled = true;
          choice.classList.add("chosen");
          stop();
          if (!choices.querySelector("button:not(:disabled):not([data-leave])")) {
            leave.disabled = true;
            card.classList.add("done");
          }
        }
      });
    }
    const leave = button("Leave it as it is", () => {
      card.querySelectorAll("button").forEach((item) => (item.disabled = true));
      card.classList.add("done");
      this.say("All right, I changed nothing else.");
    });
    leave.dataset.leave = "";
    card.append(title, make("div", "ns-w-desc", text), choices);
    this.add(card);
  }

  /** Add one of CareRoute's own lines to the chat. Voice mode reads it like any reply. */
  say(text) {
    this.add(Object.assign(document.createElement("div"), { className: "ns-msg bot", textContent: text }));
  }

  /** @param {HTMLElement} node */
  add(node) {
    const messages = this.root.querySelector("#ns-msgs");
    messages.append(node);
    // On the next frame, when the card has its full height.
    requestAnimationFrame(() => (messages.scrollTop = messages.scrollHeight));
  }
}
