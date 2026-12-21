// Keeps the visitor's chats in their own browser, so closing the page by accident does not
// lose them and an earlier one can be opened again. Shared by every site through
// assistant-mount.js. chat-store.js keeps them; chat-list.js shows the list.
//
// Cognizant's runtime forgets the chat when the page closes, and we never edit it. This
// module wraps the engine's turns to write down what was said, and on the next visit draws
// it again and gives the assistant its memory back.
//
// - Nothing goes to a server. Each site keeps only its own chats, in its own localStorage.
// - "New chat" starts another one and leaves the last one in the list.
// - Private notes (the runtime's sly_data, such as a partner's private fields) are never
//   written down, as the runtime promises. Approvals to contact a site are asked again.

import { renderMarkdown } from "../runtime/cruse-render.js";
import { actionBindings } from "../runtime/actions.js";
import { renderPresentation } from "../runtime/ui.js";
import { ChatList } from "./chat-list.js";
import { ChatStore } from "./chat-store.js";

/** The most messages kept of each chat; older ones are dropped first. */
const MAX_MESSAGES = 60;

/** What the chat says under a conversation that came back. */
const WELCOME_BACK = "Welcome back. Your last conversation is still here: carry on below, or press New chat to start another.";

/** What it says when the page closed while the assistant was still working. */
const INTERRUPTED =
  "Welcome back. The page closed before I finished answering your last message. It is in the box below: press Send to ask again. If you were booking something, check first whether it went through.";

/** What it says under a chat opened from the list. */
const REOPENED = "This is your earlier chat. Carry on below.";

/** The same, when its last message never got an answer. */
const REOPENED_UNANSWERED =
  "This is your earlier chat. Your last message has no answer yet. It is in the box below: press Send to ask again. If you were booking something, check first whether it went through.";

/**
 * The runtime's own note about a choice list. It writes it in the model's memory, and the
 * model sometimes copies it at the end of an answer.
 */
const MEMORY_NOTE = /\s*CRUSE presentation turn:\s*\w+\s*(?:```cruse-ui[\s\S]*?(?:```|$))?\s*$/;

/** @typedef {import("./chat-store.js").Message} Message */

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
    this.newChat = root.querySelector("#ns-newchat");
    this.needsKey = needsKey;
    this.id = crypto.randomUUID();
    /** @type {Message[]} */
    this.log = [];
    /** The unanswered message put back in the box, if any. */
    this.returned = "";
  }

  /** Bring the last conversation back, then follow the new one. */
  start() {
    if (!this.messages || !this.input || !this.send || !this.newChat) {
      return;
    }
    const saved = ChatStore.openChat();
    if (saved) {
      this.show(saved, { answered: WELCOME_BACK, unanswered: INTERRUPTED });
    }
    this.follow();
    this.list = new ChatList(this.messages, this.newChat, {
      current: () => this.id,
      open: (id) => this.open(id),
      remove: (id) => ChatStore.remove(id),
      clear: () => ChatStore.clear(),
    });
    this.list.mount();
  }

  /**
   * Leave this chat, which is already saved, and open another one from the list.
   *
   * @param {string} id
   */
  open(id) {
    // While the assistant works, its answer belongs to the chat on screen.
    if (id !== this.id && !this.newChat.disabled) {
      const chat = ChatStore.get(id);
      if (chat) {
        // The runtime's own "New chat" empties the screen and the model's memory.
        this.newChat.click();
        this.show(chat, { answered: REOPENED, unanswered: REOPENED_UNANSWERED, aloud: true });
        ChatStore.setOpen(this.id);
        this.list.refresh();
      }
    }
    this.input.focus();
  }

  /**
   * Draw a chat and make it the open one. One that cannot be drawn must not stop the assistant.
   *
   * @param {import("./chat-store.js").Chat} chat
   * @param {{answered: string, unanswered: string, aloud?: boolean}} words - The line under
   *   it, and whether voice mode reads that line.
   */
  show(chat, words) {
    try {
      this.restore(chat, words);
      this.id = chat.id;
    } catch (error) {
      console.error("Could not bring the conversation back", error);
      this.log = [];
      this.engine.history = [];
    }
  }

  // ---------------------------------------------------------------- writing it down

  /**
   * Take a copied memory note out of an answer, and out of the model's memory of it, so
   * the visitor never reads it and the model does not learn to repeat it.
   *
   * @param {{text?: string}} result - The turn's result.
   */
  dropMemoryNote(result) {
    const said = result?.text;
    if (typeof said !== "string" || !MEMORY_NOTE.test(said)) {
      return;
    }
    result.text = said.replace(MEMORY_NOTE, "");
    const last = this.engine.history?.at(-1);
    if (last?.role === "assistant" && last.content.startsWith(said)) {
      last.content = result.text + last.content.slice(said.length);
    }
  }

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
      this.dropMemoryNote(result);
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
      // The chat stays in the list; what comes next is another one.
      this.log = [];
      this.id = crypto.randomUUID();
      ChatStore.setOpen(null);
      if (this.returned && this.input.value === this.returned) {
        this.input.value = "";
      }
      this.returned = "";
      window.dispatchEvent(new CustomEvent("careroute:chat-changed"));
    };
    this.newChat.addEventListener("click", () => {
      this.list.toggle(false);
      this.list.refresh();
      this.input.focus();
    });

    // A warning the page added under an answer comes back with it.
    window.addEventListener("careroute:answer-noted", (event) => {
      const answer = this.log.findLast((message) => message.who === "bot");
      if (answer) {
        answer.note = event.detail.text;
        this.save();
      }
    });
  }

  /** Save the messages to show and the memory the assistant reads. */
  save() {
    this.log.splice(0, this.log.length - MAX_MESSAGES);
    ChatStore.save({ id: this.id, log: this.log, memory: this.engine.history });
    this.list?.refresh();
  }

  // ---------------------------------------------------------------- bringing it back

  /**
   * Draw the conversation under the greeting and give the assistant its memory.
   *
   * @param {{log: Message[], memory: object[]}} saved
   * @param {{answered: string, unanswered: string, aloud?: boolean}} words - See show().
   */
  restore({ log, memory }, words) {
    // A question without an answer goes back to the message box instead.
    const unanswered = log.at(-1).who === "user" ? log.pop() : null;
    log.forEach((message, index) => this.draw(message, index === log.length - 1 && !unanswered));
    this.log = log;
    this.engine.history = memory;
    // Something the visitor is already writing is not replaced.
    if (unanswered && !this.input.value) {
      this.input.value = unanswered.text;
      this.returned = unanswered.text;
    }
    const line = this.addBubble("bot", unanswered ? words.unanswered : words.answered);
    if (words.aloud) {
      delete line.dataset.restored;
    }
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
  draw({ who, text, presentation, turnId, note }, last) {
    if (who === "user") {
      this.addBubble("user", text);
      return;
    }
    const words = ChatHistory.readable(text);
    if (words) {
      renderMarkdown(this.addBubble("bot", ""), words);
    }
    if (note) {
      this.addBubble("bot", note).classList.add("booking-unconfirmed");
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
