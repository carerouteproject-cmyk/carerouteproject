/**
 * Booking for a partner site's visitor on a site's real page.
 *
 * When another site's assistant (CareRoute) asks a site to book something, the site's
 * booking window (public/bridge/*-window.js, with kit/partner-page-window.js) shows the
 * site's own page inside itself, with what to book in the hash:
 * #partner-booking&key=value&… The page fills its own form from it, the visitor finishes
 * there, and the page tells the window it booked. The window returns only the code and
 * public details to the calling assistant: never what the visitor typed.
 *
 * Both functions do nothing unless the page runs in a frame of a window on its own
 * origin, so no other site can drive a page or read a receipt this way.
 */

/** The protocol name of the messages between a page and its booking window. */
export const PARTNER_BOOKING_PROTOCOL = "careroute-partner-booking/v1";

/** The hash prefix that marks a partner's booking. */
const PREFIX = "partner-booking";

/**
 * The parent window, when this page runs inside its own site's booking window.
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
 * The partner's request from the page's hash, or null on a normal visit. Each site
 * checks the values it reads, as it would any visitor's input.
 *
 * @returns The hash's values.
 */
export function partnerBookingParams(): URLSearchParams | null {
  if (!bookingWindow()) {
    return null;
  }
  const hash = window.location.hash.slice(1);
  if (!hash.startsWith(PREFIX)) {
    return null;
  }
  return new URLSearchParams(hash.slice(PREFIX.length).replace(/^&/, ""));
}

/**
 * Tell the booking window the booking is made.
 *
 * @param receipt - The site's receipt: code and public details, no name or phone.
 */
export function reportPartnerBooking(receipt: object): void {
  bookingWindow()?.postMessage({ protocol: PARTNER_BOOKING_PROTOCOL, type: "booked", receipt }, window.location.origin);
}
