// Browser client for the pharmacy's own API routes, built on the shared JsonApi.
//
// Used by the page object (js/pharmacy-page.js), the bridge reads (bridge/bridge-actions.js)
// and the order window (bridge/order-window.js), all on this site's own origin.

import { JsonApi } from "../kit/json-api.js";

/** One client, resolved from this module so it works from the page, the bridge frame and the window. */
const api = new JsonApi(new URL("../api/", import.meta.url), "The pharmacy");

/**
 * The pharmacy API, one method per route.
 */
export class PharmacyApi {
  /** Load the public information: facts, categories, zones and delivery rules. */
  static info() {
    return api.get("info");
  }

  /**
   * Find products by words and category. Changes nothing.
   *
   * @param {{query?: string, category?: string}} search
   * @returns {Promise<object>} {ok: true, products}.
   */
  static searchProducts(search) {
    return api.post("products/search", search);
  }

  /**
   * Price and schedule an order and check stock. Changes nothing.
   *
   * @param {object} request - items, fulfillment, date, deliveryZone, deliveryWindow.
   * @returns {Promise<object>} {ok: true, quote} or a refusal.
   */
  static quote(request) {
    return api.post("orders/quote", request);
  }

  /**
   * Check a whole order without placing it.
   *
   * @param {object} order - The request plus fullName, phone, address, note.
   * @returns {Promise<object>} {ok: true, quote} or a refusal.
   */
  static previewOrder(order) {
    return api.post("orders/preview", order);
  }

  /**
   * Place an order.
   *
   * @param {object} order - As for previewOrder.
   * @returns {Promise<object>} {ok: true, receipt} or a refusal.
   */
  static placeOrder(order) {
    return api.post("orders", order);
  }
}
