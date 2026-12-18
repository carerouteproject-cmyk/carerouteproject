// Browser client for the clinic's own API routes, built on the shared JsonApi.
//
// Used by the page object (js/clinic-page.js), the bridge reads (bridge/bridge-actions.js)
// and the booking window (bridge/booking-window.js), all on the clinic's own origin.

import { JsonApi } from "../kit/json-api.js";

/** One client, resolved from this module so it works from the page, the bridge frame and the window. */
const api = new JsonApi(new URL("../api/", import.meta.url), "The clinic");

/**
 * The clinic's API, one method per route.
 */
export class ClinicApi {
  /** Load the public catalog: facts, specialties and doctors. */
  static catalog() {
    return api.get("catalog");
  }

  /**
   * Search free appointment times. Changes nothing.
   *
   * @param {{specialtyId?: string, doctorId?: string, fromDate: string, toDate: string, stepFreeOnly?: boolean}} search
   * @returns {Promise<object>} {ok: true, slots, truncated} or a refusal.
   */
  static searchSlots(search) {
    return api.read("slots/search", search);
  }

  /**
   * Check that a slot can be booked, and describe the booking, without making it.
   * A read with no personal data: the booking checks the name and phone.
   *
   * @param {{slotId: string, accessNeeds?: string[]}} check - The slot and access support.
   * @returns {Promise<object>} {ok: true, summary} or a refusal.
   */
  static checkSlot(check) {
    return api.read("appointments/check", { slotId: check.slotId, accessNeeds: check.accessNeeds ?? [] });
  }

  /**
   * Book an appointment.
   *
   * @param {object} booking - slotId, fullName, phone, accessNeeds, note.
   * @returns {Promise<object>} {ok: true, receipt} or a refusal.
   */
  static book(booking) {
    return api.post("appointments", booking);
  }
}
