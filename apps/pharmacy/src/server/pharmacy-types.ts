/**
 * Data shapes the pharmacy server returns. No server-only code, so client components
 * can import the types.
 */
import type { MomentInfo } from "@careroute/domain";
import type { PHARMACY_FACTS } from "@careroute/domain/pharmacy";

/** An amount in both forms. */
export interface AmountInfo {
  cents: number;
  label: string;
}

/** The pharmacy's public information. */
export interface PharmacyInfo {
  facts: typeof PHARMACY_FACTS;
  categories: Array<{ id: string; name: string }>;
  zones: Array<{ id: string; name: string }>;
  deliveryWindows: Array<{ id: string; label: string }>;
  deliveryFee: AmountInfo;
  freeDeliveryFrom: AmountInfo;
}

/** A product as a search returns it. Exact stock is shown only when it runs low. */
export interface PublicProduct {
  id: string;
  name: string;
  category: string;
  usedFor: string;
  pack: string;
  requiresPrescription: boolean;
  price: AmountInfo;
  availability: string;
  inStock: boolean;
}

/** A priced, scheduled order. No personal data. */
export interface OrderQuote {
  lines: Array<{ productId: string; name: string; quantity: number; unitPrice: AmountInfo; requiresPrescription: boolean }>;
  items: AmountInfo;
  fee: AmountInfo;
  total: AmountInfo;
  fulfillment: "pickup" | "delivery";
  /** Pickup: when it is ready. Delivery: the window, such as "Sat, Dec 19, 2026, 9:00 AM to 12:00 PM". */
  when: string;
  readyAt: MomentInfo;
  deliveryZone: string | null;
  needsPrescriptionCheck: boolean;
  prescriptionNote: string | null;
}

/** What a placed order returns. No personal data. */
export interface OrderReceipt extends OrderQuote {
  code: string;
  where: string;
}
