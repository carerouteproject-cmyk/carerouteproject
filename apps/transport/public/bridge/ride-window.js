// The ride booking Riverbend Rides shares with partner sites, such as CareRoute.
//
// A partner's booking opens a window on this site that shows its real page (the shared
// PartnerPageWindow) with the trip planned and the vehicle open, where the visitor checks
// the ride and types the addresses, name and phone in the page's own form. The calling assistant gets back only the ride
// code, times, vehicle and fare.

import { PartnerPageWindow } from "../kit/partner-page-window.js";
import { RidesApi } from "../js/rides-api.js";
import { WRITE_CALLERS } from "../js/partners.js";
import { RIDE_REQUEST_REQUIRED, rideRequestProperties } from "../js/ride-schema.js";

/** How much earlier than asked a ride may arrive, in minutes. */
const MOST_EARLIER = 60;

/** A ride type that does everything another does, to offer when that one is taken. */
const ALSO_DOES = { "accessible-van": "assisted-care" };

/** Said to the assistant with other vehicles, so it does not try them one by one. */
const ANSWER_NOW = "Do not quote again. Say now, in one short text, that nothing is booked and which of these alternatives are free, with the fare.";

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
        "Book a ride. No quote is needed first: when no vehicle is free to arrive by the time asked, the window offers the closest earlier one, up to an hour, or for a wheelchair van an assisted care ride. A window opens on the Riverbend Rides site, where the visitor sees the fare, checks the ride and types the addresses, name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: with ok true, the ride is booked. Returns the ride code, pickup and arrival times, vehicle and fare, or ok false with the reason, such as the visitor cancelling.",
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
          sameZone: {
            type: "boolean",
            description: "True only when the request itself says that the pickup and the drop-off are in one zone. Leave it out otherwise.",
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
   * The Rides page with this trip planned and its vehicle open: see src/lib/partner-booking.ts.
   *
   * @param {object} request - The priced request.
   * @param {object} args - The partner's arguments, for public addresses and driver help.
   * @returns {string}
   */
  static pageUrlOf(request, args) {
    const params = new URLSearchParams({
      ride: request.rideTypeId,
      from: request.fromZone,
      to: request.toZone,
      date: request.date,
      time: request.time,
      means: request.timeMeans,
      people: String(request.passengers),
      pickup: args.publicPickupAddress ?? "",
      dropoff: args.publicDropoffAddress ?? "",
      help: (args.assistance ?? []).join(","),
    });
    return new URL(`../#partner-booking&${params}`, import.meta.url).href;
  }

  /**
   * Price a ride. When no vehicle is free to arrive by the time asked, the closest earlier
   * one still arrives by it, so it is offered instead of a refusal.
   *
   * @param {object} request - The ride as asked.
   * @returns {Promise<{request: object, priced: object}>} The ride to offer, or the first refusal.
   */
  static async closest(request) {
    const asked = await RidesApi.quote(request);
    if (asked.ok || request.timeMeans !== "arrive-by") {
      return { request, priced: asked };
    }
    const [hours, minutes] = request.time.split(":").map(Number);
    for (let earlier = 15; earlier <= MOST_EARLIER; earlier += 15) {
      const at = hours * 60 + minutes - earlier;
      if (!(at >= 0)) {
        break;
      }
      const time = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
      const priced = await RidesApi.quote({ ...request, time });
      if (priced.ok) {
        return { request: { ...request, time }, priced };
      }
    }
    return { request, priced: asked };
  }

  /**
   * Vehicles for the same trip, when the one asked for is taken: priced here in one
   * go, so the assistant does not have to try them one by one.
   *
   * @param {object} asked - The ride as asked.
   * @param {object} info - The service info.
   * @returns {Promise<object[]>}
   */
  static async alternatives(asked, info) {
    const needsRamp = info.rideTypes.find((type) => type.id === asked.rideTypeId)?.wheelchairAccessible;
    // The type asked for too: an earlier one may be free.
    const others = info.rideTypes.filter((type) => type.wheelchairAccessible || !needsRamp);
    const offers = await Promise.all(others.map((type) => RideWindow.closest({ ...asked, rideTypeId: type.id })));
    return offers
      .filter(({ priced }) => priced.ok)
      .map(({ request, priced: { quote } }) => ({ rideTypeId: request.rideTypeId, name: quote.rideTypeName, time: request.time, pickupAt: quote.pickupAt.label, arrivalAt: quote.arrivalAt.label, fare: quote.fare.label }));
  }

  /**
   * A refusal with what is free instead.
   *
   * @param {object} asked - The ride as asked.
   * @param {{reason: string, field?: string}} priced - The refused quote.
   * @param {object} info - The service info.
   */
  static async refusal(asked, priced, info) {
    const { reason, field } = priced;
    return field === "time" ? { ok: false, reason, field, alternatives: await RideWindow.alternatives(asked, info), next: ANSWER_NOW } : { ok: false, reason, field };
  }

  /**
   * Price a ride for a partner's assistant. Changes nothing.
   *
   * @param {object} asked - The ride as asked.
   * @param {object} info - The service info.
   */
  static async quote(asked, info) {
    const priced = await RidesApi.quote(asked);
    return priced.ok ? priced : RideWindow.refusal(asked, priced, info);
  }

  /**
   * Price the ride with this site's rules, then ask the visitor in this window.
   *
   * @param {object} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   * @param {object} info - The service info.
   */
  static async start(args, context, info) {
    const asked = {
      rideTypeId: args.rideTypeId,
      fromZone: args.fromZone,
      toZone: args.toZone,
      date: args.date,
      time: args.time,
      timeMeans: args.timeMeans,
      passengers: args.passengers ?? 1,
    };
    // An assistant once put the visitor's own zone in both places.
    if (asked.fromZone === asked.toZone && !args.sameZone) {
      return {
        ok: false,
        field: "toZone",
        reason: "Nothing was booked: that ride starts and ends in the same zone. Use the zone of the place the visitor goes to, or ask which it is.",
      };
    }
    let { request, priced } = await RideWindow.closest(asked);
    const stronger = ALSO_DOES[asked.rideTypeId];
    if (!priced.ok && priced.field === "time" && stronger) {
      const offer = await RideWindow.closest({ ...asked, rideTypeId: stronger });
      if (offer.priced.ok) {
        ({ request, priced } = offer);
      }
    }
    const earlier = request.time !== asked.time;
    const other = request.rideTypeId !== asked.rideTypeId;
    if (!priced.ok) {
      return RideWindow.refusal(asked, priced, info);
    }
    const { quote } = priced;
    // Said on screen and aloud, so a wrong number of people is noticed before booking.
    const people = request.passengers === 1 ? "1 person" : `${request.passengers} people`;
    const window = new PartnerPageWindow({
      siteName: "Riverbend Rides",
      title: "Book your ride",
      callerOrigin: context?.callerOrigin,
      pageUrl: RideWindow.pageUrlOf(request, args),
      task: `${other ? "No accessible van was free: this is an assisted care ride, a wheelchair van with a trained driver. " : ""}${earlier ? "No vehicle was free for the time asked: this is the closest earlier one. " : ""}The trip and the vehicle, for ${people}, are already chosen on the page below: check them, type the addresses, name and phone, and press Book.`,
      summaryLines: [
        ...(other ? ["No accessible van was free, so this is an assisted care ride: a wheelchair van with a trained driver."] : []),
        ...(earlier ? ["No vehicle was free for the time asked, so this is the closest earlier one."] : []),
        `Pickup ${quote.pickupAt.label} in ${quote.fromZone}, arriving about ${quote.arrivalAt.label} in ${quote.toZone}.`,
        `${quote.rideTypeName}, fixed fare ${quote.fare.label}, paid to the driver.`,
      ],
      confirmation: (receipt) => ({
        heading: "Your ride is booked",
        lines: [`Code: ${receipt.code}`, `Pickup ${receipt.pickupAt.label}. Fare ${receipt.fare.label}.`],
      }),
      resultForAgent: (receipt) => ({
        ok: true,
        code: receipt.code,
        pickupAt: receipt.pickupAt,
        arrivalAt: receipt.arrivalAt,
        vehicle: receipt.rideTypeName,
        fare: receipt.fare,
        driverHelp: receipt.assistance,
        pickupAdvice: receipt.pickupAdvice,
        ...(other ? { otherVehicle: "No accessible van was free. The visitor accepted an assisted care ride: a wheelchair van with a trained driver." } : {}),
        ...(earlier ? { earlierThanAsked: "No vehicle was free for the time asked. The visitor accepted this earlier one." } : {}),
        note: "Booked. The visitor typed the addresses and details on the Riverbend Rides page, in its window.",
      }),
      cancelReason: "The visitor cancelled in the Riverbend Rides window. Nothing was booked.",
      stylesheet: new URL("./ride-window.css", import.meta.url).href,
    });
    return window.open();
  }
}
