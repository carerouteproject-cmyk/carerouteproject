// Keeps the visitor's conversation in their own browser, so closing the page by accident
// does not lose it. Shared by every site through assistant-mount.js.
//
// Cognizant's runtime forgets the chat when the page closes, and we never edit it. This
// module wraps the engine's turns to write down what was said, and on the next visit draws
// it again and gives the assistant its memory back.
//
// - Nothing goes to a server. Each site keeps only its own chat, in its own localStorage.
// - "New chat" deletes it, and it is forgotten a week after the last message.
// - Private notes (the runtime's sly_data, such as a partner's private fields) are never
//   written down, as the runtime promises. Approvals to contact a site are asked again.

import { renderMarkdown } from "../runtime/cruse-render.js";
import { actionBindings } from "../runtime/actions.js";
import { renderPresentation } from "../runtime/ui.js";

/** Where the conversation is kept. */
const STORAGE_KEY = "careroute.chat.v1";

/** How long a conversation is kept after its last message, in milliseconds. */
const KEEP_FOR = 7 * 24 * 60 * 60 * 1000;

/** The most messages kept; older ones are dropped first. */
const MAX_MESSAGES = 60;

/** What the chat says under a conversation that came back. */
const WELCOME_BACK = "Welcome back. Your last conversation is still here: carry on below, or press New chat to start again.";

/** What it says when the page closed while the assistant was still working. */
const INTERRUPTED =
  "Welcome back. The page closed before I finished answering your last message. It is in the box below: press Send to ask again. If you were booking something, check first whether it went through.";

/**
 * One message of the conversation.
 *
 * @typedef {{who: "user" | "bot", text: string, presentation?: object, turnId?: string}} Message
 */

/** Writes down the conversation and brings it back. */
export class ChatHistory {
  /**
   * @param {object} engine - The runtime engine.
   * @param {HTMLElement} root - #agent-app, already filled by the runtime.
   * @param {boolean} needsKey - True while the visitor has no AI key.
   */
  constructor(engine, root, needsKey) {
    this.engine = engine;
    this.messages = root.querySelector("#ns-msgs");
    this.input = root.querySelector("#ns-input");
    this.send = root.querySelector("#ns-send");
    this.needsKey = needsKey;
    /** @type {Message[]} */
    this.log = [];
  }

  /** Bring the last conversation back, then follow the new one. */
  start() {
    if (!this.messages || !this.input || !this.send) {
      return;
    }
    const saved = ChatHistory.read();
    if (saved) {
      try {
        this.restore(saved);
      } catch (error) {
        // A chat that cannot be drawn must not stop the assistant.
        console.error("Could not bring the last conversation back", error);
        this.log = [];
        this.engine.history = [];
      }
    }
    this.follow();
  }

  // ---------------------------------------------------------------- writing it down

  /** Wrap the engine's turns, its confirmed actions and its "New chat". */
  follow() {
    const { engine } = this;
    const runTurn = engine.runTurn.bind(engine);
    engine.runTurn = async (text, options = {}) => {
      // Written before the answer: if the page closes meanwhile, the question is not lost.
      const log = this.log;
      log.push({ who: "user", text });
      this.save();
      const result = await runTurn(text, options);
      // "New chat" starts another log; a late answer does not belong in it.
      if (log !== this.log) {
        return result;
      }
      for (const added of options._turnControl?.accepted ?? []) {
        log.push({ who: "user", text: added.text });
      }
      log.push({ who: "bot", text: result.text, presentation: result.presentation ?? undefined, turnId: result.turnId });
      this.save();
      return result;
    };

    const submitActions = engine.submitActions.bind(engine);
    engine.submitActions = async (submission) => {
      const receipts = await submitActions(submission);
      this.save();
      return receipts;
    };

    const resetHistory = engine.resetHistory.bind(engine);
    engine.resetHistory = () => {
      resetHistory();
      this.log = [];
      ChatHistory.forget();
    };
  }

  /** Save the messages to show and the memory the assistant reads. */
  save() {
    this.log.splice(0, this.log.length - MAX_MESSAGES);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), log: this.log, memory: this.engine.history }));
    } catch {
      // Storage is full or blocked: the chat works, and lasts for this visit.
    }
  }

  /** Delete the saved conversation. */
  static forget() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // There was nothing to keep it in.
    }
  }

  /**
   * Read the saved conversation, ignoring an old or malformed one.
   *
   * @returns {{log: Message[], memory: Array<{role: string, content: string}>} | null}
   */
  static read() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (!saved || !(Date.now() - saved.savedAt < KEEP_FOR)) {
        ChatHistory.forget();
        return null;
      }
      const log = saved.log.filter((item) => (item.who === "user" || item.who === "bot") && typeof item.text === "string");
      const memory = saved.memory.filter((turn) => (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string");
      return log.length ? { log, memory } : null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- bringing it back

  /**
   * Draw the conversation under the greeting and give the assistant its memory.
   *
   * @param {{log: Message[], memory: object[]}} saved
   */
  restore({ log, memory }) {
    // A question without an answer goes back to the message box instead.
    const unanswered = log.at(-1).who === "user" ? log.pop() : null;
    log.forEach((message, index) => this.draw(message, index === log.length - 1 && !unanswered));
    this.log = log;
    this.engine.history = memory;
    if (unanswered) {
      this.input.value = unanswered.text;
    }
    this.addBubble("bot", unanswered ? INTERRUPTED : WELCOME_BACK);
    // Once the panel has its final layout, show the end of the conversation.
    requestAnimationFrame(() => {
      this.messages.scrollTop = this.messages.scrollHeight;
    });
  }

  /**
   * Draw one message as the runtime does.
   *
   * @param {Message} message
   * @param {boolean} last - Whether its choices can still be answered.
   */
  draw({ who, text, presentation, turnId }, last) {
    if (who === "user") {
      this.addBubble("user", text);
      return;
    }
    const words = ChatHistory.readable(text);
    if (words) {
      renderMarkdown(this.addBubble("bot", ""), words);
    }
    if (!presentation) {
      return;
    }
    const surface = renderPresentation(this.messages, presentation, (answer) => this.answer(answer), turnId);
    if (!surface) {
      return;
    }
    surface.dataset.restored = "";
    // An action proposed before the page closed may already have run, so none is offered twice.
    const acts = presentation.components?.some((component) => component.kind === "action" || actionBindings(component).length > 0);
    if (!last || acts || this.needsKey) {
      for (const control of surface.querySelectorAll("button, input, select, textarea")) {
        control.disabled = true;
      }
      surface.querySelectorAll(".ns-widget").forEach((card) => card.classList.add("done"));
    }
  }

  /**
   * Send the answer to a list or form that came back, as if the visitor had typed it.
   *
   * @param {string} text - The answer in words.
   * @returns {boolean} True when it was sent.
   */
  answer(text) {
    this.input.value = text;
    this.send.click();
    return true;
  }

  /**
   * Add a bubble. "data-restored" tells voice mode not to read the old conversation aloud.
   *
   * @param {"user" | "bot"} who
   * @param {string} text
   * @returns {HTMLElement}
   */
  addBubble(who, text) {
    const bubble = document.createElement("div");
    bubble.className = `ns-msg ${who}`;
    bubble.dataset.restored = "";
    bubble.textContent = text;
    this.messages.append(bubble);
    return bubble;
  }

  /**
   * An answer's words for people, as the runtime shows them: without the code that draws
   * its lists, and without the agents' message format.
   *
   * @param {string} text - The answer as the model wrote it.
   * @returns {string}
   */
  static readable(text) {
    const words = text.replace(/```cruse-ui[\s\S]*?(```|$)/gi, "").trim();
    if (!/"Mode"\s*:/.test(words)) {
      return words;
    }
    try {
      const { Response: response } = JSON.parse(words.slice(words.indexOf("{"), words.lastIndexOf("}") + 1));
      return typeof response === "string" ? response.trim() : "";
    } catch {
      return "";
    }
  }
}
