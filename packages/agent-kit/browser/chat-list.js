// The bar on top of the chat, as in other AI chats: "Chats" opens every chat kept in this
// browser, then the open chat's title, "New chat", and a bin that deletes the open chat.
// The list takes the place of the messages, with a bin on each chat. chat-history.js does
// the work.

import { ChatStore } from "./chat-store.js";

/**
 * Create an element with a class and text.
 *
 * @param {string} tag
 * @param {string} className
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** The drawing inside each icon, on a 24 × 24 grid. */
const ICONS = {
  chats: "M4 6h16M4 12h16M4 18h10",
  add: "M12 5v14M5 12h14",
  bin: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
};

/**
 * An icon that screen readers skip.
 *
 * @param {keyof typeof ICONS} name
 * @returns {SVGElement}
 */
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/** Shows the bar and the kept chats. */

export class ChatList {
  /**
   * @param {HTMLElement} messages - #ns-msgs, which the list covers while it is open.
   * @param {HTMLButtonElement} newChat - The runtime's "New chat" button.
   * @param {{current: () => string, open: (id: string) => void, remove: (id: string) => void, clear: () => void}} actions
   *   - What the list can do. `current` is the open chat's id.
   */
  constructor(messages, newChat, actions) {
    this.messages = messages;
    this.newChat = newChat;
    this.actions = actions;
    this.scroll = 0;
  }

  /** Add the bar and the closed list. */
  mount() {
    this.button = make("button", "chats-button", "Chats");
    this.button.id = "ns-chats";
    this.button.type = "button";
    this.button.prepend(icon("chats"));
    this.button.setAttribute("aria-controls", "chat-list");
    this.button.addEventListener("click", () => this.toggle(this.panel.hidden));

    this.title = make("p", "chat-bar-title");
    this.newChat.prepend(icon("add"));
    this.newChat.title = "Start another chat. This one stays under Chats.";
    this.bin = this.binButton("Delete this chat", () => this.remove(this.actions.current()));

    this.bar = make("div", "chat-bar");
    this.bar.setAttribute("role", "group");
    this.bar.setAttribute("aria-label", "Chat");
    // The runtime's own "New chat" button moves here from beside the message box.
    this.bar.append(this.button, this.title, this.newChat, this.bin);

    // Says out loud, for screen readers, what a press just did.
    this.status = make("p", "visually-hidden");
    this.status.setAttribute("role", "status");

    this.panel = make("section", "chat-list");
    this.panel.id = "chat-list";
    this.panel.setAttribute("aria-label", "Your chats");
    this.panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        this.toggle(false);
        this.button.focus();
      }
    });
    this.messages.before(this.bar, this.status, this.panel);

    // The runtime locks "New chat" while the assistant works; changing chat waits too.
    const lock = () => {
      this.button.disabled = this.newChat.disabled;
      this.bin.disabled = this.newChat.disabled;
      if (this.newChat.disabled) {
        this.toggle(false);
      }
    };
    new MutationObserver(lock).observe(this.newChat, { attributes: true, attributeFilter: ["disabled"] });
    this.toggle(false);
    this.refresh();
  }

  /** Show the open chat's title, and only the buttons that have something to act on. */
  refresh() {
    const chats = ChatStore.list();
    const current = chats.find((chat) => chat.id === this.actions.current());
    this.button.hidden = chats.length === 0;
    this.bin.hidden = !current;
    this.title.textContent = current?.title ?? "New chat";
  }

  /**
   * Delete one chat. Deleting the open one starts a new chat.
   *
   * @param {string} id
   */
  remove(id) {
    const isCurrent = id === this.actions.current();
    this.actions.remove(id);
    if (isCurrent) {
      this.newChat.click();
    } else {
      this.refresh();
      this.draw();
      this.panel.querySelector(".chat-open")?.focus();
    }
    this.announce("Chat deleted.");
  }

  /**
   * Tell the visitor what was done, in voice mode and to screen readers.
   *
   * @param {string} text
   */
  announce(text) {
    this.status.textContent = "";
    // A status is read when it changes, so the same words twice need a gap.
    setTimeout(() => (this.status.textContent = text), 50);
    ChatList.speak(text);
  }

  /**
   * Open or close the list.
   *
   * @param {boolean} open
   */
  toggle(open) {
    if (open) {
      this.scroll = this.messages.scrollTop;
      this.draw();
    }
    const wasOpen = !this.panel.hidden;
    this.panel.hidden = !open;
    this.messages.hidden = open;
    this.button.setAttribute("aria-expanded", String(open));
    if (open) {
      this.panel.querySelector(".chat-open")?.focus({ preventScroll: true });
    } else if (wasOpen) {
      this.messages.scrollTop = this.scroll;
    }
  }

  /** Draw every chat. */
  draw() {
    const chats = ChatStore.list();
    const list = make("ul", "chat-items");
    for (const chat of chats) {
      list.append(this.row(chat));
    }
    const clear = make("div", "chat-clear");
    const all = make("button", "chat-delete", "Delete all chats");
    all.type = "button";
    all.addEventListener("focus", () => ChatList.speak("Delete all chats"));
    all.addEventListener("click", () =>
      this.askFirst(clear, all, "Delete all your chats? Your bookings stay.", () => {
        this.actions.clear();
        this.newChat.click();
        this.announce("All chats deleted.");
      }),
    );
    clear.append(all);
    this.panel.replaceChildren(make("h3", "", "Your chats"), make("p", "chat-list-note", ChatStore.lasts
      ? "Kept only in this browser, under your own AI key, for 30 days."
      : "Only you see these, and only until you close this tab. Connect your own AI key to keep your chats."), list, clear);
  }

  /**
   * One chat: its title and date, and its delete button.
   *
   * @param {import("./chat-store.js").Chat} chat
   * @returns {HTMLElement}
   */
  row(chat) {
    const row = make("li", "chat-item");
    const open = make("button", "chat-open");
    open.type = "button";
    const isCurrent = chat.id === this.actions.current();
    const when = `${ChatList.dateLabel(chat.savedAt)}${isCurrent ? " · open now" : ""}`;
    open.append(make("span", "chat-title", chat.title), make("small", "", when));
    if (isCurrent) {
      open.setAttribute("aria-current", "true");
    }
    open.addEventListener("focus", () => ChatList.speak(`${chat.title}. ${when}`));
    open.addEventListener("click", () => {
      this.toggle(false);
      this.actions.open(chat.id);
    });
    const remove = this.binButton(`Delete the chat: ${chat.title}`, () => this.remove(chat.id));
    row.append(open, remove);
    return row;
  }

  /**
   * A bin that asks before it deletes.
   *
   * @param {string} name - Its full name, for screen readers and voice mode.
   * @param {() => void} onDelete
   * @returns {HTMLButtonElement}
   */
  binButton(name, onDelete) {
    const button = make("button", "chat-bin");
    button.type = "button";
    button.title = "Delete this chat";
    button.setAttribute("aria-label", name);
    button.append(icon("bin"));
    button.addEventListener("focus", () => ChatList.speak(name));
    button.addEventListener("click", () => this.askFirst(button.parentElement, button, "Delete this chat? Your bookings stay.", onDelete));
    return button;
  }

  /**
   * Put a question with Cancel and Delete in place of a row's contents. The keyboard starts
   * on Cancel, so one slip deletes nothing.
   *
   * @param {HTMLElement} row - What the question covers until it is answered.
   * @param {HTMLButtonElement} asker - The button that asked, which gets the keyboard back.
   * @param {string} question
   * @param {() => void} onDelete
   */
  askFirst(row, asker, question, onDelete) {
    const box = make("div", "chat-ask");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", question);
    const cancel = make("button", "chat-ask-cancel", "Cancel");
    const confirm = make("button", "chat-ask-delete", "Delete");
    cancel.type = "button";
    confirm.type = "button";
    const close = () => {
      box.remove();
      delete row.dataset.asking;
    };
    const stop = () => {
      close();
      asker.focus();
    };
    cancel.addEventListener("click", stop);
    confirm.addEventListener("click", () => {
      close();
      onDelete();
    });
    confirm.addEventListener("focus", () => ChatList.speak("Delete"));
    box.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        stop();
      }
    });
    box.append(make("p", "", question), cancel, confirm);
    row.dataset.asking = "true";
    row.append(box);
    cancel.focus();
    ChatList.speak(`${question} You are on Cancel. Press Tab for Delete.`);
  }

  /**
   * Ask voice mode to read something. Silent when reading aloud is off.
   *
   * @param {string} text
   */
  static speak(text) {
    window.dispatchEvent(new CustomEvent("careroute:say", { detail: { text } }));
  }

  /**
   * When a chat was last used: "Today, 3:40 PM", "Yesterday, 9:05 AM" or "Dec 19, 9:05 AM".
   *
   * @param {number} time - In milliseconds.
   * @param {Date} [now]
   * @returns {string}
   */
  static dateLabel(time, now = new Date()) {
    const date = new Date(time);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const hour = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const names = { [now.toDateString()]: "Today", [yesterday.toDateString()]: "Yesterday" };
    const day = names[date.toDateString()] ?? date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${day}, ${hour}`;
  }
}
