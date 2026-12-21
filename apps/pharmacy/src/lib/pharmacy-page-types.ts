/**
 * TypeScript view of the browser page object in public/js/pharmacy-page.js.
 * Keep it in step with the module.
 */
import type { AmountInfo, OrderQuote, OrderReceipt, PharmacyInfo, PublicProduct } from "@/server/pharmacy-types";

/** A refusal from the pharmacy: nothing changed. */
export interface Refusal {
  ok: false;
  reason: string;
  field?: string;
}

/** One basket line. */
export interface BasketLine {
  productId: string;
  name: string;
  price: AmountInfo;
  requiresPrescription: boolean;
  quantity: number;
}

/** An order request: no personal data. */
export interface OrderRequest {
  items: Array<{ productId: string; quantity: number }>;
  fulfillment: "pickup" | "delivery";
  date: string;
  deliveryZone?: string;
  deliveryWindow?: string;
}

/** An order: the request plus the visitor's details. */
export interface OrderInput extends OrderRequest {
  fullName: string;
  phone: string;
  address: string;
  note: string;
}

/** The immutable snapshot React renders. */
export interface PharmacySnapshot {
  version: number;
  info: PharmacyInfo;
  results: { criteria: { query?: string; category?: string } | null; products: PublicProduct[] };
  basket: BasketLine[];
  lastOrder: OrderReceipt | null;
}

/** The page object's public surface. */
export interface PharmacyPage {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PharmacySnapshot;
  showProducts(search: { query?: string; category?: string }): Promise<{ ok: true; products: PublicProduct[] }>;
  setBasketItem(change: { productId: string; quantity: number }): Promise<{ ok: true } | Refusal>;
  basketItems(): Array<{ productId: string; quantity: number }>;
  /** Fill the basket with a partner site's order only (see src/lib/partner-booking.ts). */
  startPartnerOrder(items: Array<{ productId: string; quantity: number }>): Promise<{ ok: true } | Refusal>;
  quote(request: OrderRequest): Promise<{ ok: true; quote: OrderQuote } | Refusal>;
  placeOrder(order: OrderInput): Promise<{ ok: true; receipt: OrderReceipt } | Refusal>;
}

/** The module's exports. */
export interface PharmacyPageModule {
  App: {
    ready(info?: PharmacyInfo): Promise<PharmacyPage>;
  };
}
