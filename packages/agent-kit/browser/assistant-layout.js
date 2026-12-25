// The assistant panel's layout, shared by CareRoute and its partner sites.
//
// Cognizant's runtime draws the chat, its settings and its badges, and we never edit it.
// Once it has drawn them, this module moves its own elements (with their listeners) into a
// calmer layout and shortens the words around them. assistant-panel.css does the rest.
//
// - Without an AI key, a small "Connect an AI model" card sits inside the chat.
// - On a partner site (`examples` given) the panel is small: example questions to tap, and
//   the card stays folded behind one "Connect an AI model" button until it is wanted.
// - With a key, the settings fold into one line under the chat, with a Disconnect button.

import { deleteByokProfile, loadByokStore, saveTabByokSetup, selectByokProfile } from "../runtime/byok.js";

/** What the one-click sign-in offers, shown under its button's name. */
const OTARI_NOTE = "You choose the spending limit";

/** The settings' line once a model is connected: it says what can be done there. */
const SETTINGS_LABEL = "AI model settings: change or disconnect";

/** The start of the runtime's long setup message, which the card replaces. */
const SETUP_MESSAGE = "To start, ";

/** Where a question asked before connecting waits, in this tab only, until there is a key. */
const WAITING_QUESTION = "careroute.waiting-question";

/**
 * Create an element with a class and text.
 *
 * @param {string} tag - The element's name.
 * @param {string} className - Its class.
 * @param {string} [text] - Its text.
 * @returns {HTMLElement}
 */
function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Arranges the assistant panel once. */
export class AssistantLayout {
  /**
   * @param {HTMLElement} root - #agent-app, already filled by the runtime.
   * @param {boolean} needsKey - True while the visitor has no AI key.
   * @param {string} [key] - The visitor's AI key in use, if any.
   * @param {string} [welcome] - The first chat message while there is no key.
   * @param {string[]} [examples] - Questions to tap. Giving them makes the panel small.
   */
  constructor(root, needsKey, key = "", welcome = "", examples = []) {
    this.examples = examples;
    this.root = root;
    this.needsKey = needsKey;
    this.key = key;
    this.welcome = welcome;
  }

  /** Arrange every part. A part the runtime no longer draws is left out. */
  arrange() {
    this.root.dataset.needsKey = String(this.needsKey);
    this.arrangeInput();
    this.arrangeSettings();
    if (this.needsKey) {
      this.showConnectCard();
    } else if (this.key) {
      this.showDisconnect();
    }
    if (this.examples.length) {
      this.showExamples();
    }
    this.arrangeFooter();
  }

  /**
   * Put the example questions beside the chat, under what the assistant is for.
   * Without a key, a question opens the connect card and waits in the message box.
   */
  showExamples() {
    const input = this.root.querySelector("#ns-input");
    const send = this.root.querySelector("#ns-send");
    const settings = this.root.querySelector(".ns-settings");
    if (!input || !send) {
      return;
    }
    const list = make("div", "examples");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Example questions");
    const ask = () => {
      const question = input.value.trim();
      if (this.needsKey && question && settings) {
        sessionStorage.setItem(WAITING_QUESTION, question);
        settings.open = true;
        settings.querySelector("summary").focus();
      }
    };
    for (const example of this.examples) {
      const button = make("button", "example", example);
      button.type = "button";
      button.addEventListener("click", () => {
        input.value = example;
        if (this.needsKey) {
          ask();
        } else {
          send.click();
        }
      });
      list.append(button);
    }
    document.querySelector("#assistant-status")?.before(list);

    // The runtime would answer a question without a key with a long setup message.
    const stop = (event) => {
      if (event.type === "keydown" && event.key !== "Enter") {
        return;
      }
      if (this.needsKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      ask();
    };
    const bar = send.parentElement;
    bar.addEventListener("click", (event) => send.contains(event.target) && stop(event), true);
    bar.addEventListener("keydown", (event) => event.target === input && stop(event), true);

    const waiting = sessionStorage.getItem(WAITING_QUESTION);
    if (waiting && !this.needsKey) {
      sessionStorage.removeItem(WAITING_QUESTION);
      input.value = waiting;
    }
  }

  /** Keep Send beside the message box; the voice buttons go on the line below. */
  arrangeInput() {
    const input = this.root.querySelector("#ns-input");
    const send = this.root.querySelector("#ns-send");
    if (input && send) {
      input.after(send);
    }
  }

  /** Shorten the settings: the rare choices go under "More options". */
  arrangeSettings() {
    const body = this.root.querySelector(".ns-settings-body");
    const key = body?.querySelector("#ns-key");
    const start = body?.querySelector(".ns-start-actions");
    const apply = body?.querySelector("#ns-apply");
    if (!key || !start || !apply) {
      return;
    }

    // Otari's one-click sign-in comes first. The panel does not offer the runtime's other
    // one, OpenRouter: its button goes away with the row it sits in.
    const choices = make("div", "connect-choices");
    const otari = body.querySelector("#ns-connect-otari");
    if (otari) {
      otari.append(make("small", "", OTARI_NOTE));
      choices.append(otari);
    }
    // An Otari account belongs to one region, and Europe's signs in on its own host.
    const otariEurope = body.querySelector("#ns-connect-otari-eu");
    if (otariEurope) {
      choices.append(otariEurope);
    }
    const keyLabel = key.closest("label");
    const keyRow = make("div", "key-row");
    keyRow.append(keyLabel, apply);
    body.querySelector(".ns-in-use").after(choices, make("p", "connect-or", choices.childElementCount ? "or use your own key" : "Use your own key"), keyRow);
    if (!choices.childElementCount) {
      choices.remove();
    }
    start.remove();

    // The providers become one line of links.
    const providers = body.querySelector(".ns-key-providers");
    const help = body.querySelector(".ns-key-help");
    if (help && providers) {
      providers.prepend(make("span", "", "Get a key:"));
      const explain = help.querySelector(":scope > a");
      help.replaceChildren(providers);
      if (explain) {
        explain.firstChild.textContent = "What is a key? ";
        help.append(explain);
      }
      keyRow.after(help);
    }

    const advanced = body.querySelector(".ns-settings-advanced");
    const saved = body.querySelector("#ns-profile")?.closest("label");
    if (advanced && saved) {
      advanced.querySelector("summary").textContent = "More options";
      advanced.querySelector(".ns-settings-advanced-body").prepend(saved);
    }

    // These sentences describe the sign-ins; Otari's button now carries its own note.
    for (const hint of body.querySelectorAll(":scope > .ns-hint:not([id])")) {
      hint.remove();
    }
    this.watchHint(body.querySelector("#ns-profile-hint"));
  }

  /**
   * Show the settings' message line only when it says something new: an error or progress,
   * not the setup instructions that the card already gives.
   *
   * @param {HTMLElement | null} hint - The runtime's message line.
   */
  watchHint(hint) {
    if (!hint) {
      return;
    }
    hint.setAttribute("role", "status");
    const update = () => {
      const text = hint.textContent.trim();
      const hidden = text === "" || text.startsWith(SETUP_MESSAGE);
      if (hint.hidden !== hidden) {
        hint.hidden = hidden;
      }
    };
    new MutationObserver(update).observe(hint, { childList: true, characterData: true, subtree: true });
    update();
  }

  /** Put the settings inside the chat, as the first thing to do. */
  showConnectCard() {
    const settings = this.root.querySelector(".ns-settings");
    const messages = this.root.querySelector("#ns-msgs");
    const body = settings?.querySelector(".ns-settings-body");
    if (!settings || !messages || !body) {
      return;
    }
    const head = make("div", "connect-head");
    head.append(make("h3", "", "Connect an AI model"), make("p", "", "Sign in with Otari to start. Your key stays in this browser."));
    body.prepend(head);
    const small = this.examples.length > 0;
    settings.open = !small;
    if (small) {
      settings.querySelector("summary").textContent = "Connect an AI model to start";
    }
    messages.after(settings);
    const status = document.querySelector("#assistant-status");
    if (status) {
      status.textContent = "Connect an AI model to start.";
    }
    const welcome = messages.querySelector(".ns-msg.bot");
    if (welcome && this.welcome) {
      welcome.textContent = this.welcome;
    }
  }

  /** With a model connected, put Disconnect beside the line that names it. */
  showDisconnect() {
    const settings = this.root.querySelector(".ns-settings");
    const inUse = settings?.querySelector(".ns-in-use");
    if (!inUse) {
      return;
    }
    settings.querySelector("summary").textContent = SETTINGS_LABEL;
    const button = make("button", "disconnect", "Disconnect");
    button.type = "button";
    button.addEventListener("click", () => {
      AssistantLayout.forgetKey(this.key);
      // The runtime reads the key only when it starts, and then shows the connect card.
      location.reload();
    });
    const row = make("div", "in-use-row");
    inUse.before(row);
    row.append(inUse, button);
  }

  /**
   * Remove a key from this browser: its saved setups and this tab's own copy. No other
   * saved setup takes its place, so the visitor chooses what to connect next.
   *
   * @param {string} key - The key to forget.
   */
  static forgetKey(key) {
    for (const profile of loadByokStore().profiles) {
      if (profile.key === key) {
        deleteByokProfile(profile.id);
      }
    }
    selectByokProfile("");
    saveTabByokSetup(null);
  }

  /** The model's badge and the developer switch are for experts: one quiet last line. */
  arrangeFooter() {
    const header = this.root.querySelector(".ns-header");
    const slot = this.root.querySelector('[data-ns-slot="settings"]');
    if (header && slot) {
      slot.append(header);
    }
    // The developer view is long. Closing it brings the visitor back to the assistant's top.
    // The runtime's own listener ran first, so data-dev already says what the click did.
    this.root.querySelector("#ns-devtoggle")?.addEventListener("click", () => {
      if (this.root.dataset.dev === "true") {
        return;
      }
      const heading = document.querySelector("#assistant-heading");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      document.querySelector("#assistant")?.scrollIntoView({ block: "start" });
    });
  }
}
