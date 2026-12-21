// The "Chats" button beside "New chat", and the list it opens in place of the messages:
// every chat kept in this browser, to open again or delete. chat-history.js does the work.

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

/** Shows the kept chats. */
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

  /** Add the button and the closed list. */
  mount() {
    this.button = make("button", "chats-button", "Chats");
    this.button.id = "ns-chats";
    this.button.type = "button";
    this.button.setAttribute("aria-controls", "chat-list");
    this.button.addEventListener("click", () => this.toggle(this.panel.hidden));
    this.newChat.before(this.button);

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
    this.messages.before(this.panel);

    // The runtime locks "New chat" while the assistant works; changing chat waits too.
    const lock = () => {
      this.button.disabled = this.newChat.disabled;
      if (this.newChat.disabled) {
        this.toggle(false);
      }
    };
    new MutationObserver(lock).observe(this.newChat, { attributes: true, attributeFilter: ["disabled"] });
    this.toggle(false);
    this.refresh();
  }

  /** Show the button only when there is something in the list. */
  refresh() {
    this.button.hidden = ChatStore.list().length === 0;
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
    const clear = this.deleteButton("Delete all chats", "Delete all chats", () => {
      this.actions.clear();
      this.newChat.click();
    });
    this.panel.replaceChildren(make("h3", "", "Your chats"), make("p", "chat-list-note", "Kept only in this browser, for 30 days."), list, clear);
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
    const remove = this.deleteButton("Delete", `Delete the chat: ${chat.title}`, () => {
      this.actions.remove(chat.id);
      if (isCurrent) {
        this.newChat.click();
        return;
      }
      this.draw();
      this.panel.querySelector(".chat-open")?.focus();
    });
    row.append(open, remove);
    return row;
  }

  /**
   * A button that deletes on its second press, so one slip loses nothing.
   *
   * @param {string} label - What it shows first.
   * @param {string} name - Its full name, for screen readers and voice mode.
   * @param {() => void} onDelete
   * @returns {HTMLElement}
   */
  deleteButton(label, name, onDelete) {
    const button = make("button", "chat-delete", label);
    button.type = "button";
    const reset = () => {
      delete button.dataset.sure;
      button.textContent = label;
      button.setAttribute("aria-label", name);
    };
    reset();
    button.addEventListener("focus", () => ChatList.speak(name));
    button.addEventListener("blur", reset);
    button.addEventListener("click", () => {
      if (button.dataset.sure) {
        onDelete();
        return;
      }
      button.dataset.sure = "true";
      button.textContent = "Yes, delete";
      button.setAttribute("aria-label", `Yes, delete. ${name}`);
      ChatList.speak("Press again to delete.");
    });
    return button;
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
