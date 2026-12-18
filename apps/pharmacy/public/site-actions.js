// Registers the pharmacy page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a PharmacyPage method; the rules run on the server.

import { App } from "./js/pharmacy-page.js";
import { ORDER_REQUEST_REQUIRED, orderRequestProperties } from "./js/order-schema.js";

/**
 * The pharmacy's actions.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getPharmacyInfoAction());
    actions.register(SiteActions.searchProductsAction());
    actions.register(SiteActions.showProductsAction());
    actions.register(SiteActions.updateBasketAction());
    actions.register(SiteActions.quoteOrderAction());
    actions.register(SiteActions.placeOrderAction());
  }

  /** The search arguments. */
  static searchSchema() {
    return {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", maxLength: 80, description: "Words from the product's name or use, such as \"pain\" or \"eye drops\"." },
        category: { type: "string", enum: App.page.categoryIds(), description: "A category id from website_get_pharmacy_info." },
      },
    };
  }

  /** The order request schema. */
  static requestSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ORDER_REQUEST_REQUIRED,
      properties: orderRequestProperties(App.page.info),
    };
  }

  /** Read the pharmacy's facts, today's date, the basket and the page. */
  static getPharmacyInfoAction() {
    return {
      name: "get_pharmacy_info",
      description:
        "Read the pharmacy's address, hours, accessibility, prescription policy, product categories, delivery zones, windows and fee, today's date, the products shown on the page, the basket and the visitor's own last order. Changes nothing. Call it first in each turn that needs any of these: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** Find products without changing the page. */
  static searchProductsAction() {
    return {
      name: "search_products",
      description:
        "Find medicines and health products by words or category. Returns each product's id, name, use, pack, price, whether it needs a prescription and its availability. Changes nothing on the page.",
      effect: "read",
      inputSchema: SiteActions.searchSchema(),
      execute: (args) => App.page.findProducts(args),
    };
  }

  /** Show products in the page's results panel. */
  static showProductsAction() {
    return {
      name: "show_products",
      description:
        "Call it only when the visitor asks to see products on the page. Runs the same search as website_search_products and shows the results on the page, replacing what was there.",
      effect: "write",
      inputSchema: SiteActions.searchSchema(),
      execute: (args) => App.page.showProducts(args),
    };
  }

  /** Change the page's basket. */
  static updateBasketAction() {
    return {
      name: "update_basket",
      description:
        "Set how many packs of one product are in the page's basket, when the visitor asks. Quantity 0 removes it. Returns the whole basket, or ok false with a reason, such as the product being out of stock.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["productId", "quantity"],
        properties: {
          productId: { type: "string", minLength: 1, maxLength: 60, description: "A product id from website_search_products." },
          quantity: { type: "integer", minimum: 0, maximum: 5, description: "Packs to have in the basket; 0 removes the product." },
        },
      },
      execute: (args) => App.page.setBasketItem(args),
    };
  }

  /** Price an order without changing anything. */
  static quoteOrderAction() {
    return {
      name: "quote_order",
      description:
        "Price and schedule an order: the items' total, the delivery fee, the total, when it is ready or delivered, and whether a prescription check is needed. Also checks stock and delivery room. Changes nothing. Use the basket's items unless the visitor names others.",
      effect: "read",
      inputSchema: SiteActions.requestSchema(),
      execute: (args) => App.page.quote(args),
    };
  }

  /** Place an order, after the visitor confirms. */
  static placeOrderAction() {
    const schema = SiteActions.requestSchema();
    return {
      name: "place_order",
      description:
        "Place an order the visitor asked for. Quote it first with website_quote_order and tell the visitor the total. Ask for the customer's full name and a phone number, and for delivery the street address. The browser asks the visitor to confirm. Returns the order code, total and when it is ready or delivered, or ok false with the pharmacy's reason.",
      effect: "irreversible",
      inputSchema: {
        ...schema,
        required: [...ORDER_REQUEST_REQUIRED, "fullName", "phone"],
        properties: {
          ...schema.properties,
          fullName: { type: "string", minLength: 1, maxLength: 100, description: "The customer's full name, as the visitor gave it." },
          phone: { type: "string", minLength: 1, maxLength: 30, description: "A phone number the pharmacy can call, as the visitor gave it." },
          address: { type: "string", maxLength: 120, description: "Delivery only: the street address, as the visitor gave it." },
          note: { type: "string", maxLength: 300, description: "Optional note, in the visitor's words, such as a doorbell name." },
        },
      },
      execute: (args) => App.page.placeOrder(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
