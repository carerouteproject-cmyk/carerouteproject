/** Tests of who can see which chats on one browser. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/** A browser storage in memory. */
class Memory {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.get(key) ?? null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}
const chat = (id) => ({ id, log: [{ who: "user", text: `question ${id}` }], memory: [] });

describe("ChatStore", () => {
  let ChatStore;
  beforeEach(async () => {
    vi.stubGlobal("localStorage", new Memory());
    vi.stubGlobal("sessionStorage", new Memory());
    vi.resetModules();
    ({ ChatStore } = await import("../../packages/agent-kit/browser/chat-store.js"));
  });
  const titles = () => ChatStore.list().map(({ title }) => title);

  it("keeps a chat with no key only in this tab's session", async () => {
    await ChatStore.use("");
    ChatStore.save(chat("a"));
    expect(titles()).toEqual(["question a"]);
    expect(localStorage.map.size).toBe(0);
    vi.stubGlobal("sessionStorage", new Memory()); // The tab closed; another person opens one.
    expect(titles()).toEqual([]);
  });

  it("gives each key its own chats, and brings them back with that key", async () => {
    await ChatStore.use("key-of-rosa");
    ChatStore.save(chat("rosa"));
    await ChatStore.use("key-of-luis");
    expect(titles()).toEqual([]);
    ChatStore.save(chat("luis"));
    await ChatStore.use("");
    expect(titles()).toEqual([]);
    await ChatStore.use("key-of-rosa");
    expect(titles()).toEqual(["question rosa"]);
  });

  it("never writes the key itself", async () => {
    await ChatStore.use("sk-very-secret");
    ChatStore.save(chat("a"));
    expect(JSON.stringify([...localStorage.map])).not.toContain("very-secret");
  });

  it("hands the chats from before to the key connected then, and to nobody else", async () => {
    localStorage.setItem("careroute.chats.v2", JSON.stringify({ open: "old", chats: [{ ...chat("old"), title: "old one", savedAt: Date.now() }] }));
    const before = localStorage.getItem("careroute.chats.v2");
    await ChatStore.use("first-key");
    expect(titles()).toEqual(["old one"]);
    await ChatStore.use("second-key");
    expect(titles()).toEqual([]);
    localStorage.setItem("careroute.chats.v2", before);
    await ChatStore.use("");
    await ChatStore.use("third-key");
    expect(titles()).toEqual([]);
  });
});
