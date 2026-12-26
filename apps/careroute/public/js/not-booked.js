// "Your ride is not booked yet": the page's own warning, with a button to book it.
//
// The page notes which parts the visitor asked for (errand-needs.js). When the assistant
// moves on or says it is done, and no service has booked one of them, this card says so.
// The same parts are listed under My errand until they are booked. The model writes none
// of it and cannot remove it.

import { PART_WORDS } from "./errand-needs.js";

/** Hears the visitor's requests and warns about the parts that are missing. */
export class NotBooked {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat in it.
   * @param {import("./careroute-page.js").CarePage} page - The page object.
   */
  constructor(root, page) {
    this.messages = root.querySelector("#ns-msgs");
    this.input = root.querySelector("#ns-input");
    this.send = root.querySelector("#ns-send");
    this.root = root;
    this.page = page;
    /** The live card. @type {HTMLElement | null} */
    this.card = null;
    this.roles = [];
  }

  /** Read each new message of the visitor, and close the card once its parts are booked. */
  watch() {
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (node instanceof HTMLElement && node.matches(".ns-msg.user") && node.dataset.restored === undefined) {
          this.page.hearRequest(node.textContent || "");
        }
      }
    }).observe(this.messages, { childList: true });
    this.page.subscribe(() => {
      const missing = this.page.missing();
      const left = this.roles.filter((role) => missing.includes(role));
      if (this.card && left.length < this.roles.length) {
        this.close();
        // Not while the assistant works: its next message is checked again.
        if (left.length && !this.busy()) this.warn(left);
      }
    });
  }

  /** Whether the assistant is answering now. */
  busy() {
    return Boolean(this.root.querySelector('.ns-inputbar[data-turn-active="true"]'));
  }

  /**
   * Send a request as if the visitor had typed it. While the assistant is busy it waits in
   * the message box, and so does anything the visitor is already writing.
   *
   * @param {string} text
   */
  ask(text) {
    this.root.scrollIntoView({ block: "center" });
    if (this.busy() || this.input.value.trim()) {
      if (!this.input.value.trim()) this.input.value = text;
      this.input.focus({ preventScroll: true });
      return;
    }
    this.input.value = text;
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    this.send.click();
  }

  /**
   * Show what is not booked, in place of an older card.
   *
   * @param {string[]} roles
   */
  warn(roles) {
    this.close();
    const words = roles.map((role) => PART_WORDS[role]).filter(Boolean);
    const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const card = make("div", "ns-widget not-booked", "");
    card.setAttribute("role", "alert");
    const names = words.map(({ your }, index) => (index ? your[0].toLowerCase() + your.slice(1) : your));
    const title = `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are` : `${names[0]} is`} not booked yet`;
    const choices = make("div", "ns-w-choices", "");
    const button = (label, act) => {
      const choice = make("button", "ns-w-choice", "");
      choice.type = "button";
      choice.append(make("span", "ns-w-ctitle", label));
      choice.addEventListener("click", act);
      choices.append(choice);
    };
    words.forEach(({ book, ask }) => button(book, () => (this.close(), this.ask(ask))));
    button(words.length > 1 ? "I don't need them" : "I don't need it", () => {
      this.close();
      roles.forEach((role) => this.page.dropWant(role));
    });
    card.append(make("div", "ns-w-head", title), make("div", "ns-w-desc", "No service has confirmed this."), choices);
    this.card = card;
    this.roles = roles;
    this.messages.append(card);
    requestAnimationFrame(() => (this.messages.scrollTop = this.messages.scrollHeight));
  }

  /** Take the card away: its parts are booked, not needed, or being asked for again. */
  close() {
    this.card?.remove();
    this.card = null;
    this.roles = [];
  }
}
