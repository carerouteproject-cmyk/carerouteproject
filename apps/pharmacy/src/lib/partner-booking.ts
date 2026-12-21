/**
 * Riverbend Pharmacy's side of a partner's order on its real page (see
 * @careroute/agent-kit/partner-booking): which products and how the partner asked.
 */
import { partnerBookingParams } from "@careroute/agent-kit/partner-booking";
import type { OrderRequest } from "./pharmacy-page-types";

export { reportPartnerBooking } from "@careroute/agent-kit/partner-booking";

/** A short id, such as a product, a zone or a delivery window. */
const ID = /^[a-z0-9-]{2,60}$/;

/**
 * The partner's order, or null on a normal visit. The delivery address is never in it:
 * the visitor types it on the page.
 *
 * @returns The order request.
 */
export function readPartnerOrder(): OrderRequest | null {
  const params = partnerBookingParams();
  if (!params) {
    return null;
  }
  const items = (params.get("items") ?? "")
    .split(",")
    .map((pair) => pair.split(":"))
    .filter(([id, quantity]) => ID.test(id ?? "") && /^\d{1,2}$/.test(quantity ?? ""))
    .map(([id, quantity]) => ({ productId: id!, quantity: Number(quantity) }))
    .filter((item) => item.quantity >= 1)
    .slice(0, 10);
  const fulfillment = params.get("fulfillment");
  const date = params.get("date") ?? "";
  if (!items.length || (fulfillment !== "pickup" && fulfillment !== "delivery") || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  if (fulfillment === "pickup") {
    return { items, fulfillment, date };
  }
  const deliveryZone = params.get("zone") ?? "";
  const deliveryWindow = params.get("window") ?? "";
  if (!ID.test(deliveryZone) || !ID.test(deliveryWindow)) {
    return null;
  }
  return { items, fulfillment, date, deliveryZone, deliveryWindow };
}
