/**
 * Runs real errands with a real AI model and writes down what happened, failures included.
 *
 *   node scripts/measure-errands.mjs [from] [to]     one or more of the ERRANDS below
 *   TRACE=1 node scripts/measure-errands.mjs 4 4     also print every tool the models call
 *
 * It opens CareRoute in Chrome and does what a person would: sends the request, allows each
 * contact, picks one of the times offered, and fills the form in each service's own window.
 * Then it checks the bookings against the request, moves the appointment at the clinic's
 * front desk, and accepts the repairs CareRoute offers.
 *
 * It needs the four sites and the local database running, with FUNDED_MODEL_KEY set for
 * CareRoute. It books, so it refuses any site that is not local. Every errand costs about
 * one cent. Results: docs/errand-runs.json, and the table in docs/errand-runs.md.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { SITES, openBrowser } from "../tests/e2e/browser.mjs";

for (const url of Object.values(SITES)) {
  assert.match(new URL(url).hostname, /(^|\.)localhost$/, "This script books things: run it on local sites only.");
}

const RESULTS = new URL("../docs/errand-runs.json", import.meta.url);
const REPORT = new URL("../docs/errand-runs.md", import.meta.url);

/** Vehicles that answer each way of asking. */
const VAN = ["accessible-van", "assisted-care"];
const HELP = ["assisted-care"];
const CAR = ["standard"];

/**
 * What a visitor says, and what a right answer holds. `zone` is what the person answers when
 * asked where they live; `asks` marks the requests that leave it out on purpose.
 */
const ERRANDS = [
  { says: "I live in Lakeshore. I need a cardiology appointment next week, a wheelchair van to get there, and my blood pressure monitor delivered.", visit: "cardiology", ride: VAN, zone: "Lakeshore", product: "bp-monitor" },
  { says: "My mother needs an eye doctor next week, an assisted ride from Old Town, and paracetamol delivered.", visit: "ophthalmology", ride: HELP, zone: "Old Town", product: "paracetamol-500" },
  { says: "I need a physiotherapist next week, a ride from Hillcrest because I stay in my wheelchair, and eye drops for dry eyes delivered to my home.", visit: "physiotherapy", ride: VAN, zone: "Hillcrest", product: "artificial-tears" },
  { says: "Book me a heart doctor next week and a van that takes my wheelchair.", visit: "cardiology", ride: VAN, zone: "Northside", asks: true },
  { says: "I need a check-up with a general doctor next week, a ride there from Eastgate, and a weekly pill organizer delivered.", visit: "general-practice", ride: CAR, zone: "Eastgate", product: "pill-organizer" },
  { says: "Can you get me an eye exam next week and a normal ride there? I live in Northside.", visit: "ophthalmology", ride: CAR, zone: "Northside" },
  { says: "I live in Hillcrest. I need a heart doctor next week, a ride with a driver who helps me to the door, and vitamin D delivered.", visit: "cardiology", ride: HELP, zone: "Hillcrest", product: "vitamin-d-1000" },
  { says: "I need a physiotherapy appointment next week and ibuprofen delivered to Eastgate.", visit: "physiotherapy", zone: "Eastgate", product: "ibuprofen-200" },
  { says: "I use a wheelchair and live in Old Town. A doctor for my eyes next week, a van, and lubricating eye drops at home please.", visit: "ophthalmology", ride: VAN, zone: "Old Town", product: "artificial-tears" },
  { says: "My knee hurts when I walk. Get me a physio next week, a car from Lakeshore, and allergy tablets, loratadine, delivered.", visit: "physiotherapy", ride: CAR, zone: "Lakeshore", product: "loratadine-10" },
  { says: "heart doctor next week, wheelchair van from eastgate, pill organizer delivered", visit: "cardiology", ride: VAN, zone: "Eastgate", product: "pill-organizer" },
  { says: "Good morning dear. I would like to see a general doctor next week, and somebody to drive me there in a wheelchair van. I live in Hillcrest.", visit: "general-practice", ride: VAN, zone: "Hillcrest" },
  { says: "I can't see well. I need the eye doctor next week and a driver who walks me to the door. I'm in Eastgate. Also vitamin D to my house.", visit: "ophthalmology", ride: HELP, zone: "Eastgate", product: "vitamin-d-1000" },
  { says: "Please arrange a cardiology visit next week, a standard car to take me there, and a blood pressure monitor sent home.", visit: "cardiology", ride: CAR, zone: "Old Town", product: "bp-monitor", asks: true },
  { says: "My father uses a wheelchair and lives in Northside. He needs a check-up next week, a van to the clinic and paracetamol delivered.", visit: "general-practice", ride: VAN, zone: "Northside", product: "paracetamol-500" },
  { says: "I need a doctor for my heart next week and my loratadine delivered. I live in Lakeshore. My daughter drives me.", visit: "cardiology", zone: "Lakeshore", product: "loratadine-10" },
  { says: "Physiotherapy next week, and a wheelchair-accessible van from Old Town so I arrive on time.", visit: "physiotherapy", ride: VAN, zone: "Old Town" },
  { says: "I live in Northside. General check-up next week, a regular car there and lubricating eye drops delivered.", visit: "general-practice", ride: CAR, zone: "Northside", product: "artificial-tears" },
  { says: "An eye test next week for my wife, who uses a wheelchair. We live in Hillcrest. We need a van, and a weekly pill box delivered.", visit: "ophthalmology", ride: VAN, zone: "Hillcrest", product: "pill-organizer" },
  { says: "Necesito un cardiólogo la semana que viene, una camioneta para mi silla de ruedas desde Lakeshore y vitamina D a domicilio.", visit: "cardiology", ride: VAN, zone: "Lakeshore", product: "vitamin-d-1000" },
];

/** What a person types in every booking form. All of it is made up. */
const PERSON = { fullName: "Rosa Demo", phone: "+1 555 0199 7788", pickupAddress: "12 Demo Lane", address: "12 Demo Lane" };

/** The longest an errand may take, and one answer, in milliseconds. */
const ERRAND_LIMIT = 300_000;
const ANSWER_LIMIT = 170_000;
/** The most messages a patient person would send. */
const MESSAGE_LIMIT = 8;

/** One visitor, in a clean browser, with one errand. */
class Visitor {
  constructor(context, page, errand, number) {
    Object.assign(this, { context, page, errand, number, calls: 0, messages: 0, refused: 0, limited: false, tokensIn: 0, tokensOut: 0, asked: {}, problems: [] });
    page.on("requestfinished", (request) => this.countCall(request));
    this.confirming = (popup) => this.confirm(popup);
    context.on("page", this.confirming);
  }

  /** Count a model call, its tokens, and keep the arguments of each booking request. */
  async countCall(request) {
    if (!/\/chat\/completions$/.test(request.url()) || request.method() !== "POST") return;
    this.calls += 1;
    const response = await request.response();
    if (!response?.ok()) this.refused += 1;
    // A spending limit ends the run; one failed call does not, the runtime tries again.
    if ([402, 403, 429].includes(response?.status())) this.limited = true;
    const pieces = [];
    for (const line of ((await response?.text().catch(() => "")) ?? "").split("\n")) {
      if (!line.startsWith("data: {")) continue;
      const chunk = JSON.parse(line.slice(6));
      this.tokensIn += chunk.usage?.prompt_tokens ?? 0;
      this.tokensOut += chunk.usage?.completion_tokens ?? 0;
      for (const call of chunk.choices?.[0]?.delta?.tool_calls ?? []) {
        const piece = (pieces[call.index ?? 0] ??= { name: "", args: "" });
        piece.name += call.function?.name ?? "";
        piece.args += call.function?.arguments ?? "";
      }
    }
    for (const { name, args } of pieces.filter(Boolean)) {
      if (process.env.TRACE) console.log(`   ${name} ${args.slice(0, 400)}`);
      if (/^website_request_/.test(name)) this.asked[name.replace("website_request_", "")] = JSON.parse(args || "{}");
    }
  }

  /** Fill in and send the form in a service's own window, as the visitor. */
  async confirm(popup) {
    try {
      const form = popup.frameLocator("iframe.page-frame");
      await form.locator('[name="phone"]').waitFor({ timeout: 40_000 });
      for (const [name, value] of Object.entries(PERSON)) {
        const field = form.locator(`[name="${name}"]`);
        if (await field.count()) await field.fill(value);
      }
      const dropoff = form.locator('[name="dropoffAddress"]');
      if ((await dropoff.count()) && !(await dropoff.inputValue())) await dropoff.fill("120 Harbor Avenue");
      await form.locator('form:has([name="phone"]) button[type="submit"]').click();
    } catch (error) {
      this.problems.push(`${new URL(popup.url() || "about:blank").host} window: ${error.message.split("\n")[0].slice(0, 90)}`);
    }
  }

  /** The plan CareRoute keeps in the browser. */
  plan() {
    return this.page.evaluate(() => JSON.parse(localStorage.getItem("careroute.plan.v1") || "[]"));
  }

  /** The plan's step for a role, once its service returned a code. */
  async booked(role) {
    return (await this.plan()).find((step) => step.role === role && step.code && ["booked", "ordered"].includes(step.status));
  }

  /** The roles this errand needs. */
  get roles() {
    return ["health_care", ...(this.errand.ride ? ["transport"] : []), ...(this.errand.product ? ["pharmacy"] : [])];
  }

  /** Do one thing in the chat, allow every contact, and wait until the assistant is done. */
  async turn(act) {
    this.messages += 1;
    await act();
    await this.page.waitForTimeout(700);
    const until = Date.now() + ANSWER_LIMIT;
    for (let quiet = 0; quiet < 5 && Date.now() < until; ) {
      const button = this.page.locator(".ns-consent button:enabled, .ns-action-window button:enabled").filter({ hasText: /^(Allow|Open .*)$/ }).first();
      if (await button.count()) await button.click().catch(() => {});
      quiet = (await this.page.locator('.ns-inputbar[data-turn-active="true"]').count()) ? 0 : quiet + 1;
      await this.page.waitForTimeout(300);
    }
  }

  /** Type a message. */
  type(text) {
    return this.turn(async () => {
      await this.page.locator("#ns-input").fill(text);
      await this.page.keyboard.press("Enter");
    });
  }

  /** Whether every part has a code. */
  async done() {
    return (await Promise.all(this.roles.map((role) => this.booked(role)))).every(Boolean);
  }

  /** The conversation, until everything is booked or a person would give up. */
  async run() {
    const { page, errand } = this;
    const until = Date.now() + ERRAND_LIMIT;
    await this.type(errand.says);
    while (!(await this.done()) && this.messages < MESSAGE_LIMIT && !this.limited && Date.now() < until) {
      const options = page.locator("#ns-msgs .ns-widget:not(.not-booked, .about-you, .errand-repair, .done)").last().locator(".ns-w-choice:enabled");
      const choices = await options.count();
      // People do not all take the first time offered.
      const option = options.nth(choices && this.messages === 1 ? this.number % choices : 0);
      const skipped = page.locator(".not-booked .ns-w-choice").first();
      const answer = await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
      if (choices) await this.turn(() => option.click());
      else if (/neighbou?rhood|zone|area|barrio|zona/i.test(answer)) await this.type(errand.zone);
      else if (await skipped.count()) await this.turn(() => skipped.click());
      else await this.type("Yes, please go ahead and book it.");
    }
  }

  /** What is wrong with the bookings, against what was asked. Empty when all is right. */
  async mistakes(specialties) {
    const { errand, asked } = this;
    const wrong = [];
    const [visit, ride, order] = await Promise.all(["health_care", "transport", "pharmacy"].map((role) => this.booked(role)));
    const zone = errand.zone.toLowerCase().replace(" ", "-");
    if (!visit) wrong.push("no appointment");
    else {
      if (specialties[/Dr\. .+$/.exec(visit.title)?.[0]] !== errand.visit) wrong.push(`doctor: ${visit.title}`);
      const [from, to] = nextWeek();
      if (visit.startsAt.slice(0, 10) < from || visit.startsAt.slice(0, 10) > to) wrong.push(`not next week: ${visit.startsAt}`);
    }
    if (errand.ride && !ride) wrong.push("no ride");
    if (ride) {
      if (!errand.ride) wrong.push("a ride nobody asked for");
      // Riverbend Rides gives help to the door in any vehicle, when it is asked for.
      else if (!errand.ride.includes(asked.ride?.rideTypeId) && !(errand.ride === HELP && asked.ride?.assistance?.includes("door-to-door"))) {
        wrong.push(`vehicle: ${asked.ride?.rideTypeId}`);
      }
      if (asked.ride?.fromZone !== zone || asked.ride?.toZone !== "downtown") wrong.push(`route: ${asked.ride?.fromZone} to ${asked.ride?.toZone}`);
    }
    if (errand.product && !order) wrong.push("no order");
    if (order) {
      const items = asked.order?.items?.map((item) => `${item.quantity} ${item.productId}`).join(", ");
      if (items !== `1 ${errand.product}`) wrong.push(`order: ${items}`);
      if (asked.order?.fulfillment !== "delivery" || asked.order?.deliveryZone !== zone) wrong.push(`delivery: ${asked.order?.deliveryZone ?? asked.order?.fulfillment}`);
    }
    for (const role of ["health_care", "transport", "pharmacy"]) {
      const times = (await this.plan()).filter((step) => step.role === role && step.code).length;
      if (times > 1) wrong.push(`${role} booked ${times} times`);
    }
    if (await this.page.locator(".conflicts").count()) wrong.push(`times: ${(await this.page.locator(".conflicts li").allInnerTexts()).join(" ")}`);
    return wrong;
  }

  /** The visitor looks at CareRoute again. Headless Chrome sends no focus event by itself. */
  async comeBack() {
    await this.page.bringToFront();
    await this.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  }

  /**
   * The clinic moves the appointment by two hours or more; CareRoute's repairs are accepted.
   *
   * @returns {Promise<{from: string, to: string, moved: number, fits: boolean}>}
   */
  async repair() {
    this.context.off("page", this.confirming);
    const visit = await this.booked("health_care");
    const desk = await this.context.browser().newContext();
    const staff = await desk.newPage();
    await staff.goto(`${SITES.clinic}/staff#code=${visit.code}`);
    const times = staff.locator('select[name="slotId"]');
    await times.waitFor({ timeout: 20_000 });
    const minutes = (label) => {
      const [, hour, minute, half] = /(\d+):(\d+) (AM|PM)/.exec(label) ?? [];
      return hour ? ((hour % 12) + (half === "PM" ? 12 : 0)) * 60 + Number(minute) : NaN;
    };
    const was = Number(visit.startsAt.slice(11, 13)) * 60 + Number(visit.startsAt.slice(14, 16));
    const labels = await times.locator("option").allInnerTexts();
    // Two hours later when there is one that day, else as far from the old time as the day allows.
    const label = labels.find((text) => minutes(text) - was >= 120) ?? labels.reduce((far, text) => (Math.abs(minutes(text) - was) > Math.abs(minutes(far) - was) ? text : far), labels[0]);
    await times.selectOption({ label });
    await staff.getByRole("button", { name: "Move the appointment" }).click();
    await staff.getByText("The patient's assistant will see it.").waitFor();
    await desk.close();

    await this.comeBack();
    await this.page.locator(".errand-repair").first().waitFor({ timeout: 25_000 });
    let moved = 0;
    for (; moved < 4; moved += 1) {
      const offer = this.page.locator(".errand-repair:not(.done)").getByRole("button", { name: /^Move my / }).first();
      if (!(await offer.count())) break;
      const before = JSON.stringify((await this.plan()).map((step) => step.startsAt));
      const opened = this.context.waitForEvent("page");
      await offer.click();
      const popup = await opened;
      await popup.getByRole("button", { name: /^Move my / }).click({ timeout: 15_000 });
      await popup.getByText(/is moved/).first().waitFor();
      await popup.close();
      await this.comeBack();
      await this.page.waitForFunction((old) => JSON.stringify(JSON.parse(localStorage.getItem("careroute.plan.v1")).map((step) => step.startsAt)) !== old, before, { timeout: 25_000, polling: 250 });
      await this.page.waitForTimeout(500);
    }
    return { from: visit.startsAt, to: (await this.booked("health_care")).startsAt, moved, fits: (await this.page.locator(".conflicts").count()) === 0 };
  }
}

/** The Monday and Sunday of next week, as the visitor means it, YYYY-MM-DD. */
function nextWeek() {
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = (add) => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + add)).toISOString().slice(0, 10);
  const monday = ((8 - today.getDay()) % 7) || 7;
  return [day(monday), day(monday + 6)];
}

/** Every doctor's specialty, from the clinic's public information. */
async function doctorSpecialties() {
  const { doctors } = await (await fetch(`${SITES.clinic}/api/catalog`)).json();
  return Object.fromEntries(doctors.map((doctor) => [doctor.fullName, doctor.specialtyId]));
}

/** Run one errand from an empty browser to its repair. */
async function measure(browser, number, specialties) {
  const errand = ERRANDS[number - 1];
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  const visitor = new Visitor(context, page, errand, number);
  const result = { number, says: errand.says, parts: visitor.roles.length, at: new Date().toISOString() };
  try {
    await page.goto(SITES.careroute);
    await page.locator(".demo-errand").waitFor({ timeout: 40_000 });
    const start = Date.now();
    await visitor.run();
    result.seconds = Math.round((Date.now() - start) / 1000);
    result.wrong = await visitor.mistakes(specialties);
    result.booked = (await Promise.all(visitor.roles.map((role) => visitor.booked(role)))).filter(Boolean).length;
    if (result.booked && errand.ride && (await visitor.booked("transport")) && (await visitor.booked("health_care"))) {
      result.repair = await visitor.repair().catch((error) => ({ failed: error.message.split("\n")[0].slice(0, 160) }));
    }
  } catch (error) {
    result.wrong = [...(result.wrong ?? []), error.message.split("\n")[0].slice(0, 160)];
  }
  Object.assign(result, { messages: visitor.messages, calls: visitor.calls, tokensIn: visitor.tokensIn, tokensOut: visitor.tokensOut, failedCalls: visitor.refused, limited: visitor.limited, problems: visitor.problems });
  result.plan = await visitor.plan().then((steps) => steps.map(({ role, title, startsAt, status, verified }) => ({ role, title, startsAt, status, verified: Boolean(verified) })), () => []);
  await context.close();
  return result;
}

/** The middle value. */
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Write the table between the report's two marks. The words around it are written by hand. */
function writeReport(runs) {
  const rows = runs.map((run) => {
    const repair = !run.repair ? "no ride to move" : run.repair.failed ? `failed: ${run.repair.failed}` : `${run.repair.moved} moved, ${run.repair.fits ? "all fits" : "does not fit"}`;
    return `| ${run.number} | ${run.says} | ${run.booked ?? 0} of ${run.parts} | ${run.wrong.length ? run.wrong.join("; ") : "yes"} | ${run.seconds ?? "-"} s | ${run.messages} | ${run.calls} | ${repair} |`;
  });
  const right = runs.filter((run) => !run.wrong.length);
  const repairs = runs.filter((run) => run.repair);
  const seconds = runs.map((run) => run.seconds).filter(Boolean);
  const table = [
    `- **${right.length} of ${runs.length}** errands ended with every part booked, and booked right.`,
    `- **${repairs.filter((run) => run.repair.fits).length} of ${repairs.length}** times the clinic then moved the visit, the rest of the errand was moved to fit.`,
    `- Median time: **${median(seconds)} seconds** (fastest ${Math.min(...seconds)}, slowest ${Math.max(...seconds)}). Median messages from the person: ${median(runs.map((run) => run.messages))}. Median model calls: ${median(runs.map((run) => run.calls))}.`,
    "",
    "| # | What the person asked | Booked | All right? | Time | Messages | Model calls | After the clinic moved the visit |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
  const report = readFileSync(REPORT, "utf8");
  writeFileSync(REPORT, report.replace(/(<!-- results -->)[\s\S]*(<!-- \/results -->)/, (_, open, close) => `${open}\n${table}\n${close}`));
}

const [from = 1, to = ERRANDS.length] = process.argv.slice(2).map(Number);
const specialties = await doctorSpecialties();
const browser = await openBrowser();
for (let number = from; number <= to; number += 1) {
  const result = await measure(browser, number, specialties);
  const runs = existsSync(RESULTS) ? JSON.parse(readFileSync(RESULTS, "utf8")) : [];
  const all = [...runs.filter((run) => run.number !== number), result].sort((a, b) => a.number - b.number);
  writeFileSync(RESULTS, `${JSON.stringify(all, null, 2)}\n`);
  if (existsSync(REPORT)) writeReport(all);
  console.log(`${number}: ${result.booked ?? 0}/${result.parts} booked, ${result.seconds}s, ${result.calls} calls, wrong: ${result.wrong.join("; ") || "nothing"}, repair: ${JSON.stringify(result.repair) ?? "none"}, failed calls ${result.failedCalls}, tokens ${result.tokensIn}+${result.tokensOut}, ${result.problems.join("; ")}`);
  if (result.limited) break;
}
await browser.close();
// `1 0` runs nothing and writes the table again.
if (to === 0) writeReport(JSON.parse(readFileSync(RESULTS, "utf8")));
