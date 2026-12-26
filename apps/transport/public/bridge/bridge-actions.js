// The actions Riverbend Rides shares with other agent sites, through its action bridge.
// The bridge loads this module in a hidden frame on this site's origin, so these
// actions read the rides API directly: live prices and capacity, never personal data.

import { RidesApi } from "../js/rides-api.js";
import { EVERY_SITE } from "../js/partners.js";
import { RIDE_REQUEST_REQUIRED, rideRequestProperties, todayInfo } from "../js/ride-schema.js";
import { RideWindow } from "./ride-window.js";

/**
 * Shares the public reads, and the booking write, with partner sites.
 */
class BridgeActions {
  /**
   * Register the shared reads and the booking window.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static async registerActions(actions) {
    const info = await RidesApi.info();
    actions.register(BridgeActions.getRidesInfoAction(info));
    actions.register(BridgeActions.quoteRideAction(info));
    actions.register(RideWindow.definition(info));
  }

  /**
   * Shared read of the public facts. Same name as the page's action; it leaves out
   * what belongs to one visitor.
   *
   * @param {object} info - The service info.
   */
  static getRidesInfoAction(info) {
    return {
      name: "get_rides_info",
      description:
        "Read the ride service's hours, phone, ride types (wheelchair access, passengers, fare rule), zones, the help drivers give and today's date. Changes nothing. Not needed to quote or book.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        today: todayInfo(),
        service: info.facts,
        ridesPage: new URL("../", import.meta.url).href,
        rideTypes: info.rideTypes,
        zones: info.zones,
        driverHelp: info.assistance,
      }),
    };
  }

  /**
   * Shared read of a price: the same quote the page's action runs. Takes zones only.
   *
   * @param {object} info - The service info.
   */
  static quoteRideAction(info) {
    return {
      name: "quote_ride",
      description:
        "Price a ride between two zones and check a vehicle is free. Returns the pickup and arrival times, travel minutes and the fixed fare, or ok false with a reason and what is free instead: one call is enough. Changes nothing. For an appointment, use timeMeans \"arrive-by\" with its start time.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: RIDE_REQUEST_REQUIRED,
        properties: rideRequestProperties(info),
      },
      execute: (args) => RideWindow.quote({ passengers: 1, ...args }, info),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
