/**
 * GET /.well-known/careroute-bookings.json — how to ask about a booking made here, and the
 * public key that checks its signed receipt (see @careroute/agent-kit/bookings).
 */
import { bookingsDescription } from "@careroute/agent-kit/bookings";

export const dynamic = "force-dynamic";

export const GET = () => bookingsDescription();
