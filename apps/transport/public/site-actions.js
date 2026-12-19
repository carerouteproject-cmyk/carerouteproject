// Registers the rides page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a RidesPage method; the rules run on the server.

import { App } from "./js/rides-page.js";
import { RIDE_REQUEST_REQUIRED, rideRequestProperties } from "./js/ride-schema.js";

/**
 * The rides site's actions.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getRidesInfoAction());
    actions.register(SiteActions.quoteRideAction());
    actions.register(SiteActions.showQuoteAction());
    actions.register(SiteActions.bookRideAction());
  }

  /** The ride request schema, with the page's ids as enums. */
  static requestSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: RIDE_REQUEST_REQUIRED,
      properties: rideRequestProperties(App.page.info),
    };
  }

  /** Read the service's facts, ride types, zones, today's date and the page. */
  static getRidesInfoAction() {
    return {
      name: "get_rides_info",
      description:
        "Read the ride service's hours, phone, ride types (wheelchair access, passengers, fare rule), zones, the help drivers give, today's date, the trip planned on the page and the visitor's own last ride. Changes nothing. Call it first in each turn that needs any of these.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** Price a ride without changing the page. */
  static quoteRideAction() {
    return {
      name: "quote_ride",
      description:
        "Price a ride between two zones and check a vehicle is free. Returns the pickup and arrival times, travel minutes and the fixed fare, or ok false with a reason, such as every vehicle being busy. Changes nothing on the page.",
      effect: "read",
      inputSchema: SiteActions.requestSchema(),
      execute: (args) => App.page.quote(args),
    };
  }

  /** Show a ride on the page's map, with its price. */
  static showQuoteAction() {
    return {
      name: "show_ride_quote",
      description:
        "Call it only when the visitor asks to see the ride on the page. Prices the ride like website_quote_ride and shows it on the page: the route on the map, the price of every ride type and this one open, replacing what was there. Returns the quote and the new version.",
      effect: "write",
      inputSchema: SiteActions.requestSchema(),
      execute: (args) => App.page.showQuote(args),
    };
  }

  /** Book one ride, after the visitor confirms. */
  static bookRideAction() {
    const schema = SiteActions.requestSchema();
    return {
      name: "book_ride",
      description:
        "Book a ride the visitor asked for. Quote it first with website_quote_ride and tell the visitor the fare. Ask for the pickup and drop-off street addresses, the passenger's full name and a phone number, and once whether they need help from the driver. The browser asks the visitor to confirm. Returns the ride code, pickup time and fare, or ok false with the service's reason.",
      effect: "irreversible",
      inputSchema: {
        ...schema,
        required: [...RIDE_REQUEST_REQUIRED, "pickupAddress", "dropoffAddress", "fullName", "phone"],
        properties: {
          ...schema.properties,
          pickupAddress: { type: "string", minLength: 5, maxLength: 120, description: "Street address of the pickup, as the visitor gave it." },
          dropoffAddress: { type: "string", minLength: 5, maxLength: 120, description: "Street address of the drop-off, as the visitor gave it." },
          fullName: { type: "string", minLength: 1, maxLength: 100, description: "The passenger's full name, as the visitor gave it." },
          phone: { type: "string", minLength: 1, maxLength: 30, description: "A phone number the driver can call, as the visitor gave it." },
          assistance: {
            type: "array",
            maxItems: 4,
            items: { type: "string", enum: App.page.assistanceIds() },
            description: "Driver help ids from website_get_rides_info that the visitor asked for. Empty when none.",
          },
          note: { type: "string", maxLength: 300, description: "Optional note for the driver, in the visitor's words, such as a gate code." },
        },
      },
      execute: (args) => App.page.book(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
