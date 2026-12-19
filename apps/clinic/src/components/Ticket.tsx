/** The visitor's booked appointment, as a ticket to keep. Booked here or by the assistant. */
import type { BookingReceipt } from "@/server/clinic-types";
import { Icon } from "./Icon";

export function Ticket({ booking }: { booking: BookingReceipt }) {
  return (
    <section className="ticket" role="status" aria-labelledby="booked-heading">
      <div className="ticket-top">
        <span className="ticket-check">
          <Icon name="check" />
        </span>
        <h3 id="booked-heading">Your appointment is booked</h3>
        <p className="ticket-label">Your code</p>
        <p className="ticket-code">{booking.code}</p>
      </div>
      <dl className="ticket-details">
        <div>
          <dt>When</dt>
          <dd>{booking.startsAt.label}</dd>
        </div>
        <div>
          <dt>Doctor</dt>
          <dd>{booking.doctorName}</dd>
        </div>
        <div>
          <dt>Where</dt>
          <dd>{booking.address}</dd>
        </div>
        {booking.accessSupport.length ? (
          <div>
            <dt>Access support</dt>
            <dd>{booking.accessSupport.join(", ")}</dd>
          </div>
        ) : null}
      </dl>
      <p className="ticket-arrival">{booking.arrival}</p>
    </section>
  );
}
