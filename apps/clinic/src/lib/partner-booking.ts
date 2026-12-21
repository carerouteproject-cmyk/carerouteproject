/**
 * The clinic's side of a partner's booking on its real page (see
 * @careroute/agent-kit/partner-booking): which time the partner asked for.
 */
import { partnerBookingParams } from "@careroute/agent-kit/partner-booking";

export { reportPartnerBooking } from "@careroute/agent-kit/partner-booking";

/** The time a partner asked to book. */
export interface PartnerBookingRequest {
  slotId: string;
  doctorId: string;
  specialtyId: string;
  /** The day, as YYYY-MM-DD in the clinic's time zone. */
  day: string;
  /** Access support the partner's visitor asked for, preselected in the form. */
  accessNeeds: string[];
}

/**
 * The partner's request, or null on a normal visit.
 *
 * @returns The request.
 */
export function readPartnerBooking(): PartnerBookingRequest | null {
  const params = partnerBookingParams();
  if (!params) {
    return null;
  }
  const slotId = params.get("slot") ?? "";
  const doctorId = params.get("doctor") ?? "";
  const specialtyId = params.get("specialty") ?? "";
  const day = params.get("day") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(slotId) || !/^[a-z0-9-]{2,60}$/.test(doctorId) || !/^[a-z-]{2,40}$/.test(specialtyId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return null;
  }
  const accessNeeds = (params.get("needs") ?? "").split(",").filter((need) => /^[a-z-]{2,30}$/.test(need));
  return { slotId, doctorId, specialtyId, day, accessNeeds };
}
