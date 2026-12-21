/**
 * Booking for a partner site's visitor on the clinic's real page.
 *
 * When another site's assistant (CareRoute) asks the clinic to book a time, the clinic's
 * booking window (public/bridge/booking-window.js) shows this page inside itself, with
 * a hash such as #partner-booking&slot=…&doctor=…&specialty=…&day=2026-12-28. The page
 * then opens that doctor's day with the time chosen, and the visitor finishes the booking
 * in the page's own form. Once booked, the page tells the window, which returns only the
 * appointment code and times to the calling assistant: never the patient's details.
 *
 * Messages go only to a parent on this same origin (the window), never to another site.
 */
import type { BookingReceipt } from "@/server/clinic-types";

/** The protocol name of the messages between the page and its booking window. */
export const PARTNER_BOOKING_PROTOCOL = "careroute-partner-booking/v1";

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
 * The parent window, when this page runs inside the clinic's own booking window.
 *
 * @returns The window, or null on a normal visit.
 */
function bookingWindow(): Window | null {
  if (typeof window === "undefined" || window.parent === window) {
    return null;
  }
  try {
    // Reading location throws for a parent on another origin: that is not our window.
    return window.parent.location.origin === window.location.origin ? window.parent : null;
  } catch {
    return null;
  }
}

/**
 * The partner's request from the page's hash, or null on a normal visit.
 *
 * @returns The request.
 */
export function readPartnerBooking(): PartnerBookingRequest | null {
  if (!bookingWindow()) {
    return null;
  }
  const hash = window.location.hash.slice(1);
  if (!hash.startsWith("partner-booking")) {
    return null;
  }
  const params = new URLSearchParams(hash.slice("partner-booking".length).replace(/^&/, ""));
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

/**
 * Tell the booking window the appointment is booked.
 *
 * @param receipt - The clinic's receipt: code, time, doctor. It holds no name or phone.
 */
export function reportPartnerBooking(receipt: BookingReceipt): void {
  bookingWindow()?.postMessage({ protocol: PARTNER_BOOKING_PROTOCOL, type: "booked", receipt }, window.location.origin);
}
