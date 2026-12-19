/**
 * Figures and patient reviews. Riverbend is a fictional clinic, so all of them are made
 * up, and the page says so. The assistant never sees them: it answers only from the
 * clinic's catalog.
 */
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";
import { CountUp } from "./CountUp";

/** Example figures. */
const FIGURES = [
  { value: "4.9", unit: "/ 5", label: "average patient rating" },
  { value: "9", unit: "min", label: "average wait on arrival" },
  { value: "96", unit: "%", label: "would recommend us" },
  { value: "18,400", unit: "", label: "visits last year" },
];

/** Example reviews. */
const REVIEWS = [
  {
    text: "The van stopped right at the door and I rolled straight in. Nobody had to lift anything. Dr. Sato explained my tablets twice, without hurrying.",
    name: "Margaret L., 78",
    doctor: "Dr. Hana Sato",
  },
  {
    text: "I asked for large print and it was waiting for me at the desk. For the first time I read my own results on the way home.",
    name: "Samuel O., 71",
    doctor: "Dr. Priya Raman",
  },
  {
    text: "I booked for my father by talking to the assistant. The sign language interpreter was already there when we arrived.",
    name: "Daniela R., 46",
    doctor: "Dr. Mateo Silva",
  },
];

/** The band of figures under the hero. */
export function Figures() {
  return (
    <section className="wrap" aria-label="The clinic in numbers">
      <dl className="figures">
        {FIGURES.map((figure) => (
          <div key={figure.label}>
            <dt>{figure.label}</dt>
            <dd>
              <CountUp value={figure.value} />
              <small>{figure.unit}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p className="example-note">Riverbend is a fictional clinic. These figures are examples.</p>
    </section>
  );
}

/** What patients say. */
export function Reviews() {
  return (
    <section id="reviews" className="section wrap" aria-labelledby="reviews-heading">
      <p className="label" data-reveal="left">Patients</p>
      <h2 id="reviews-heading">
        <RevealWords>Cared for, and never rushed.</RevealWords>
      </h2>
      <ul className="reviews">
        {REVIEWS.map((review) => (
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
                <small>Saw {review.doctor}</small>
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="example-note">Example reviews, written for this demo. These patients are not real.</p>
    </section>
  );
}
