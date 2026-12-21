"use client";
/**
 * The three kinds of ride, each with its price for the planned trip. "Choose" opens the
 * booking form under the card. Which one is open is read from the page object, so when
 * the assistant shows a ride the right one opens here.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { Ticket } from "@careroute/agent-kit/partner-page";
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";
import { Fragment, useRef, useState } from "react";
import { clockOf, dollars } from "@/lib/rides-calendar";
import type { RideOption, RidesPage, Trip } from "@/lib/rides-page-types";
import type { PublicRideType, RideReceipt, RidesInfo } from "@/server/rides-types";
import type { PartnerRideRequest } from "@/lib/partner-booking";
import { BookingForm } from "./BookingForm";
import { PICTURES } from "./ride-pictures";

/** Minutes of a trip inside one zone, the shortest there is (mirrors @careroute/domain). */
const SHORTEST_TRIP = 7;

interface Props {
  info: RidesInfo;
  page: RidesPage | null;
  trip: Trip;
  options: RideOption[];
  chosenId: string | null;
  lastRide: RideReceipt | null;
  /** A partner site's ride: its addresses and driver help start filled in. */
  partner?: PartnerRideRequest | null;
}

export function Vehicles({ info, page, trip, options, chosenId, lastRide, partner = null }: Props) {
  const [staysInChair, setStaysInChair] = useState(false);
  const section = useRef<HTMLElement>(null);
  const ticket = useRef<HTMLDivElement>(null);
  const nameOf = (id: string) => info.zones.find((zone) => zone.id === id)?.name ?? id;
  const planned = Boolean(trip.fromZone && trip.toZone);
  /** The prices on the page are of an earlier trip until the new ones arrive. */
  const updating = planned && options[0]?.trip !== trip;

  /** Open a vehicle's form, or close it. Without a trip, go and plan one first. */
  function toggle(type: PublicRideType) {
    if (!planned) {
      document.getElementById("ride")?.scrollIntoView();
      document.getElementById(trip.fromZone ? "trip-to" : "trip-from")?.focus({ preventScroll: true });
      return;
    }
    const opening = type.id !== chosenId;
    page?.chooseRide(opening ? type.id : null);
    if (opening) requestAnimationFrame(() => section.current?.querySelector(".opened")?.scrollIntoView({ block: "nearest" }));
  }

  /** After booking, the ticket takes the place of the form. */
  function showTicket() {
    requestAnimationFrame(() => {
      ticket.current?.focus({ preventScroll: true });
      ticket.current?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <section id="vehicles" className="section wrap" aria-labelledby="vehicles-heading" ref={section}>
      <h2 id="vehicles-heading">
        <RevealWords>Choose your ride.</RevealWords>
      </h2>
      <div className="filters">
        <p className="vehicles-trip">
          {planned ? (
            <>
              <b>
                {nameOf(trip.fromZone!)} to {nameOf(trip.toZone!)}.
              </b>{" "}
              The price is fixed. You pay the driver.
            </>
          ) : (
            "Choose your two zones on the map to see the price of your ride."
          )}
        </p>
        <label className="toggle">
          <input type="checkbox" checked={staysInChair} onChange={(event) => setStaysInChair(event.target.checked)} />
          <span className="switch" aria-hidden="true" />
          I stay in my wheelchair
        </label>
      </div>

      {lastRide ? (
        <div className="booked" ref={ticket} tabIndex={-1}>
          <Ticket
            heading="Your ride is booked"
            code={lastRide.code}
            lines={[
              { label: "Pickup", text: lastRide.pickupAt.label },
              { label: "Arrival", text: `About ${clockOf(lastRide.arrivalAt.iso)}` },
              { label: "Route", text: `${lastRide.fromZone} to ${lastRide.toZone}` },
              { label: "Vehicle", text: lastRide.rideTypeName },
              { label: "Fare", text: `${lastRide.fare.label}, paid to the driver` },
              { label: "Driver help", text: lastRide.assistance.join(", ") },
            ]}
            advice={lastRide.pickupAdvice}
          />
        </div>
      ) : null}

      <ul className="team" data-reveal="grow">
        {info.rideTypes.map((type) => {
          const option = planned ? options.find((item) => item.rideTypeId === type.id) : undefined;
          const open = planned && type.id === chosenId;
          const picture = PICTURES[type.id];
          const unfit = staysInChair && !type.wheelchairAccessible;
          const refusal = unfit ? "You cannot stay in your wheelchair in this car." : option?.refusal;
          return (
            <Fragment key={type.id}>
              <li className={open ? "team-card is-open" : "team-card"} data-off={refusal ? "" : undefined}>
                <div className="team-picture" aria-hidden="true">
                  {picture ? <img src={picture.src} alt="" width={picture.width} height={picture.height} loading="lazy" /> : null}
                </div>
                <div className="team-words">
                  <h3>{type.name}</h3>
                  <p>{type.description}</p>
                  <p className="ride-facts">
                    <span>
                      <Icon name="people" /> Up to {type.maxPassengers}
                    </span>
                    {type.wheelchairAccessible ? (
                      <span>
                        <Icon name="wheelchair" /> Wheelchair access
                      </span>
                    ) : null}
                  </p>
                  <div className="ride-price" aria-busy={updating}>
                    {refusal ? (
                      <p className="ride-refusal">{refusal}</p>
                    ) : option?.quote ? (
                      <p>
                        <b>{option.quote.fare.label}</b> Pickup {clockOf(option.quote.pickupAt.iso)}
                      </p>
                    ) : (
                      <p>
                        from <b>{dollars(type.baseFareCents + SHORTEST_TRIP * type.perMinuteCents)}</b>
                      </p>
                    )}
                  </div>
                  <button
                    id={`choose-${type.id}`}
                    type="button"
                    className={open ? "btn btn-dark btn-small" : "btn btn-light btn-small"}
                    aria-expanded={open}
                    disabled={!page || (Boolean(refusal) && !open)}
                    onClick={() => toggle(type)}
                  >
                    {open ? "Close" : "Choose"}
                    <span className="visually-hidden"> {type.name}</span> <Icon name="down" />
                  </button>
                </div>
              </li>
              {open && page ? (
                <li className="team-open">
                  <div className="opened">
                    {option?.quote ? (
                      <BookingForm
                        page={page}
                        info={info}
                        quote={option.quote}
                        request={{ ...trip, rideTypeId: type.id, fromZone: trip.fromZone!, toZone: trip.toZone! }}
                        updating={updating}
                        onCancel={() => {
                          page.chooseRide(null);
                          document.getElementById(`choose-${type.id}`)?.focus();
                        }}
                        onBooked={showTicket}
                        prefill={partner?.rideTypeId === type.id ? partner : null}
                      />
                    ) : (
                      <p role="status">{option?.refusal ?? "Finding the price…"}</p>
                    )}
                  </div>
                </li>
              ) : null}
            </Fragment>
          );
        })}
      </ul>
      <p className="example-note">These photos were made with AI. The people in them are not real.</p>
    </section>
  );
}
