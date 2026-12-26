// The order Riverbend Pharmacy shares with partner sites, such as CareRoute.
//
// A partner's order opens a window on this site that shows its real page (the shared
// PartnerPageWindow) with the products in the basket and the checkout set as asked, where
// the visitor checks the order and types their name, phone and, for delivery, the address. The calling assistant gets
// back only the order code, total and timing.

import { PartnerPageWindow } from "../kit/partner-page-window.js";
import { PharmacyApi } from "../js/pharmacy-api.js";
import { WRITE_CALLERS } from "../js/partners.js";
import { ORDER_REQUEST_REQUIRED, orderRequestProperties, pickOrderRequest } from "../js/order-schema.js";

/** The delivery windows, in order, and how many days ahead to look for one with room. */
const WINDOWS = ["morning", "midday", "afternoon"];
const DAYS_AHEAD = 3;

/**
 * Shares one write: placing an order, with the pharmacy's own rules.
 */
export class OrderWindow {
  /**
   * Price an order. When its delivery window is full, the next one with room is offered
   * instead of a refusal: the visitor sees it in the window and can change it there.
   *
   * @param {object} request - The order as asked.
   * @returns {Promise<{request: object, priced: object}>} The order to offer, or the first refusal.
   */
  static async nextFree(request) {
    const asked = await PharmacyApi.quote(request);
    if (asked.ok || asked.field !== "deliveryWindow" || !request.deliveryZone) {
      return { request, priced: asked };
    }
    const noon = new Date(`${request.date}T12:00:00Z`).getTime();
    for (let day = 0; day <= DAYS_AHEAD; day += 1) {
      const date = new Date(noon + day * 86_400_000).toISOString().slice(0, 10);
      for (const deliveryWindow of day ? WINDOWS : WINDOWS.slice(WINDOWS.indexOf(request.deliveryWindow) + 1)) {
        const priced = await PharmacyApi.quote({ ...request, date, deliveryWindow });
        if (priced.ok) {
          return { request: { ...request, date, deliveryWindow }, priced };
        }
      }
    }
    return { request, priced: asked };
  }

  /**
   * Describe the shared write.
   *
   * @param {object} info - The pharmacy info, for the schema's enums.
   * @param {Array<{id: string, name: string, pack: string}>} products - The catalog, so an order needs no search first.
   */
  static definition(info, products) {
    const properties = orderRequestProperties(info);
    if (products.length) {
      properties.items = { ...properties.items, description: `The products and quantities. Products, by id: ${products.map(({ id, name, pack }) => `${id} = ${name}, ${pack}`).join("; ")}.` };
    }
    return {
      name: "request_order",
      description:
        "Place an order. No quote is needed first: when the delivery window is full, the pharmacy's window offers the next one with room. A window opens on the Riverbend Pharmacy site, where the visitor sees the total, checks the order and types their name, phone and, for delivery, the address, so never ask for them. It returns once the visitor has confirmed or cancelled there. Returns the order code, total and when it is ready or delivered, or ok false with the reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WRITE_CALLERS,
      confirmsInWindow: true,
      inputSchema: { type: "object", additionalProperties: false, required: ORDER_REQUEST_REQUIRED, properties },
      execute: (args, context) => OrderWindow.start(args, context),
    };
  }

  /**
   * The pharmacy's page with this order in the basket: see src/lib/partner-booking.ts.
   *
   * @param {object} request - The priced request.
   * @returns {string}
   */
  static pageUrlOf(request) {
    const params = new URLSearchParams({
      items: request.items.map((item) => `${item.productId}:${item.quantity}`).join(","),
      fulfillment: request.fulfillment,
      date: request.date,
    });
    if (request.fulfillment === "delivery") {
      params.set("zone", request.deliveryZone);
      params.set("window", request.deliveryWindow);
    }
    return new URL(`../#partner-booking&${params}`, import.meta.url).href;
  }

  /**
   * Price the order with the pharmacy's rules, then ask the visitor in this window.
   *
   * @param {object} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   */
  static async start(args, context) {
    const asked = pickOrderRequest(args);
    const { request, priced } = await OrderWindow.nextFree(asked);
    const later = request !== asked;
    if (!priced.ok) {
      return { ok: false, reason: priced.reason };
    }
    const { quote } = priced;
    const delivery = quote.fulfillment === "delivery";
    const window = new PartnerPageWindow({
      siteName: "Riverbend Pharmacy",
      title: "Place your order",
      callerOrigin: context?.callerOrigin,
      pageUrl: OrderWindow.pageUrlOf(request),
      task: delivery
        ? `${later ? "The delivery window asked for is full: this is the next one with room. " : ""}The products and the delivery are already set on the page below: check them, type your name, phone and address, and press Place the order.`
        : "The products and the pickup are already set on the page below: check them, type your name and phone, and press Place the order.",
      summaryLines: [
        ...(later ? ["The delivery window asked for is full, so this is the next one with room."] : []),
        ...quote.lines.map((line) => `${line.quantity} × ${line.name}${line.requiresPrescription ? ", prescription needed" : ""}.`),
        `${quote.when}. Total ${quote.total.label}, paid on ${delivery ? "delivery" : "pickup"}.`,
      ],
      confirmation: (receipt) => ({
        heading: "Your order is placed",
        lines: [`Code: ${receipt.code}`, `${receipt.when}. Total ${receipt.total.label}.`],
      }),
      resultForAgent: (receipt) => ({
        ok: true,
        code: receipt.code,
        items: receipt.lines.map((line) => `${line.quantity} × ${line.name}`),
        when: receipt.when,
        total: receipt.total,
        needsPrescriptionCheck: receipt.needsPrescriptionCheck,
        prescriptionNote: receipt.prescriptionNote,
        ...(later ? { laterThanAsked: "The delivery window asked for was full. The visitor accepted this one." } : {}),
        note: "Placed. The visitor typed their details on the Riverbend Pharmacy page, in its window.",
      }),
      cancelReason: "The visitor cancelled in the Riverbend Pharmacy window. Nothing was ordered.",
      stylesheet: new URL("./order-window.css", import.meta.url).href,
    });
    return window.open();
  }
}
