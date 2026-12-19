/**
 * The sections every partner site's page shares: the band of figures, the reviews, the
 * ticket after a booking and the cards with the site's facts. styles/partner-page.css
 * dresses them.
 *
 * The sites are fictional, so their figures and reviews are made up and the page says so.
 * Never give them to the assistant: it answers only from the site's catalog.
 */
import type { ReactNode } from "react";
import { CountUp } from "./count-up";
import { Icon, type IconName } from "./icon";
import { RevealWords } from "./scroll-reveal";

/** An example figure, such as 4.9 / 5 "average rating". */
export interface Figure {
  value: string;
  unit: string;
  label: string;
}

/**
 * The band of figures under the hero.
 *
 * @param props.name - What the figures are about, for screen readers.
 * @param props.note - Says that the figures are examples.
 */
export function Figures({ name, figures, note }: { name: string; figures: Figure[]; note: string }) {
  return (
    <section className="wrap" aria-label={name}>
      <dl className="figures">
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt>{figure.label}</dt>
            <dd>
              <CountUp value={figure.value} />
              <small>{figure.unit}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p className="example-note">{note}</p>
    </section>
  );
}

/** An example review. */
export interface Review {
  text: string;
  name: string;
  /** What the person used, such as "Saw Dr. Hana Sato". */
  about: string;
}

/**
 * What people say.
 *
 * @param props.label - The section's name, such as "Patients".
 * @param props.note - Says that the reviews are examples.
 */
export function Reviews({ label, heading, reviews, note }: { label: string; heading: string; reviews: Review[]; note: string }) {
  return (
    <section id="reviews" className="section wrap" aria-labelledby="reviews-heading">
      <p className="label" data-reveal="left">
        {label}
      </p>
      <h2 id="reviews-heading">
        <RevealWords>{heading}</RevealWords>
      </h2>
      <ul className="reviews">
        {reviews.map((review) => (
          <li key={review.name} data-reveal="grow">
            <p className="stars" role="img" aria-label="5 out of 5 stars">
              ★★★★★
            </p>
            <blockquote>{review.text}</blockquote>
            <div className="review-by">
              <span className="portrait" aria-hidden="true">
                {review.name[0]}
              </span>
              <p>
                <b>{review.name}</b>
                <small>{review.about}</small>
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="example-note">{note}</p>
    </section>
  );
}

/** One line of a ticket. A line without text is left out. */
export interface TicketLine {
  label: string;
  text: string;
}

/**
 * What the visitor booked, as a ticket to keep. Booked on the page or by the assistant.
 *
 * @param props.code - The booking's code.
 * @param props.advice - What to know for the day.
 */
export function Ticket({ heading, code, lines, advice }: { heading: string; code: string; lines: TicketLine[]; advice: string }) {
  return (
    <section className="ticket" role="status" aria-labelledby="booked-heading">
      <div className="ticket-top">
        <span className="ticket-check">
          <Icon name="check" />
        </span>
        <h3 id="booked-heading">{heading}</h3>
        <p className="ticket-label">Your code</p>
        <p className="ticket-code">{code}</p>
      </div>
      <dl className="ticket-details">
        {lines
          .filter((line) => line.text)
          .map((line) => (
            <div key={line.label}>
              <dt>{line.label}</dt>
              <dd>{line.text}</dd>
            </div>
          ))}
      </dl>
      <p className="ticket-arrival">{advice}</p>
    </section>
  );
}

/** A card with one fact about the site. */
export interface Fact {
  icon: IconName;
  title: string;
  text: ReactNode;
  /** Takes two columns. */
  wide?: boolean;
}

/** The site's facts: where, when and how to call. */
export function Facts({ label, heading, facts }: { label: string; heading: string; facts: Fact[] }) {
  return (
    <section id="visit" className="section wrap" aria-labelledby="visit-heading">
      <p className="label" data-reveal="left">
        {label}
      </p>
      <h2 id="visit-heading">
        <RevealWords>{heading}</RevealWords>
      </h2>
      <dl className="visit">
        {facts.map((fact) => (
          <div key={fact.title} className={fact.wide ? "visit-wide" : undefined} data-reveal="grow">
            <dt>
              <Icon name={fact.icon} boxed /> {fact.title}
            </dt>
            <dd>{fact.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A phone number to tap. */
export function PhoneLink({ phone }: { phone: string }) {
  return <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>;
}
