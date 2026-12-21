// The care passport's window: when a Riverbend site's assistant asks whether its visitor
// has certain care needs, CareRoute opens this window on its own origin. It reads the
// care profile the visitor keeps in CareRoute (localStorage, never a server), shows the
// answer it would give for each need, and lets the visitor change an answer or keep a
// need private. Only the ticked answers go back, as yes or no: never the rest of the
// profile, and never anything the visitor did not see.
//
// Built on the shared PartnerWindow helpers and stylesheet, so it looks like the
// booking windows and follows the visitor's text size and theme.

import { PartnerWindow } from "/kit/partner-window.js";

/** The care profile CareRoute's page keeps (public/js/careroute-page.js, PROFILE_KEY). */
const PROFILE_KEY = "careroute.profile.v1";

/** The needs a site may ask about: the same ids and words as CareRoute's panel. */
export const PASSPORT_NEEDS = [
  { id: "wheelchair", label: "Uses a wheelchair" },
  { id: "walking-aid", label: "Uses a walker or cane" },
  { id: "low-vision", label: "Low vision" },
  { id: "hard-of-hearing", label: "Hard of hearing" },
  { id: "companion", label: "Travels with a companion" },
  { id: "service-animal", label: "Travels with a service animal" },
];

/** What CareRoute's panel calls the Riverbend sites, for the window's text. */
const SITE_NAMES = {
  "riverbend-clinic.vercel.app": "Riverbend Health Clinic",
  "riverbend-rides.vercel.app": "Riverbend Rides",
  "riverbend-pharmacy.vercel.app": "Riverbend Pharmacy",
  "clinic.localhost:3001": "Riverbend Health Clinic",
  "rides.localhost:3002": "Riverbend Rides",
  "pharmacy.localhost:3003": "Riverbend Pharmacy",
};

/**
 * One care needs check, shown in CareRoute's window.
 */
export class PassportWindow {
  /**
   * @param {string[]} needIds - The needs the site asked about, already validated.
   * @param {string | undefined} callerOrigin - The site the visitor is on, from the bridge.
   */
  constructor(needIds, callerOrigin) {
    this.needs = PASSPORT_NEEDS.filter((need) => needIds.includes(need.id));
    this.host = PartnerWindow.hostOf(callerOrigin);
    this.siteName = SITE_NAMES[this.host] ?? this.host;
    this.saved = PassportWindow.savedNeeds();
    this.done = false;
  }

  /**
   * The needs saved in this browser's care passport, or null when there is none yet.
   *
   * @returns {Set<string> | null}
   */
  static savedNeeds() {
    try {
      const profile = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
      return Array.isArray(profile?.needs) ? new Set(profile.needs.map(String)) : null;
    } catch {
      return null;
    }
  }

  /**
   * Show the window and wait for the visitor.
   *
   * @returns {Promise<object>} The shared answers, or {ok: false, reason}.
   */
  open() {
    return new Promise((resolve) => {
      this.resolve = resolve;
      document.title = "Share your care needs · CareRoute";
      PartnerWindow.applyDisplaySettings();
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = new URL("./passport-window.css", import.meta.url).href;
      document.head.append(sheet);
      this.box = PartnerWindow.element("main", "", "booking-window");
      this.box.append(this.intro(), this.form());
      document.body.append(this.header(), this.box);
      this.formElement.querySelector("input")?.focus();
    });
  }

  /** CareRoute's header, as on its page, with what this window is. */
  header() {
    const header = document.createElement("header");
    const brand = PartnerWindow.element("span", "", "brand");
    const logo = document.createElement("img");
    Object.assign(logo, { src: new URL("./logo.svg", import.meta.url).href, alt: "", width: 32, height: 32 });
    brand.append(logo, PartnerWindow.element("span", "CareRoute"));
    header.append(brand, PartnerWindow.element("span", "Care passport", "secure"));
    return header;
  }

  /** Who asks, and exactly what leaves this window. */
  intro() {
    const intro = PartnerWindow.element("section", "", "intro");
    const heading = PartnerWindow.element("h1", "Share your care ");
    heading.append(PartnerWindow.element("span", "needs?", "highlight"));
    intro.append(
      heading,
      PartnerWindow.element(
        "p",
        `The assistant on ${this.siteName} asks whether you have these needs, so it can arrange the right help. Only the answers you leave ticked go back, as a yes or a no. Nothing else from CareRoute is shared, and nothing is saved here.`,
      ),
    );
    if (!this.saved) {
      intro.append(
        PartnerWindow.element(
          "p",
          "You have no care passport saved in this browser yet, so every answer starts at No. Change any answer before you share it.",
        ),
      );
    }
    return intro;
  }

  /** One row per need: a share box, the need, and its yes or no. */
  form() {
    const form = PartnerWindow.element("form", "", "panel");
    this.formElement = form;
    const group = PartnerWindow.element("fieldset", "", "passport-needs");
    group.append(PartnerWindow.element("legend", `Answers for ${this.siteName}`));
    for (const need of this.needs) {
      const row = PartnerWindow.element("div", "", "passport-need");
      const share = document.createElement("input");
      Object.assign(share, { type: "checkbox", name: `share-${need.id}`, id: `share-${need.id}`, checked: true });
      const label = PartnerWindow.element("label", need.label, "need-label");
      label.htmlFor = share.id;
      const answer = document.createElement("select");
      answer.name = `answer-${need.id}`;
      answer.setAttribute("aria-label", `${need.label}: answer`);
      for (const value of ["yes", "no"]) {
        const option = PartnerWindow.element("option", value === "yes" ? "Yes" : "No");
        option.value = value;
        answer.append(option);
      }
      answer.value = this.saved?.has(need.id) ? "yes" : "no";
      share.addEventListener("change", () => {
        answer.disabled = !share.checked;
      });
      row.append(share, label, answer);
      group.append(row);
    }
    const hint = PartnerWindow.element("p", "Untick a need to keep it private: the site is told only that you did not share it.");
    const shareButton = PartnerWindow.element("button", "Share these answers");
    shareButton.type = "submit";
    const cancelButton = PartnerWindow.element("button", "Don't share", "secondary");
    cancelButton.type = "button";
    const actions = PartnerWindow.element("div", "", "actions");
    actions.append(shareButton, cancelButton);
    form.append(group, hint, actions);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.share();
    });
    cancelButton.addEventListener("click", () => this.decline());
    return form;
  }

  /** Send back the ticked answers only. */
  share() {
    if (this.done) {
      return;
    }
    this.done = true;
    const answers = [];
    const keptPrivate = [];
    for (const need of this.needs) {
      if (this.formElement.elements[`share-${need.id}`].checked) {
        answers.push({ need: need.id, label: need.label, answer: this.formElement.elements[`answer-${need.id}`].value });
      } else {
        keptPrivate.push(need.label);
      }
    }
    this.finish(
      "Shared",
      answers.length
        ? answers.map((item) => `${item.label}: ${item.answer === "yes" ? "Yes" : "No"}.`)
        : ["You kept every answer private."],
    );
    this.resolve({
      ok: true,
      answers,
      keptPrivate,
      note: "The visitor checked these answers in CareRoute's window and chose to share them. Use them only to arrange this visit or trip.",
    });
  }

  /** Share nothing. */
  decline() {
    if (this.done) {
      return;
    }
    this.done = true;
    this.finish("Nothing shared", []);
    this.resolve({ ok: false, reason: "The visitor chose not to share their care needs. Ask them directly if it matters." });
  }

  /**
   * Replace the form with the outcome.
   *
   * @param {string} heading - What happened.
   * @param {string[]} lines - What was shared.
   */
  finish(heading, lines) {
    const box = PartnerWindow.element("section", "", "confirmation");
    box.setAttribute("role", "status");
    box.append(PartnerWindow.element("h2", heading));
    for (const line of [...lines, `This window closes now, and the chat on ${this.siteName} carries on.`]) {
      box.append(PartnerWindow.element("p", line));
    }
    this.box.replaceChildren(box);
  }
}
