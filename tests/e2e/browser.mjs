/**
 * Shared helpers of the browser tests: the installed Chrome, and a scripted stand-in for
 * the AI model, so a whole errand runs the same way every time, with no key and no cost.
 *
 * The sites, their agents and the runtime are the real ones: only the model's HTTP
 * answers are played from a script.
 */
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

/** The four sites, as `npm run dev` serves them. */
export const SITES = {
  careroute: process.env.CAREROUTE_URL ?? "http://careroute.localhost:3000",
  clinic: process.env.CLINIC_URL ?? "http://clinic.localhost:3001",
  rides: process.env.RIDES_URL ?? "http://rides.localhost:3002",
  pharmacy: process.env.PHARMACY_URL ?? "http://pharmacy.localhost:3003",
};

/** A made-up key in OpenAI's shape. It never reaches a provider: every model call is answered here. */
const FAKE_KEY = "sk-proj-careroute-browser-test-000000000000";

/** Open the computer's own Chrome. */
export function openBrowser() {
  const executablePath = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((path) => path && existsSync(path));
  if (!executablePath) throw new Error("Chrome was not found. Set CHROME_PATH.");
  return chromium.launch({ executablePath, headless: !process.env.SHOW_BROWSER });
}

/**
 * One chat completion in the streaming format the runtime reads.
 *
 * @param {{text?: string, calls?: Array<{name: string, args: object}>}} reply
 */
function completion({ text = "", calls = [] }) {
  const chunk = (delta, finish = null) =>
    `data: ${JSON.stringify({ id: "test", object: "chat.completion.chunk", created: 1, model: "scripted", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  const toolCalls = calls.map(({ name, args }, index) => ({
    index,
    id: `call_${Math.random().toString(36).slice(2)}`,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  }));
  const first = calls.length ? { role: "assistant", content: null, tool_calls: toolCalls } : { role: "assistant", content: text };
  return `${chunk(first)}${chunk({}, calls.length ? "tool_calls" : "stop")}data: [DONE]\n\n`;
}

/**
 * Answer every model call from a script.
 *
 * @param {import("playwright-core").BrowserContext} context
 * @param {(request: {system: string, messages: object[], tools: string[], last: object}) => {text?: string, calls?: object[]}} script
 * @returns {Promise<object[]>} Every request the page sent, for assertions.
 */
export async function scriptModel(context, script) {
  const requests = [];
  await context.route(/\/chat\/completions$/, async (route) => {
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    const body = route.request().postDataJSON();
    requests.push(body);
    const messages = body.messages ?? [];
    const reply = script({
      system: messages.filter((message) => message.role === "system").map((message) => JSON.stringify(message.content)).join("\n"),
      messages,
      tools: (body.tools ?? []).map((tool) => tool.function.name),
      last: messages[messages.length - 1],
    });
    await route.fulfill({ status: 200, headers: { ...headers, "Content-Type": "text/event-stream" }, body: completion(reply) });
  });
  await context.route(/\/models$/, (route) =>
    route.fulfill({ json: { object: "list", data: ["gpt-5.5", "alibaba/qwen3.8-flash"].map((id) => ({ id })) }, headers: { "Access-Control-Allow-Origin": "*" } }));
  return requests;
}

/** Type the made-up key in the panel, as a visitor would, and wait for the chat. */
export async function connectModel(page) {
  await page.locator("#ns-input").waitFor({ state: "attached" });
  if (!(await page.locator("#ns-key").isVisible())) {
    await page.evaluate(() => document.querySelectorAll("#agent-app details").forEach((details) => (details.open = true)));
  }
  await page.locator("#ns-key").fill(FAKE_KEY);
  await page.locator("#ns-apply").click();
  // The page reloads with the key in place.
  await page.waitForFunction(() => {
    const text = document.querySelector("#assistant-status")?.textContent ?? "";
    return text !== "" && document.querySelector("#ns-msgs .ns-msg") && document.querySelector(".board button.disconnect");
  }, null, { timeout: 20_000 });
}

/** Send one chat message. */
export async function say(page, text) {
  await page.locator("#ns-input").fill(text);
  await page.locator("#ns-send").click();
}
