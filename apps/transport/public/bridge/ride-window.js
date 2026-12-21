// The ride booking Riverbend Rides shares with partner sites, such as CareRoute.
//
// A partner's booking opens a window on this site, where the visitor checks the ride and
// types the addresses, name and phone. The calling assistant gets back only the ride
// code, times, vehicle and fare.

import { PartnerWindow } from "../kit/partner-window.js";
import { RidesApi } from "../js/rides-api.js";
import { WRITE_CALLERS } from "../js/partners.js";
import { RIDE_REQUEST_REQUIRED, rideRequestProperties } from "../js/ride-schema.js";

/**
 * Shares one write: booking a ride, with this site's own rules.
 */
export class RideWindow {
  /**
   * Describe the shared write.
   *
   * @param {object} info - The service info, for the schema's enums.
   */
  static definition(info) {
    return {
      name: "request_ride",
      description:
        "Book a ride. Call quote_ride first with the same values and tell the visitor the fare. A window opens on the Riverbend Rides site, where the visitor checks the ride and types the addresses, name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: with ok true, the ride is booked. Returns the ride code, pickup and arrival times, vehicle and fare, or ok false with the reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WRITE_CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: RIDE_REQUEST_REQUIRED,
        properties: {
          ...rideRequestProperties(info),
          publicPickupAddress: {
            type: "string",
            maxLength: 120,
            description: "Only when the pickup is a public place, such as a clinic, its address from that site's info. Never a home address.",
          },
          publicDropoffAddress: {
            type: "string",
            maxLength: 120,
            description: "Only when the drop-off is a public place, such as a clinic, its address from that site's info. Never a home address.",
          },
          assistance: {
            type: "array",
            maxItems: 4,
            items: { type: "string", enum: info.assistance.map((option) => option.id) },
            description: "Driver help ids the visitor asked for; they can change them in the window.",
          },
        },
      },
      execute: (args, context) => RideWindow.start(args, context, info),
    };
  }

  /**
   * Price the ride with this site's rules, then ask the visitor in this window.
   *
   * @param {object} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   * @param {object} info - The service info.
   */
  static async start(args, context, info) {
    const request = {
      rideTypeId: args.rideTypeId,
      fromZone: args.fromZone,
      toZone: args.toZone,
      date: args.date,
      time: args.time,
      timeMeans: args.timeMeans,
      passengers: args.passengers ?? 1,
    };
    const priced = await RidesApi.quote(request);
    if (!priced.ok) {
      return { ok: false, reason: priced.reason };
    }
    const { quote } = priced;
    const window = new PartnerWindow({
      siteName: "Riverbend Rides",
      title: "Confirm your ride",
      callerOrigin: context?.callerOrigin,
      detailsNote: "the addresses and the passenger's details",
      summaryLines: [
        `Pickup: ${quote.pickupAt.label}, in ${quote.fromZone}`,
        `Arrival: about ${quote.arrivalAt.label}, in ${quote.toZone}`,
        `Vehicle: ${quote.rideTypeName}, ${quote.passengers} passenger${quote.passengers === 1 ? "" : "s"}`,
        `Fixed fare: ${quote.fare.label}, paid to the driver`,
        info.facts.pickupAdvice,
      ],
      fields: [
        { name: "pickupAddress", label: "Pickup address", autocomplete: "street-address", value: args.publicPickupAddress ?? "" },
        { name: "dropoffAddress", label: "Drop-off address", autocomplete: "off", value: args.publicDropoffAddress ?? "" },
        { name: "fullName", label: "Passenger's full name", autocomplete: "name", maxLength: 80 },
        { name: "phone", label: "Phone number for the driver", type: "tel", autocomplete: "tel", maxLength: 24 },
      ],
      choices: { legend: "Help from the driver (optional)", name: "assistance", items: info.assistance, checked: args.assistance ?? [] },
      confirmLabel: "Book the ride",
      submit: (values) => RidesApi.book({ ...request, ...values, note: "" }),
      confirmation: ({ receipt }) => ({
        heading: "Your ride is booked",
        lines: [`Code: ${receipt.code}`, `Pickup ${receipt.pickupAt.label}. Fare ${receipt.fare.label}.`],
      }),
      resultForAgent: ({ receipt }) => ({
        ok: true,
        code: receipt.code,
        pickupAt: receipt.pickupAt,
        arrivalAt: receipt.arrivalAt,
        vehicle: receipt.rideTypeName,
        fare: receipt.fare,
        driverHelp: receipt.assistance,
        pickupAdvice: receipt.pickupAdvice,
        note: "Booked. The visitor typed the addresses and details in the Riverbend Rides window, which has now closed.",
      }),
      cancelReason: "The visitor cancelled in the Riverbend Rides window. Nothing was booked.",
      stylesheet: new URL("./ride-window.css", import.meta.url).href,
      logo: new URL("./logo.svg", import.meta.url).href,
    });
    return window.open();
  }
}
