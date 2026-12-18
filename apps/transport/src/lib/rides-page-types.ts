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

/** What the page's quote panel shows. */
export interface QuotePanel {
  request: RideRequest | null;
  quote: RideQuote | null;
  refusal: string | null;
}

/** The immutable snapshot React renders. */
export interface RidesSnapshot {
  version: number;
  info: RidesInfo;
  panel: QuotePanel;
  lastRide: RideReceipt | null;
}

/** The page object's public surface. */
export interface RidesPage {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RidesSnapshot;
  showQuote(request: RideRequest): Promise<({ ok: true; quote: RideQuote } | Refusal) & { version: number }>;
  book(booking: RideBooking): Promise<{ ok: true; receipt: RideReceipt } | Refusal>;
}

/** The module's exports. */
export interface RidesPageModule {
  App: {
    ready(info?: RidesInfo): Promise<RidesPage>;
  };
}
