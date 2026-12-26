// The actions Riverbend Pharmacy shares with other agent sites, through its action
// bridge. The bridge loads this module in a hidden frame on this site's origin, so these
// actions read the pharmacy's API directly: live stock and prices, never personal data.

import { PharmacyApi } from "../js/pharmacy-api.js";
import { EVERY_SITE } from "../js/partners.js";
import { ORDER_REQUEST_REQUIRED, orderRequestProperties, pickOrderRequest, todayInfo } from "../js/order-schema.js";
import { OrderWindow } from "./order-window.js";

/**
 * Shares the public reads, and the order write, with partner sites.
 */
class BridgeActions {
  /**
   * Register the shared reads and the order window.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static async registerActions(actions) {
    const [info, found] = await Promise.all([PharmacyApi.info(), PharmacyApi.searchProducts({})]);
    actions.register(BridgeActions.getPharmacyInfoAction(info));
    actions.register(BridgeActions.searchProductsAction(info));
    actions.register(BridgeActions.quoteOrderAction(info));
    actions.register(OrderWindow.definition(info, found.products ?? []));
  }

  /**
   * Shared read of the public facts. Same name as the page's action; it leaves out the
   * page's basket and the visitor's own orders.
   *
   * @param {object} info - The pharmacy info.
   */
  static getPharmacyInfoAction(info) {
    return {
      name: "get_pharmacy_info",
      description:
        "Read the pharmacy's address, hours, accessibility, prescription policy, product categories, delivery zones, windows and fee, and today's date. Changes nothing. Not needed to order.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        today: todayInfo(),
        pharmacy: info.facts,
        pharmacyPage: new URL("../", import.meta.url).href,
        categories: info.categories,
        zones: info.zones,
        deliveryWindows: info.deliveryWindows,
        deliveryFee: info.deliveryFee,
        freeDeliveryFrom: info.freeDeliveryFrom,
      }),
    };
  }

  /**
   * Shared product search: the public catalog with live availability.
   *
   * @param {object} info - The pharmacy info.
   */
  static searchProductsAction(info) {
    return {
      name: "search_products",
      description:
        "Find medicines and health products by words or category. Returns each product's id, name, use, pack, price, whether it needs a prescription and its availability. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 80, description: "Words from the product's name or use." },
          category: { type: "string", enum: info.categories.map((item) => item.id), description: "A category id from get_pharmacy_info." },
        },
      },
      execute: (args) => PharmacyApi.searchProducts({ query: args.query, category: args.category }),
    };
  }

  /**
   * Shared quote: the same pricing and scheduling the page runs.
   *
   * @param {object} info - The pharmacy info.
   */
  static quoteOrderAction(info) {
    return {
      name: "quote_order",
      description:
        "Price and schedule an order: the items' total, the delivery fee, the total, when it is ready or delivered, and whether a prescription check is needed. Also checks stock and delivery room. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: { type: "object", additionalProperties: false, required: ORDER_REQUEST_REQUIRED, properties: orderRequestProperties(info) },
      execute: (args) => PharmacyApi.quote(pickOrderRequest(args)),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
