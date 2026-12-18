/**
 * Data shapes the rides server returns. No server-only code, so client components can
 * import the types.
 */
import type { MomentInfo } from "@careroute/domain";
import type { RIDES_FACTS } from "@careroute/domain/transport";

/** A ride type as the public catalog shows it. */
export interface PublicRideType {
  id: string;
  name: string;
  description: string;
  wheelchairAccessible: boolean;
  maxPassengers: number;
  baseFareCents: number;
  perMinuteCents: number;
}

/** The rides service's public information. */
export interface RidesInfo {
  facts: typeof RIDES_FACTS;
  rideTypes: PublicRideType[];
  zones: Array<{ id: string; name: string }>;
  assistance: Array<{ id: string; name: string }>;
}

/** An amount in both forms. */
export interface AmountInfo {
  cents: number;
  label: string;
}

/** A priced, available ride. It holds no addresses or personal data. */
export interface RideQuote {
  rideTypeId: string;
  rideTypeName: string;
  fromZone: string;
  toZone: string;
  passengers: number;
  pickupAt: MomentInfo;
  arrivalAt: MomentInfo;
  travelMinutes: number;
  fare: AmountInfo;
}

/** What a successful booking returns. It holds no addresses or personal data. */
export interface RideReceipt extends RideQuote {
  code: string;
  assistance: string[];
  pickupAdvice: string;
}
