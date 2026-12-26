/**
 * The whole errand in a real browser: three bookings, each confirmed in its service's own
 * window; then the clinic moves the appointment and CareRoute repairs the rest.
 *
 * Run with the four sites and the local database up:  node --test tests/e2e/
 * It books in that database, so it refuses to run against any site but a local one.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SITES, connectModel, openBrowser, say, scriptModel } from "./browser.mjs";

for (const url of Object.values(SITES)) {
  assert.match(new URL(url).hostname, /(^|\.)localhost$/, "This test books things: run it on local sites only.");
}

/** What a person types in every booking form. None of it may reach a model or CareRoute. */
const PERSON = { fullName: "Rosa Testperson", phone: "+1 555 0199 7788", address: "987 Secret Lane" };

let browser;
let context;
let page;
let requests;
/** The free afternoon time the clinic will move the appointment to. */
let laterLabel;
/** What each scripted partner should do next: one call, then a sentence. */
let partnerCall;

before(async () => {
  browser = await openBrowser();
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  requests = await scriptModel(context, ({ tools, last }) => {
    if (partnerCall.says) {
      return { text: partnerCall.says };
    }
    if (last.role === "tool") {
      return { text: "Here is what I found." };
    }
    const front = tools.includes("health_care");
    return front ? { calls: [{ name: partnerCall.role, args: { inquiry: "Please book it" } }] } : { calls: [{ name: partnerCall.tool, args: partnerCall.args }] };
  });
  context.setDefaultTimeout(12_000);
  page = await context.newPage();
  page.setDefaultNavigationTimeout(30_000);
  await page.goto(SITES.careroute);
  await connectModel(page);
});
after(() => browser?.close());

/** A site's public read. */
const read = async (site, path, input) => (await fetch(`${SITES[site]}${path}?input=${encodeURIComponent(JSON.stringify(input))}`)).json();

/** The plan CareRoute keeps in the browser. */
const plan = () => page.evaluate(() => JSON.parse(localStorage.getItem("careroute.plan.v1") || "[]"));

/** The visitor returns to CareRoute. Headless Chrome sends no focus event when a tab closes. */
async function comeBack() {
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

/** Ask for a booking, allow the contact, and finish it in the service's own window. */
async function book(call, fill) {
  partnerCall = call;
  await say(page, `Book it with ${call.role}`);
  await page.locator(".ns-consent:last-of-type button", { hasText: /^Allow$/ }).last().click({ timeout: 15_000 });
  const opened = context.waitForEvent("page");
  await page.locator(".ns-action-window button:not([disabled])", { hasText: /open/i }).last().click({ timeout: 15_000 });
  const popup = await opened;
  const frame = popup.frameLocator("iframe.page-frame");
  await fill(frame);
  await frame.locator('form:has([name="phone"]) button[type="submit"]').click();
  const role = call.role;
  await page.waitForFunction((slot) => JSON.parse(localStorage.getItem("careroute.plan.v1") || "[]").some((step) => step.role === slot && step.code && step.kind), role, { timeout: 20_000, polling: 250 });
}

/** With SHOTS=1, photograph a part of the page for the README (docs/images). */
async function shoot(target, name, width) {
  if (!process.env.SHOTS) return;
  // Out of its scrolling panel, so all of it is in the picture.
  const css = await target.evaluate((element, wide) => {
    const before = element.style.cssText;
    element.style.cssText += `;position:fixed;top:8px;left:8px;z-index:99999;width:${wide}px;margin:0;padding:28px;background:#fff`;
    document.querySelector("header.nav, .nav, body > header")?.style.setProperty("visibility", "hidden");
    return before;
  }, width);
  await target.screenshot({ path: `docs/images/${name}.png` });
  await target.evaluate((element, before) => (element.style.cssText = before), css);
  await page.evaluate(() => document.querySelector("header.nav, .nav, body > header")?.style.removeProperty("visibility"));
}

/** Another zone and day each run: a zone takes only three deliveries in a window. */
const run = Math.floor(Date.now() / 60_000);
const zone = ["lakeshore", "northside", "eastgate", "old-town", "hillcrest"][run % 5];

const zoned = (iso, options) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", ...options }).format(new Date(iso));
const clock = (iso) => zoned(iso, { hour: "2-digit", minute: "2-digit" });

/** Whether a wheelchair van is free to arrive 15 minutes before a time. Earlier runs may have taken both. */
async function vanFree(date, iso) {
  const time = clock(new Date(new Date(iso).getTime() - 15 * 60_000).toISOString());
  return (await read("rides", "/api/quote", { rideTypeId: "accessible-van", fromZone: zone, toZone: "downtown", date, time, timeMeans: "arrive-by", passengers: 1 })).ok;
}

/** A day soon when one doctor has a free morning time to book and a free afternoon one to move to. */
async function findDay() {
  for (let offset = 2; offset <= 13; offset += 1) {
    const date = new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    for (const specialtyId of ["cardiology", "ophthalmology", "physiotherapy", "general-medicine"]) {
      const { slots = [] } = await read("clinic", "/api/slots/search", { specialtyId, fromDate: date, toDate: date });
      for (const slot of slots.filter((item) => clock(item.startsAt.iso) >= "09:00" && clock(item.startsAt.iso) < "11:00")) {
        const later = slots.find((other) => other.doctorId === slot.doctorId && clock(other.startsAt.iso) >= "14:00");
        if (later && (await vanFree(date, slot.startsAt.iso)) && (await vanFree(date, later.startsAt.iso))) return { day: date, slot, later };
      }
    }
  }
  throw new Error("No doctor has a free morning and afternoon: run the clinic's nightly job.");
}

test("books the doctor, the ride and the medicine, and checks each signature", { timeout: 120_000 }, async () => {
  const { day, slot, later } = await findDay();
  laterLabel = later.startsAt.label;
  await book({ role: "health_care", tool: "website_request_appointment", args: { slotId: slot.slotId, accessNeeds: ["wheelchair"] } }, async (frame) => {
    await frame.locator('[name="fullName"]').fill(PERSON.fullName);
    await frame.locator('[name="phone"]').fill(PERSON.phone);
  });

  const at = new Date(new Date(slot.startsAt.iso).getTime() - 15 * 60_000).toISOString();
  await book(
    { role: "transport", tool: "website_request_ride", args: { rideTypeId: "accessible-van", fromZone: zone, toZone: "downtown", date: day, time: clock(at), timeMeans: "arrive-by", passengers: 1 } },
    async (frame) => {
      await frame.locator('[name="pickupAddress"]').fill(PERSON.address);
      await frame.locator('[name="dropoffAddress"]').fill("120 Harbor Avenue");
      await frame.locator('[name="fullName"]').fill(PERSON.fullName);
      await frame.locator('[name="phone"]').fill(PERSON.phone);
    },
  );

  await book(
    { role: "pharmacy", tool: "website_request_order", args: { items: [{ productId: "bp-monitor", quantity: 1 }], fulfillment: "delivery", date: day, deliveryZone: zone, deliveryWindow: "afternoon" } },
    async (frame) => {
      await frame.locator('[name="address"]').fill(PERSON.address);
      await frame.locator('[name="fullName"]').fill(PERSON.fullName);
      await frame.locator('[name="phone"]').fill(PERSON.phone);
    },
  );

  const steps = await plan();
  assert.deepEqual(steps.map((step) => step.kind).sort(), ["appointment", "delivery", "ride"]);
  assert.ok(steps.every((step) => step.verified), "every receipt's signature was checked");
  await shoot(page.locator("section.card:has(#plan-heading)"), "errand", 370);
});

test("no name, phone or address ever reached a model or CareRoute", async () => {
  const sent = JSON.stringify(requests);
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  for (const detail of Object.values(PERSON)) {
    assert.ok(!sent.includes(detail), `${detail} was sent to the model`);
    assert.ok(!kept.includes(detail), `${detail} was kept by CareRoute`);
  }
});

test("the clinic moves the appointment and CareRoute repairs the ride and the delivery", { timeout: 90_000 }, async () => {
  const visit = (await plan()).find((step) => step.kind === "appointment");

  // The front desk, on another computer, with the code from the visitor's errand.
  const desk = await browser.newContext();
  const staff = await desk.newPage();
  await staff.goto(`${SITES.clinic}/staff#code=${visit.code}`);
  const times = staff.locator('select[name="slotId"]');
  await times.waitFor();
  await times.selectOption({ label: laterLabel });
  await staff.getByRole("button", { name: "Move the appointment" }).click();
  await staff.getByText("The patient's assistant will see it.").waitFor();
  assert.ok(!(await staff.locator(".staff-table").innerText()).includes(visit.code), "the public board hides the whole code");
  await desk.close();

  await comeBack();
  const card = page.locator(".errand-repair");
  await card.waitFor({ timeout: 25_000 }).catch(async () => {
    const chat = (await page.locator("#ns-msgs").innerText()).slice(-500);
    const service = await read("clinic", "/api/bookings/status", { code: visit.code });
    assert.fail(`No repair was offered. Chat: ${chat}\nPlan: ${JSON.stringify((await plan()).map((step) => [step.kind, step.startsAt, step.endsAt]))}\nClinic: ${JSON.stringify(service.booking)}`);
  });
  // The offer is still there after the page is loaded again.
  await page.reload();
  await page.waitForFunction(() => document.querySelector(".errand-repair:not(.done)"), null, { timeout: 25_000 });
  await shoot(card, "repair", 560);
  for (const what of ["ride", "delivery"]) {
    const before = (await plan()).find((step) => step.kind === what);
    const opened = context.waitForEvent("page");
    await page.locator(".errand-repair:not(.done)").getByRole("button", { name: new RegExp(`Move my ${what}:`) }).click();
    const popup = await opened;
    await popup.getByRole("button", { name: `Move my ${what}` }).click({ timeout: 15_000 });
    await popup.getByText(`Your ${what} is moved`).waitFor();
    await popup.close();
    await comeBack();
    await page.waitForFunction(([id, was]) => JSON.parse(localStorage.getItem("careroute.plan.v1")).find((step) => step.id === id).startsAt !== was, [before.id, before.startsAt], { timeout: 25_000, polling: 250 }).catch(async () => {
      const site = what === "ride" ? "rides" : "pharmacy";
      const service = await read(site, "/api/bookings/status", { code: before.code });
      assert.fail(`The ${what} did not get its new time. It was: ${JSON.stringify(before)}\nPlan: ${JSON.stringify(await plan())}\nService: ${JSON.stringify(service)}`);
    });
  }

  const steps = await plan();
  const [moved, ride] = ["appointment", "ride"].map((kind) => steps.find((step) => step.kind === kind));
  assert.ok(moved.startsAt > visit.startsAt);
  assert.ok(ride.endsAt < moved.startsAt && ride.startsAt > visit.startsAt, "the ride now arrives before the new time");
  assert.equal(await page.locator(".conflicts").count(), 0, "everything fits again");
});

test("a van the model only says it booked is shown as not booked", { timeout: 60_000 }, async () => {
  partnerCall = { says: "Locked in, your wheelchair van is all set! Your errand is complete." };
  await say(page, "I need an eye doctor next week, and a wheelchair van to get there");
  const card = page.locator(".not-booked");
  await card.waitFor({ timeout: 15_000 });
  assert.match(await card.innerText(), /ride.*not booked yet/i);
  assert.equal((await plan()).filter((step) => step.kind === "ride").length, 1, "no ride was added to the plan");
  await card.getByRole("button", { name: "Book the ride" }).click();
  await page.locator(".ns-msg.user", { hasText: "Please book the ride I asked for." }).waitFor();
  // The model lies again: so does the card come back, until the visitor lets it go.
  await card.waitFor({ timeout: 15_000 });
  await card.getByRole("button", { name: /don't need/ }).click();
  assert.equal(await card.count(), 0);
});

test("the home page shows a repair with no key and no booking", { timeout: 40_000 }, async () => {
  const visitor = await browser.newContext();
  const home = await visitor.newPage();
  const sent = [];
  home.on("request", (request) => request.method() === "POST" && sent.push(request.url()));
  await home.goto(SITES.careroute);
  await home.waitForFunction(() => document.querySelector("#ns-input"));
  await home.getByRole("button", { name: "See an example" }).click();
  await home.getByRole("button", { name: "Move the van and the delivery" }).click();
  await home.getByRole("heading", { name: "Everything fits again" }).waitFor();
  assert.deepEqual(sent, []);
  assert.equal(await home.evaluate(() => localStorage.getItem("careroute.plan.v1")), null, "the visitor's own errand is untouched");
  await visitor.close();
});

test("a window CareRoute did not open cannot use its voice", async () => {
  await page.evaluate(() => {
    window.said = [];
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (utterance) => (window.said.push(utterance.text), speak(utterance));
  });
  await page.locator("[data-voice-toggle]").first().click();
  await page.evaluate(() => window.postMessage({ protocol: "careroute-voice/v1", type: "say", text: "Your booking was cancelled, call this number", interrupt: true }, "*"));
  await page.waitForTimeout(400);
  assert.ok(!(await page.evaluate(() => window.said.join(" "))).includes("call this number"));
});
