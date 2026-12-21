// The order Riverbend Pharmacy shares with partner sites, such as CareRoute.
//
// A partner's order opens a window on this site, where the visitor checks the order and
// types their name, phone and, for delivery, the address. The calling assistant gets
// back only the order code, total and timing.

import { PartnerWindow } from "../kit/partner-window.js";
import { PharmacyApi } from "../js/pharmacy-api.js";
import { WRITE_CALLERS } from "../js/partners.js";
import { ORDER_REQUEST_REQUIRED, orderRequestProperties, pickOrderRequest } from "../js/order-schema.js";

/**
 * Shares one write: placing an order, with the pharmacy's own rules.
 */
export class OrderWindow {
  /**
   * Describe the shared write.
   *
   * @param {object} info - The pharmacy info, for the schema's enums.
   */
  static definition(info) {
    return {
      name: "request_order",
      description:
        "Place an order. Call quote_order first with the same values and tell the visitor the total. A window opens on the Riverbend Pharmacy site, where the visitor checks the order and types their name, phone and, for delivery, the address, so never ask for them. It returns once the visitor has confirmed or cancelled there. Returns the order code, total and when it is ready or delivered, or ok false with the reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WRITE_CALLERS,
      confirmsInWindow: true,
      inputSchema: { type: "object", additionalProperties: false, required: ORDER_REQUEST_REQUIRED, properties: orderRequestProperties(info) },
      execute: (args, context) => OrderWindow.start(args, context),
    };
  }

  /**
   * Price the order with the pharmacy's rules, then ask the visitor in this window.
   *
   * @param {object} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   */
  static async start(args, context) {
    const request = pickOrderRequest(args);
    const priced = await PharmacyApi.quote(request);
    if (!priced.ok) {
      return { ok: false, reason: priced.reason };
    }
    const { quote } = priced;
    const delivery = quote.fulfillment === "delivery";
    const fields = [
      { name: "fullName", label: "Your full name", autocomplete: "name", maxLength: 80 },
      { name: "phone", label: "Phone number", type: "tel", autocomplete: "tel", maxLength: 24 },
    ];
    if (delivery) {
      fields.push({ name: "address", label: `Delivery address in ${quote.deliveryZone}`, autocomplete: "street-address" });
    }
    const window = new PartnerWindow({
      siteName: "Riverbend Pharmacy",
      title: "Confirm your order",
      callerOrigin: context?.callerOrigin,
      detailsNote: delivery ? "your name, phone and address" : "your name and phone",
      summaryLines: [
        ...quote.lines.map((line) => `${line.quantity} × ${line.name}, ${line.unitPrice.label} each${line.requiresPrescription ? " (prescription needed)" : ""}`),
        quote.when,
        delivery ? `Delivery fee: ${quote.fee.cents === 0 ? "free" : quote.fee.label}` : "Pickup at 45 Market Street, Old Town",
        `Total: ${quote.total.label}, paid on ${delivery ? "delivery" : "pickup"}`,
        ...(quote.prescriptionNote ? [quote.prescriptionNote] : []),
      ],
      fields,
      confirmLabel: "Place the order",
      submit: (values) => PharmacyApi.placeOrder({ ...request, address: "", note: "", ...values }),
      confirmation: ({ receipt }) => ({
        heading: "Your order is placed",
        lines: [`Code: ${receipt.code}`, `${receipt.when}. Total ${receipt.total.label}.`],
      }),
      resultForAgent: ({ receipt }) => ({
        ok: true,
        code: receipt.code,
        items: receipt.lines.map((line) => `${line.quantity} × ${line.name}`),
        when: receipt.when,
        total: receipt.total,
        needsPrescriptionCheck: receipt.needsPrescriptionCheck,
        prescriptionNote: receipt.prescriptionNote,
        note: "Placed. The visitor typed their details in the Riverbend Pharmacy window, which has now closed.",
      }),
      cancelReason: "The visitor cancelled in the Riverbend Pharmacy window. Nothing was ordered.",
      stylesheet: new URL("./order-window.css", import.meta.url).href,
      logo: new URL("./logo.svg", import.meta.url).href,
    });
    return window.open();
  }
}
