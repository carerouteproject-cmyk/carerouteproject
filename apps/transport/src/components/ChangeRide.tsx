"use client";
/** Moves a booked ride to another day or time, with the same trip and fare. */
import { ChangeBooking } from "@careroute/agent-kit/change-booking";
import type { RideQuote } from "@/server/rides-types";

/** The ride's times in one line. */
const words = (value: unknown) => {
  if (typeof value === "string") return value;
  const { pickupAt, arrivalAt } = value as RideQuote;
  return `pickup ${pickupAt.label}, arriving about ${arrivalAt.label.split(", ").pop()}`;
};

export function ChangeRide() {
  return (
    <ChangeBooking siteName="Riverbend Rides" what="ride" api="/api/rides/change" fields={["date", "time", "timeMeans"]} words={words}>
      {(values, set) => (
        <>
          <label>
            Day
            <input type="date" value={values.date} onChange={(event) => set("date", event.target.value)} />
          </label>
          <label>
            Time
            <input type="time" step={900} value={values.time} onChange={(event) => set("time", event.target.value)} />
          </label>
          <label>
            This time is
            <select value={values.timeMeans} onChange={(event) => set("timeMeans", event.target.value)}>
              <option value="arrive-by">when I must arrive</option>
              <option value="pickup">when I am picked up</option>
            </select>
          </label>
        </>
      )}
    </ChangeBooking>
  );
}
