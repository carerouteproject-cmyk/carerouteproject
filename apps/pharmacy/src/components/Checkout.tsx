"use client";
/**
 * The checkout: pickup or delivery, when, and the visitor's details. It calls the same
 * page operation the assistant's place_order action calls, so both follow the pharmacy's
 * rules on the server. The total in the basket follows every change here.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import type { OrderDay } from "@/lib/pharmacy-words";
import type { PharmacyPage, Refusal } from "@/lib/pharmacy-page-types";
import type { OrderQuote, PharmacyInfo } from "@/server/pharmacy-types";
import type { Delivery } from "./Store";

interface Props {
  page: PharmacyPage;
  info: PharmacyInfo;
  days: OrderDay[];
  delivery: Delivery;
  onDelivery: (change: Partial<Delivery>) => void;
  quote: OrderQuote | null;
  /** Why this order is not possible as it is, such as a full delivery window. */
  refusal: Refusal | null;
  /** The order is placed, or the visitor goes back to the shelves. */
  onLeave: () => void;
}

/** The fields that say under themselves what is wrong. Anything else goes on top. */
const OWN = ["date", "deliveryZone", "deliveryWindow", "fullName", "phone", "address"];

export function Checkout({ page, info, days, delivery, onDelivery, quote, refusal, onLeave }: Props) {
  const [failure, setFailure] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const delivered = delivery.fulfillment === "delivery";
  const problem = failure ?? refusal;

  /** Change how the order goes. What was refused before may be fine now. */
  function change(update: Partial<Delivery>) {
    setFailure(null);
    onDelivery(update);
  }

  /** Delivery needs a zone and a time: start from the last ones, or the first of each. */
  function chooseDelivery() {
    change({
      fulfillment: "delivery",
      deliveryZone: delivery.deliveryZone ?? info.zones[0]?.id,
      deliveryWindow: delivery.deliveryWindow ?? info.deliveryWindows[0]?.id,
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    setBusy(true);
    setFailure(null);
    try {
      const result = await page.placeOrder({
        ...delivery,
        items: page.basketItems(),
        fullName: text("fullName"),
        phone: text("phone"),
        address: text("address"),
        note: text("note"),
      });
      if (result.ok) {
        onLeave();
        return;
      }
      setFailure(result);
      // Focus moves belong to the page's handler, never to the shared operation.
      if (result.field) form.current?.querySelector<HTMLElement>(`[name="${result.field}"]`)?.focus();
    } catch {
      setFailure({ ok: false, reason: `The order could not be placed. Please try again or call ${info.facts.phone}.` });
    } finally {
      setBusy(false);
    }
  }

  const errorOf = (name: string) =>
    problem?.field === name ? (
      <span className="field-error" id={`${name}-error`} role="alert">
        {problem.reason}
      </span>
    ) : null;
  const marks = (name: string) => ({ name, "aria-invalid": problem?.field === name, "aria-describedby": `${name}-error` });
  const input = (name: string, label: string, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label className="form-field">
      {label}
      <input required {...marks(name)} {...props} />
      {errorOf(name)}
    </label>
  );

  return (
    <section className="checkout" aria-labelledby="checkout-heading">
      <button type="button" className="link-button" onClick={onLeave}>
        Back to the shelves
      </button>
      <h2 id="checkout-heading" data-arrive="" tabIndex={-1}>
        Check out
      </h2>
      <form ref={form} onSubmit={onSubmit} noValidate>
        {problem && !OWN.includes(problem.field ?? "") ? (
          <p role="alert" className="form-error">
            {problem.reason}
          </p>
        ) : null}
        <fieldset>
          <legend>
            <span aria-hidden="true">1</span> How do you want it?
          </legend>
          <div className="ways">
            <label className="way">
              <input type="radio" name="fulfillment" checked={!delivered} onChange={() => change({ fulfillment: "pickup" })} />
              <Icon name="basket" />
              <span>
                <b>Pick it up</b>
                <small>{info.facts.address.split(",").slice(0, 2).join(",")}</small>
              </span>
            </label>
            <label className="way">
              <input type="radio" name="fulfillment" checked={delivered} onChange={chooseDelivery} />
              <Icon name="truck" />
              <span>
                <b>Bring it to me</b>
                <small>
                  {info.deliveryFee.label}, free from {info.freeDeliveryFrom.label}
                </small>
              </span>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>
            <span aria-hidden="true">2</span> When?
          </legend>
          <div className="pairs">
            <label className="form-field">
              Day
              <select {...marks("date")} value={delivery.date} onChange={(event) => change({ date: event.target.value })}>
                {days.map((day) => (
                  <option key={day.date} value={day.date}>
                    {day.label}
                  </option>
                ))}
              </select>
              {errorOf("date")}
            </label>
            {delivered ? (
              <>
                <label className="form-field">
                  Time
                  <select {...marks("deliveryWindow")} value={delivery.deliveryWindow} onChange={(event) => change({ deliveryWindow: event.target.value })}>
                    {info.deliveryWindows.map((window) => (
                      <option key={window.id} value={window.id}>
                        {window.label}
                      </option>
                    ))}
                  </select>
                  {errorOf("deliveryWindow")}
                </label>
                <label className="form-field">
                  Your part of the city
                  <select {...marks("deliveryZone")} value={delivery.deliveryZone} onChange={(event) => change({ deliveryZone: event.target.value })}>
                    {info.zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                  {errorOf("deliveryZone")}
                </label>
              </>
            ) : null}
          </div>
          <p className="when" role="status">
            {quote ? quote.when : refusal ? "" : "Checking…"}
          </p>
        </fieldset>
        <fieldset>
          <legend>
            <span aria-hidden="true">3</span> Who is it for?
          </legend>
          <div className="pairs">
            {input("fullName", "Your full name", { autoComplete: "name", maxLength: 80 })}
            {input("phone", "Phone number", { type: "tel", autoComplete: "tel", maxLength: 24 })}
            {delivered ? input("address", "Street and number", { autoComplete: "street-address", maxLength: 120 }) : null}
            <label className="form-field">
              Note (optional)
              <textarea name="note" maxLength={300} rows={1} />
            </label>
          </div>
        </fieldset>
        <button type="submit" className="btn btn-dark" disabled={busy || !quote}>
          {busy ? "Placing your order…" : quote ? `Place the order for ${quote.total.label}` : "Place the order"}
        </button>
        <p className="checkout-note">You pay when you {delivered ? "receive it" : "pick it up"}. No card needed now.</p>
      </form>
    </section>
  );
}
