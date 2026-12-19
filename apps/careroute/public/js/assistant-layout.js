// CareRoute's layout of the assistant panel.
//
// Cognizant's runtime draws the chat, its settings and its badges, and we never edit it.
// Once it has drawn them, this module moves its own elements (with their listeners) into a
// calmer layout and shortens the words around them. globals.css does the rest.
//
// - Without an AI key, a small "Connect an AI model" card sits inside the chat.
// - With a key, the settings fold into one quiet line under the chat.

/** What the one-click sign-in offers, shown under its button's name. */
const OTARI_NOTE = "You choose the spending limit";

/** The start of the runtime's long setup message, which the card replaces. */
const SETUP_MESSAGE = "To start, ";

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
   */
  constructor(root, needsKey) {
    this.root = root;
    this.needsKey = needsKey;
  }

  /** Arrange every part. A part the runtime no longer draws is left out. */
  arrange() {
    this.root.dataset.needsKey = String(this.needsKey);
    this.arrangeInput();
    this.arrangeSettings();
    if (this.needsKey) {
      this.showConnectCard();
    }
    this.arrangeFooter();
  }

  /** Keep Send beside the message box; the voice and "New chat" go on the line below. */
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

    // Otari's one-click sign-in comes first. CareRoute does not offer the runtime's other
    // one, OpenRouter: its button goes away with the row it sits in.
    const choices = make("div", "connect-choices");
    const otari = body.querySelector("#ns-connect-otari");
    if (otari) {
      otari.append(make("small", "", OTARI_NOTE));
      choices.append(otari);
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
    settings.open = true;
    messages.after(settings);
    const status = document.querySelector("#assistant-status");
    if (status) {
      status.textContent = "Connect an AI model to start.";
    }
    const welcome = messages.querySelector(".ns-msg.bot");
    if (welcome) {
      welcome.textContent = "Hi, I'm CareRoute. Tell me what you need and I'll arrange the doctor, the ride and the medicine.";
    }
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
