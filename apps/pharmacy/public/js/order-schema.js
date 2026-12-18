// JSON Schema of an order request, shared by the page's actions and the bridge's, so the
// assistant here and partner assistants describe orders the same way.
//
// A request names products, a zone and a window, never an address or a name.

/** The service time zone, so "today" matches the pharmacy's calendar. */
export const TIME_ZONE = "America/New_York";

/**
 * The schema properties of an order request.
 *
 * @param {{zones: Array<{id: string}>, deliveryWindows: Array<{id: string}>}} info - The pharmacy info.
 * @returns {object} JSON Schema properties.
 */
export function orderRequestProperties(info) {
  return {
    items: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      description: "The products and quantities, with ids from search_products.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["productId", "quantity"],
        properties: {
          productId: { type: "string", minLength: 1, maxLength: 60, description: "A product id from search_products." },
          quantity: { type: "integer", minimum: 1, maximum: 5, description: "How many packs." },
        },
      },
    },
    fulfillment: { type: "string", enum: ["pickup", "delivery"], description: "\"pickup\" at the pharmacy, or \"delivery\" to the visitor's zone." },
    date: { type: "string", format: "date", description: "The pickup or delivery date, YYYY-MM-DD. Not a Sunday." },
    deliveryZone: { type: "string", enum: info.zones.map((zone) => zone.id), description: "Delivery only: the zone id to deliver to." },
    deliveryWindow: { type: "string", enum: info.deliveryWindows.map((window) => window.id), description: "Delivery only: the window id." },
  };
}

/** Required fields of an order request. */
export const ORDER_REQUEST_REQUIRED = ["items", "fulfillment", "date"];

/**
 * Today's date in both forms, in the service time zone.
 *
 * @param {Date} [now] - The current instant.
 */
export function todayInfo(now = new Date()) {
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now),
    label: new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(now),
  };
}

/**
 * Keep only the fields of an order request, so extra fields never reach the server.
 *
 * @param {object} request - The request as given.
 */
export function pickOrderRequest(request) {
  const picked = { items: request.items, fulfillment: request.fulfillment, date: request.date };
  if (request.fulfillment === "delivery") {
    picked.deliveryZone = request.deliveryZone;
    picked.deliveryWindow = request.deliveryWindow;
  }
  return picked;
}
