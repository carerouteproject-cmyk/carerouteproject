// Browser client for the rides service's own API routes, built on the shared JsonApi.
//
// Used by the page object (js/rides-page.js), the bridge reads (bridge/bridge-actions.js)
// and the booking window (bridge/ride-window.js), all on this site's own origin.

import { JsonApi } from "../kit/json-api.js";

/** One client, resolved from this module so it works from the page, the bridge frame and the window. */
const api = new JsonApi(new URL("../api/", import.meta.url), "Riverbend Rides");

/**
 * The rides API, one method per route.
 */
export class RidesApi {
  /** Load the public information: facts, ride types, zones and driver help. */
  static info() {
    return api.get("info");
  }

  /**
   * Price a ride and check a vehicle is free. Changes nothing.
   *
   * @param {object} request - rideTypeId, fromZone, toZone, date, time, timeMeans, passengers.
   * @returns {Promise<object>} {ok: true, quote} or a refusal.
   */
  static quote(request) {
    return api.read("quote", request);
  }

  /**
   * Book a ride.
   *
   * @param {object} booking - The request plus addresses, name, phone, assistance and note.
   * @returns {Promise<object>} {ok: true, receipt} or a refusal.
   */
  static book(booking) {
    return api.post("rides", booking);
  }
}
