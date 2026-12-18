"use client";
/**
 * Checkout for the basket: pickup or delivery, a price check, then the visitor's details.
 * It calls the same page operations the assistant's quote_order and place_order call.
 */
import { useRef, useState, type FormEvent } from "react";
import type { OrderRequest, PharmacyPage } from "@/lib/pharmacy-page-types";
import type { OrderQuote, PharmacyInfo } from "@/server/pharmacy-types";

/** Tomorrow's date in the service time zone, as YYYY-MM-DD. */
function tomorrow(): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const moment = new Date(`${today}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + 1);
  return moment.toISOString().slice(0, 10);
}

/** Fields that show their refusal under the input; any other refusal shows at the top. */
const INLINE_FIELDS = ["date", "deliveryZone", "deliveryWindow", "fullName", "phone", "address"];

export function CheckoutForm({ page, info }: { page: PharmacyPage; info: PharmacyInfo }) {
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [error, setError] = useState<{ field?: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  /** The order request from the form's current values. */
  function readRequest(form: FormData): OrderRequest {
    const request: OrderRequest = { items: page.basketItems(), fulfillment, date: String(form.get("date")) };
    if (fulfillment === "delivery") {
      request.deliveryZone = String(form.get("deliveryZone"));
      request.deliveryWindow = String(form.get("deliveryWindow"));
    }
    return request;
  }

  /** Show a refusal under its field, and focus that field. */
  function showRefusal(field: string | undefined, reason: string) {
    setError({ field, reason });
    const target = field ? formRef.current?.elements.namedItem(field) : null;
    if (target instanceof HTMLElement) {
      target.focus();
    }
  }

  async function checkTotal() {
    if (!formRef.current) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await page.quote(readRequest(new FormData(formRef.current)));
      if (result.ok) {
        setQuote(result.quote);
      } else {
        setQuote(null);
        showRefusal(result.field, result.reason);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await page.placeOrder({
        ...readRequest(form),
        fullName: String(form.get("fullName") ?? ""),
        phone: String(form.get("phone") ?? ""),
        address: String(form.get("address") ?? ""),
        note: String(form.get("note") ?? ""),
      });
      if (result.ok) {
        setQuote(null);
        return;
      }
      showRefusal(result.field, result.reason);
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (name: string) =>
    error?.field === name ? (
      <span className="field-error" id={`${name}-error`}>
        {error.reason}
      </span>
    ) : null;

  return (
    <section aria-labelledby="checkout-heading" className="card">
      <h2 id="checkout-heading">Checkout</h2>
      <form ref={formRef} onSubmit={onSubmit} className="form-grid" noValidate onChange={() => setQuote(null)}>
        {error && !INLINE_FIELDS.includes(error.field ?? "") ? (
          <p role="alert" className="notice error">
            {error.reason}
          </p>
        ) : null}
        <fieldset>
          <legend>How do you want it?</legend>
          <div className="radio-row">
            <label className="check">
              <input type="radio" name="fulfillment" value="pickup" checked={fulfillment === "pickup"} onChange={() => setFulfillment("pickup")} /> Pick up at the
              pharmacy
            </label>
            <label className="check">
              <input type="radio" name="fulfillment" value="delivery" checked={fulfillment === "delivery"} onChange={() => setFulfillment("delivery")} />{" "}
              Deliver to my home
            </label>
          </div>
        </fieldset>
        <label>
          Date
          <input type="date" name="date" defaultValue={tomorrow()} required aria-describedby="date-error" />
          {fieldError("date")}
        </label>
        {fulfillment === "delivery" ? (
          <>
            <label>
              Zone
              <select name="deliveryZone" defaultValue={info.zones[0]?.id} aria-describedby="deliveryZone-error">
                {info.zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </select>
              {fieldError("deliveryZone")}
            </label>
            <label>
              Window
              <select name="deliveryWindow" defaultValue={info.deliveryWindows[0]?.id} aria-describedby="deliveryWindow-error">
                {info.deliveryWindows.map((window) => (
                  <option key={window.id} value={window.id}>
                    {window.label}
                  </option>
                ))}
              </select>
              {fieldError("deliveryWindow")}
            </label>
          </>
        ) : null}
        <div className="actions">
          <button type="button" className="secondary" onClick={checkTotal} disabled={busy}>
            Check the total
          </button>
        </div>
        {quote ? (
          <div className="actions" role="status">
            <p>
              {quote.when}. Items {quote.items.label}
              {quote.fulfillment === "delivery" ? `, delivery ${quote.fee.cents === 0 ? "free" : quote.fee.label}` : ""}. <strong>Total {quote.total.label}</strong>, paid on{" "}
              {quote.fulfillment === "delivery" ? "delivery" : "pickup"}.
              {quote.prescriptionNote ? ` ${quote.prescriptionNote}` : ""}
            </p>
          </div>
        ) : null}
        <label>
          Your full name
          <input name="fullName" autoComplete="name" maxLength={80} required aria-invalid={error?.field === "fullName"} aria-describedby="fullName-error" />
          {fieldError("fullName")}
        </label>
        <label>
          Phone number
          <input name="phone" type="tel" autoComplete="tel" maxLength={24} required aria-invalid={error?.field === "phone"} aria-describedby="phone-error" />
          {fieldError("phone")}
        </label>
        {fulfillment === "delivery" ? (
          <label>
            Delivery address
            <input name="address" autoComplete="street-address" maxLength={120} required aria-invalid={error?.field === "address"} aria-describedby="address-error" />
            {fieldError("address")}
          </label>
        ) : null}
        <label>
          Note (optional)
          <textarea name="note" maxLength={300} rows={2} />
        </label>
        <div className="actions">
          <button type="submit" disabled={busy}>
            {busy ? "Working…" : "Place the order"}
          </button>
        </div>
      </form>
    </section>
  );
}
