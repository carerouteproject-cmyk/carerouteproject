"use client";
/**
 * Plan the ride: tap the two zones on the map or pick them from the lists, then say when.
 * Every change goes to the page object, which prices the trip, so what the assistant shows
 * appears here too.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";
import { useState } from "react";
import { bookableDays, bookableTimes, clockOf, type Option } from "@/lib/rides-calendar";
import type { RideOption, RidesPage, Trip } from "@/lib/rides-page-types";
import type { RidesInfo } from "@/server/rides-types";
import { CityMap } from "./CityMap";

/** The most passengers any vehicle takes. */
const mostPassengers = (info: RidesInfo) => Math.max(...info.rideTypes.map((type) => type.maxPassengers));

interface Props {
  info: RidesInfo;
  /** The page object, or null while it loads. */
  page: RidesPage | null;
  trip: Trip;
  options: RideOption[];
  /** The vehicle the map shows. */
  rideTypeId: string;
}

/** A label with its list. */
function Pick({ id, label, value, options, empty, disabled, onChange }: { id: string; label: string; value: string; options: Option[]; empty?: string; disabled: boolean; onChange: (value: string) => void }) {
  return (
    <label className="form-field">
      {label}
      <select id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {empty ? (
          <option value="" disabled>
            {empty}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TripPlanner({ info, page, trip, options, rideTypeId }: Props) {
  const [days] = useState(bookableDays);
  const zones = info.zones.map((zone) => ({ value: zone.id, label: zone.name }));
  const nameOf = (id: string | null) => info.zones.find((zone) => zone.id === id)?.name;
  const plan = (changes: Partial<Trip>) => void page?.planTrip(changes);
  const { fromZone, toZone } = trip;

  /** Tap a zone: first the pickup, then the drop-off. Tapping a chosen zone frees it. */
  function pick(zone: string) {
    if (zone === fromZone) plan({ fromZone: null });
    else if (zone === toZone) plan({ toZone: null });
    else plan(fromZone ? { toZone: zone } : { fromZone: zone });
  }

  const quote = options.find((option) => option.quote)?.quote;
  // When no vehicle can do this trip, the reason is the same for all and belongs here.
  const refusal = options.length && !quote ? (options[0]?.refusal ?? null) : null;
  const status = !fromZone
    ? toZone
      ? "Now choose where we pick you up."
      : "Choose where we pick you up."
    : !toZone
      ? `Picking you up in ${nameOf(fromZone)}. Now choose where you're going.`
      : (refusal ?? (quote ? `Pickup at ${clockOf(quote.pickupAt.iso)}, arriving about ${clockOf(quote.arrivalAt.iso)}. ${quote.travelMinutes} minutes.` : "Finding your ride…"));

  return (
    <section id="ride" className="section wrap" aria-labelledby="ride-heading">
      <p className="label" data-reveal="left">
        Plan your ride
      </p>
      <h2 id="ride-heading">
        <RevealWords>Where are you going?</RevealWords>
      </h2>
      <div className="planner" data-reveal="grow">
        <CityMap zones={info.zones} from={fromZone} to={toZone} rideTypeId={rideTypeId} onPick={page ? pick : undefined} />
        <div className="trip">
          <p className={refusal ? "trip-status trip-refused" : "trip-status"} role="status">
            <Icon name={refusal ? "clock" : quote ? "check" : "pin"} /> <span>{status}</span>
          </p>
          <div className="trip-zones">
            <Pick id="trip-from" label="From" value={fromZone ?? ""} options={zones} empty="Choose a zone" disabled={!page} onChange={(value) => plan({ fromZone: value })} />
            <button
              type="button"
              className="round-toggle"
              aria-label="Swap pickup and drop-off"
              disabled={!page || (!fromZone && !toZone)}
              onClick={() => plan({ fromZone: toZone, toZone: fromZone })}
            >
              <Icon name="swap" />
            </button>
            <Pick id="trip-to" label="To" value={toZone ?? ""} options={zones} empty="Choose a zone" disabled={!page} onChange={(value) => plan({ toZone: value })} />
          </div>
          <fieldset className="trip-means">
            <legend className="visually-hidden">What the time means</legend>
            {(
              [
                ["pickup", "Pick me up at"],
                ["arrive-by", "Arrive by"],
              ] as const
            ).map(([value, words]) => (
              <label key={value}>
                <input type="radio" name="timeMeans" checked={trip.timeMeans === value} disabled={!page} onChange={() => plan({ timeMeans: value })} />
                <span>{words}</span>
              </label>
            ))}
          </fieldset>
          <div className="trip-when">
            <Pick id="trip-day" label="Day" value={trip.date} options={days} disabled={!page} onChange={(value) => plan({ date: value })} />
            <Pick id="trip-time" label="Time" value={trip.time} options={bookableTimes(trip.timeMeans, trip.time)} disabled={!page} onChange={(value) => plan({ time: value })} />
          </div>
          <div className="trip-people" role="group" aria-label="Passengers">
            <span>
              <b>{trip.passengers}</b> {trip.passengers === 1 ? "passenger" : "passengers"}
            </span>
            <button type="button" className="round-toggle" aria-label="One passenger fewer" disabled={!page || trip.passengers <= 1} onClick={() => plan({ passengers: trip.passengers - 1 })}>
              −
            </button>
            <button
              type="button"
              className="round-toggle"
              aria-label="One passenger more"
              disabled={!page || trip.passengers >= mostPassengers(info)}
              onClick={() => plan({ passengers: trip.passengers + 1 })}
            >
              +
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
