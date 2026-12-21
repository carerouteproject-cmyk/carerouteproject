/**
 * Riverbend Rides' side of a partner's booking on its real page (see
 * @careroute/agent-kit/partner-booking): which ride the partner asked for.
 */
import { partnerBookingParams } from "@careroute/agent-kit/partner-booking";
import type { Trip } from "./rides-page-types";

export { reportPartnerBooking } from "@careroute/agent-kit/partner-booking";

/** The ride a partner asked to book. */
export interface PartnerRideRequest {
  rideTypeId: string;
  trip: Trip;
  /** Public addresses only, such as the clinic's; never a home address. */
  pickupAddress: string;
  dropoffAddress: string;
  /** Driver help the partner's visitor asked for, preselected in the form. */
  assistance: string[];
}

/** A short id, such as a zone or a ride type. */
const ID = /^[a-z0-9-]{2,40}$/;

/**
 * The partner's request, or null on a normal visit.
 *
 * @returns The request.
 */
export function readPartnerRide(): PartnerRideRequest | null {
  const params = partnerBookingParams();
  if (!params) {
    return null;
  }
  const get = (name: string) => params.get(name) ?? "";
  const timeMeans = get("means");
  const passengers = Number(get("people") || "1");
  if (
    !ID.test(get("ride")) ||
    !ID.test(get("from")) ||
    !ID.test(get("to")) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(get("date")) ||
    !/^\d{2}:\d{2}$/.test(get("time")) ||
    (timeMeans !== "pickup" && timeMeans !== "arrive-by") ||
    !Number.isInteger(passengers) ||
    passengers < 1 ||
    passengers > 8
  ) {
    return null;
  }
  return {
    rideTypeId: get("ride"),
    trip: { fromZone: get("from"), toZone: get("to"), date: get("date"), time: get("time"), timeMeans: timeMeans as Trip["timeMeans"], passengers },
    pickupAddress: get("pickup").slice(0, 120),
    dropoffAddress: get("dropoff").slice(0, 120),
    assistance: get("help")
      .split(",")
      .filter((help) => ID.test(help)),
  };
}
