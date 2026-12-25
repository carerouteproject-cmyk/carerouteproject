// Where the visitor's chats are kept: in this browser, one list per site and per AI key.
// chat-history.js writes the open chat here and chat-list.js shows them all.
//
// Nothing goes to a server, and nobody else can read a chat:
// - with no key of their own (the site pays for the model), a visitor's chats last for this
//   tab's session. The next person on a shared computer finds nothing;
// - with their own key, their chats are kept in this browser under that key, and only shown
//   while it is connected. Another key has another list.
// The key is the visitor's only account. A chat kept under a key is forgotten 30 days after
// its last message, and only the newest are kept, so the storage never fills up.

/** Where a key's chats are kept: this, then part of the key's SHA-256, never the key. */
const KEY_PREFIX = "careroute.chats.v3.";

/** Where the chats of a visitor without a key are kept, in this tab's session. */
const SESSION_KEY = "careroute.chats.session";

/** Where every chat was kept before each key had its own. They go to the key connected then. */
const SHARED_KEY = "careroute.chats.v2";

/** Where the only chat was kept before there was a list. It becomes the list's first one. */
const OLD_KEY = "careroute.chat.v1";

/** How long a chat is kept after its last message, in milliseconds. */
const KEEP_FOR = 30 * 24 * 60 * 60 * 1000;

/** The most chats kept; the oldest go first. */
const MAX_CHATS = 20;

/** The longest title, in characters. */
const TITLE_LENGTH = 80;

/**
 * One message of a chat. `note` is a warning the page added under it.
 *
 * @typedef {{who: "user" | "bot", text: string, presentation?: object, turnId?: string, note?: string}} Message
 */

/**
 * One chat: what was said, and the memory the model reads.
 *
 * @typedef {{id: string, title: string, savedAt: number, log: Message[], memory: Array<{role: string, content: string}>}} Chat
 */

/** Reads and writes the list of chats. Every call reads it again, so two tabs can share it. */
export class ChatStore {
  /** The list in use: a key's own name, or "" for this tab's session. */
  static owner = "";

  /**
   * Choose whose chats to read and write. Call it once the AI key in use is known.
   *
   * @param {string} key - The visitor's own AI key, or "" when they have none.
   */
  static async use(key) {
    if (!key) {
      ChatStore.owner = "";
      try {
        // Whoever wrote the old shared list has disconnected their key: it is not this person's.
        localStorage.removeItem(SHARED_KEY);
        localStorage.removeItem(OLD_KEY);
      } catch {
        // Storage is blocked, so there is no list.
      }
      return;
    }
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
    ChatStore.owner = KEY_PREFIX + [...digest.slice(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    try {
      const before = localStorage.getItem(SHARED_KEY) ?? JSON.stringify(ChatStore.readOld());
      if (!localStorage.getItem(ChatStore.owner) && JSON.parse(before).chats.length) {
        localStorage.setItem(ChatStore.owner, before);
      }
      localStorage.removeItem(SHARED_KEY);
      localStorage.removeItem(OLD_KEY);
    } catch {
      // Storage is blocked, or the old list is malformed: start with an empty one.
    }
  }

  /** Whether the chats are kept after this tab closes. */
  static get lasts() {
    return ChatStore.owner !== "";
  }

  /** The browser storage and the name of the list in use. */
  static place() {
    return ChatStore.lasts ? { storage: localStorage, name: ChatStore.owner } : { storage: sessionStorage, name: SESSION_KEY };
  }

  /**
   * Every chat that is still kept, the newest first.
   *
   * @returns {Chat[]}
   */
  static list() {
    return ChatStore.read().chats;
  }

  /**
   * The chat that was open when the page closed, if any.
   *
   * @returns {Chat | null}
   */
  static openChat() {
    const { open, chats } = ChatStore.read();
    return chats.find((chat) => chat.id === open) ?? null;
  }

  /**
   * One chat, or null when it was deleted.
   *
   * @param {string} id
   * @returns {Chat | null}
   */
  static get(id) {
    return ChatStore.list().find((chat) => chat.id === id) ?? null;
  }

  /**
   * Save a chat and remember it as the open one.
   *
   * @param {{id: string, log: Message[], memory: object[]}} chat
   */
  static save({ id, log, memory }) {
    const others = ChatStore.list().filter((chat) => chat.id !== id);
    // The title stays the first request, even after old messages are dropped.
    const title = ChatStore.get(id)?.title ?? ChatStore.titleOf(log);
    ChatStore.write(id, [{ id, title, savedAt: Date.now(), log, memory }, ...others]);
  }

  /**
   * Remember which chat is open, so the next visit starts there.
   *
   * @param {string | null} id - Null for a new chat with nothing in it yet.
   */
  static setOpen(id) {
    ChatStore.write(id, ChatStore.list());
  }

  /**
   * Delete one chat.
   *
   * @param {string} id
   */
  static remove(id) {
    const { open, chats } = ChatStore.read();
    ChatStore.write(open === id ? null : open, chats.filter((chat) => chat.id !== id));
  }

  /** Delete every chat. */
  static clear() {
    ChatStore.write(null, []);
  }

  /**
   * A chat's title: the first thing the visitor asked, in one line.
   *
   * @param {Message[]} log
   * @returns {string}
   */
  static titleOf(log) {
    const text = (log.find((message) => message.who === "user")?.text ?? "Chat").replace(/\s+/g, " ").trim();
    return text.length > TITLE_LENGTH ? `${text.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : text;
  }

  /**
   * Read the list, leaving out old and malformed chats.
   *
   * @returns {{open: string | null, chats: Chat[]}}
   */
  static read() {
    try {
      const { storage, name } = ChatStore.place();
      const saved = JSON.parse(storage.getItem(name) ?? "null") ?? { open: null, chats: [] };
      const chats = saved.chats.map(ChatStore.clean).filter((chat) => chat !== null);
      return { open: saved.open ?? null, chats: chats.sort((a, b) => b.savedAt - a.savedAt) };
    } catch {
      return { open: null, chats: [] };
    }
  }

  /** The single chat saved before there was a list, as a list. */
  static readOld() {
    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? "null");
    return old ? { open: "first", chats: [{ ...old, id: "first" }] } : { open: null, chats: [] };
  }

  /**
   * Check a saved chat's shape and age.
   *
   * @param {any} chat
   * @returns {Chat | null}
   */
  static clean(chat) {
    if (typeof chat?.id !== "string" || !(Date.now() - chat.savedAt < KEEP_FOR) || !Array.isArray(chat.log) || !Array.isArray(chat.memory)) {
      return null;
    }
    const log = chat.log.filter((item) => (item?.who === "user" || item?.who === "bot") && typeof item.text === "string");
    const memory = chat.memory.filter((turn) => (turn?.role === "user" || turn?.role === "assistant") && typeof turn.content === "string");
    const title = typeof chat.title === "string" ? chat.title : ChatStore.titleOf(log);
    return log.length ? { id: chat.id, title, savedAt: chat.savedAt, log, memory } : null;
  }

  /**
   * Write the list. When the storage is full, the oldest chats make room.
   *
   * @param {string | null} open
   * @param {Chat[]} chats - The newest first.
   */
  static write(open, chats) {
    const kept = chats.slice(0, MAX_CHATS);
    for (;;) {
      try {
        const { storage, name } = ChatStore.place();
        storage.setItem(name, JSON.stringify({ open, chats: kept }));
        return;
      } catch {
        if (kept.length <= 1) {
          // Storage is blocked: the chat works, and lasts for this visit.
          return;
        }
        kept.pop();
      }
    }
  }
}
