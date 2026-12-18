"use client";
/**
 * The page's own ride form. It calls the same page operation the assistant's
 * show_ride_quote action calls.
 */
import { useState, type FormEvent } from "react";
import type { RideRequest, RidesPage } from "@/lib/rides-page-types";
import type { RidesInfo } from "@/server/rides-types";

/** Tomorrow's date in the service time zone, as YYYY-MM-DD: a sensible default. */
function tomorrow(): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const moment = new Date(`${today}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + 1);
  return moment.toISOString().slice(0, 10);
}

interface Props {
  page: RidesPage;
  info: RidesInfo;
  onQuoted: () => void;
}

export function QuoteForm({ page, info, onQuoted }: Props) {
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const request: RideRequest = {
      rideTypeId: String(form.get("rideTypeId")),
      fromZone: String(form.get("fromZone")),
      toZone: String(form.get("toZone")),
      date: String(form.get("date")),
      time: String(form.get("time")),
      timeMeans: form.get("timeMeans") === "arrive-by" ? "arrive-by" : "pickup",
      passengers: Number(form.get("passengers")),
    };
    setBusy(true);
    try {
      await page.showQuote(request);
      onQuoted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="ride-heading" className="card">
      <h2 id="ride-heading">Get a price</h2>
      <form onSubmit={onSubmit} className="form-grid">
        <label>
          Vehicle
          <select name="rideTypeId" defaultValue={info.rideTypes[0]?.id}>
            {info.rideTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
                {type.wheelchairAccessible ? " (wheelchair accessible)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <select name="fromZone" defaultValue={info.zones[0]?.id}>
            {info.zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          To
          <select name="toZone" defaultValue={info.zones[1]?.id}>
            {info.zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" name="date" defaultValue={tomorrow()} required />
        </label>
        <label>
          Time
          <input type="time" name="time" defaultValue="09:00" step={900} required />
        </label>
        <label>
          Passengers
          <input type="number" name="passengers" min={1} max={6} defaultValue={1} required />
        </label>
        <fieldset>
          <legend>The time is when I want to…</legend>
          <div className="radio-row">
            <label className="check">
              <input type="radio" name="timeMeans" value="pickup" defaultChecked /> be picked up
            </label>
            <label className="check">
              <input type="radio" name="timeMeans" value="arrive-by" /> arrive by
            </label>
          </div>
        </fieldset>
        <button type="submit" disabled={busy}>
          {busy ? "Pricing…" : "Show the price"}
        </button>
      </form>
    </section>
  );
}
