/**
 * Figures and patient reviews. Riverbend is a fictional clinic, so all of them are made
 * up, and the page says so. The assistant never sees them: it answers only from the
 * clinic's catalog.
 */
import { Figures, Reviews } from "@careroute/agent-kit/partner-page";

/** The band of figures under the hero. */
export function ClinicFigures() {
  return (
    <Figures
      name="The clinic in numbers"
      figures={[
        { value: "4.9", unit: "/ 5", label: "average patient rating" },
        { value: "9", unit: "min", label: "average wait on arrival" },
        { value: "96", unit: "%", label: "would recommend us" },
        { value: "18,400", unit: "", label: "visits last year" },
      ]}
      note="Riverbend is a fictional clinic. These figures are examples."
    />
  );
}

/** What patients say. */
export function ClinicReviews() {
  return (
    <Reviews
      label="Patients"
      heading="Cared for, and never rushed."
      reviews={[
        {
          text: "The van stopped right at the door and I rolled straight in. Nobody had to lift anything. Dr. Sato explained my tablets twice, without hurrying.",
          name: "Margaret L., 78",
          about: "Saw Dr. Hana Sato",
        },
        {
          text: "I asked for large print and it was waiting for me at the desk. For the first time I read my own results on the way home.",
          name: "Samuel O., 71",
          about: "Saw Dr. Priya Raman",
        },
        {
          text: "I booked for my father by talking to the assistant. The sign language interpreter was already there when we arrived.",
          name: "Daniela R., 46",
          about: "Saw Dr. Mateo Silva",
        },
      ]}
      note="Example reviews, written for this demo. These patients are not real."
    />
  );
}
