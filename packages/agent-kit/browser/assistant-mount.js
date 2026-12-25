// Shared assistant mount for every CareRoute site.
//
// Adapted from the agentify-website skill's templates/site.js (Apache-2.0, Cognizant AI
// Lab). It is copied into each app's public/kit/ folder by scripts/sync-runtime.mjs, so
// each site serves it from its own origin. Each site's public/site.js calls
// mountAssistant() with its own greeting, dialog words and review details.
//
// Differences from the template:
// - configuration is passed in, so four sites share one implementation;
// - reviewDetails may be async, because our read-only checks ask the site's server;
// - it brings back the visitor's last conversation (chat-history.js);
// - it emits "careroute:assistant-ready" so the accessibility layer can attach.

/**
 * Boots the browser runtime in the page's assistant section and replaces the runtime's
 * confirmation dialog with one written for the visitor.
 */
export class AssistantMount {
  /**
   * @param {object} config - The site's assistant configuration.
   * @param {string} config.siteBase - The folder that holds agent-manifest.json.
   * @param {string} config.greeting - First chat message once the visitor has a key.
   * @param {Record<string, {title: string, sentence: string, confirm: string, decline: string}>} config.dialogs
   *   - The dialog words for each irreversible action of this page.
   * @param {(action: string, args: object) => Promise<object>} [config.reviewDetails]
   *   - Readable details for an irreversible action, or {refusal: reason}.
   */
  constructor(config) {
    this.config = config;
    this.engine = null;
    this.defaultReview = null;
    this.defaultConsent = null;
  }

  /**
   * Boot the runtime and report the result in the status line.
   *
   * @returns {Promise<object|null>} The runtime engine, or null when boot failed.
   */
  async start() {
    const status = document.querySelector("#assistant-status");
    const { siteBase } = this.config;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import(new URL("runtime/index.js", siteBase).href);
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      this.engine = booted.engine;
      this.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = (items) => this.review(items);
      this.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = (info) => this.consent(info);
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "The assistant needs your AI provider key. Add it in AI model settings below."
          : "Assistant connected to this page.";
      }
      if (!needsKey) {
        this.greet();
      }
      await AssistantMount.bringBackChat(booted.engine, needsKey);
      // Let the accessibility layer (voice, large text) attach to the live chat.
      window.dispatchEvent(new CustomEvent("careroute:assistant-ready", { detail: { engine: booted.engine } }));
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      if (status) {
        status.textContent = "The assistant could not load. You can still use the page directly.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. Same test as the
   * runtime's "API key required" badge in runtime/ui.js.
   *
   * @param {object} engine - The runtime engine.
   * @returns {boolean} True when the site uses a real model, does not pay, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Show the visitor's last conversation and keep the new one. The assistant works
   * without it, so a failure is only reported.
   *
   * @param {object} engine - The runtime engine.
   * @param {boolean} needsKey - True while the visitor has no AI key.
   */
  static async bringBackChat(engine, needsKey) {
    try {
      const [{ ChatHistory }, { ChatStore }] = await Promise.all([import("./chat-history.js"), import("./chat-store.js")]);
      // The visitor's own key is their only account: their chats are kept under it.
      await ChatStore.use(needsKey || engine.publisherFundedLLM || engine.mockLLM ? "" : engine.byokKey);
      new ChatHistory(engine, document.querySelector("#agent-app"), needsKey).start();
    } catch (error) {
      console.error("The conversation will not be kept", error);
    }
  }

  /** Replace the runtime's general first chat message with the site's greeting. */
  greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = this.config.greeting;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. This page's own irreversible
   * actions get this page's dialog; anything else, such as a partner site's action, gets
   * the runtime's own dialog, which names the partner's origin.
   *
   * @param {Array<{action: string, origin: string, effect: string, arguments: object}>} items
   * @returns {Promise<boolean>} True when the visitor confirms.
   * @throws {Error} The site's reason, when its own check refuses the action.
   */
  async review(items) {
    const { dialogs } = this.config;
    const pageOrigin = new URL(document.URL).origin;
    // A chat form that bundles one of our dialog actions with others would skip our
    // check, so nothing runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(dialogs, item.action)) {
          throw new Error(`Nothing ran. "${dialogs[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    let confirmed = false;
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(dialogs, items[0].action)) {
      const content = await this.dialogContent(items[0]);
      if (content.refusal) {
        // The runtime runs nothing and gives the agent this reason.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise((resolve) => AssistantMount.openDialog(content, resolve));
    } else {
      confirmed = await this.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Show the runtime's consent card for a partner site, focus it while it waits, then
   * put focus back in the chat.
   *
   * @param {object} info - The partner's label and host, and the request.
   * @returns {Promise<string>} "allow", "always" or "decline".
   */
  async consent(info) {
    const answer = this.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    window.dispatchEvent(new CustomEvent("careroute:consent-answered", { detail: { decision, info } }));
    return decision;
  }

  /** Name the newest consent card for screen readers and move focus to its title. */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
    window.dispatchEvent(new CustomEvent("careroute:consent-shown", { detail: { title: title.textContent } }));
  }

  /**
   * Work out what the dialog says for one action. Plain data, so tests can check it.
   *
   * @param {{action: string, origin: string, effect: string, arguments: object}} item
   * @returns {Promise<object>} Title, sentence, button labels, details, exact call, refusal.
   */
  async dialogContent(item) {
    let details = {};
    try {
      details = (await this.config.reviewDetails?.(item.action, item.arguments)) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    const { refusal, ...readable } = details;
    return {
      ...this.config.dialogs[item.action],
      details: readable,
      refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, readable details, the
   * exact call under "Technical details", and two buttons named after what they do.
   *
   * @param {object} content - From dialogContent().
   * @param {(confirmed: boolean) => void} resolve - Receives the visitor's choice.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    // Settle exactly once. The buttons settle directly, because some embedded browsers
    // never dispatch the dialog's "close" event; the event still covers Escape.
    let settled = false;
    const settle = (confirmed) => {
      if (settled) {
        return;
      }
      settled = true;
      if (dialog.open) {
        dialog.close(confirmed ? "confirm" : "decline");
      }
      dialog.remove();
      resolve(confirmed);
    };
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", () => settle(true));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", () => settle(false));
    // Escape fires "cancel" and then "close"; neither confirms.
    dialog.addEventListener("cancel", () => settle(false));
    dialog.addEventListener("close", () => settle(dialog.returnValue === "confirm"));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
    // Let the accessibility layer read the question aloud.
    window.dispatchEvent(new CustomEvent("careroute:dialog-opened", { detail: { dialog, content } }));
  }

  /** Put focus back in the chat input when a dialog or card left it on the page body. */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

/**
 * Create and start the assistant for this page.
 *
 * @param {object} config - See the AssistantMount constructor.
 * @returns {Promise<AssistantMount>} The started mount (its engine is null if boot failed).
 */
export async function mountAssistant(config) {
  const mount = new AssistantMount(config);
  await mount.start();
  return mount;
}
