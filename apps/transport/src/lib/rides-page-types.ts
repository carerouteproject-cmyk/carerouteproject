/**
 * TypeScript view of the browser page object in public/js/rides-page.js.
 * Keep it in step with the module.
 */
import type { RideQuote, RideReceipt, RidesInfo } from "@/server/rides-types";

/** A refusal from the service: nothing changed. */
export interface Refusal {
  ok: false;
  reason: string;
  field?: string;
}

/** A ride request: zones and times, no personal data. */
export interface RideRequest {
  rideTypeId: string;
  fromZone: string;
  toZone: string;
  date: string;
  time: string;
  timeMeans: "pickup" | "arrive-by";
  passengers: number;
}

/** A booking: the request plus what the visitor types. */
export interface RideBooking extends RideRequest {
  pickupAddress: string;
  dropoffAddress: string;
  fullName: string;
  phone: string;
  assistance: string[];
  note: string;
}

/** The trip planned on the page. The zones are null until the visitor chooses them. */
export interface Trip extends Omit<RideRequest, "rideTypeId" | "fromZone" | "toZone"> {
  fromZone: string | null;
  toZone: string | null;
}

/** A trip with one ride type: its price and times, or why it cannot be booked. */
export interface RideOption {
  rideTypeId: string;
  /** The trip it was priced for. */
  trip: Trip;
  quote: RideQuote | null;
  refusal: string | null;
}

/** The immutable snapshot React renders. */
export interface RidesSnapshot {
  version: number;
  info: RidesInfo;
  trip: Trip;
  options: RideOption[];
  chosenId: string | null;
  lastRide: RideReceipt | null;
}

/** The page object's public surface. */
export interface RidesPage {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RidesSnapshot;
  planTrip(changes: Partial<Trip>, chosenId?: string | null): Promise<void>;
  chooseRide(rideTypeId: string | null): void;
  showQuote(request: RideRequest): Promise<({ ok: true; quote: RideQuote } | Refusal) & { version: number }>;
  book(booking: RideBooking): Promise<{ ok: true; receipt: RideReceipt } | Refusal>;
}

/** The module's exports. */
export interface RidesPageModule {
  App: {
    ready(info?: RidesInfo): Promise<RidesPage>;
  };
}
