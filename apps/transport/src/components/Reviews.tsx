/**
 * Figures and passenger reviews. Riverbend Rides is fictional, so all of them are made up,
 * and the page says so. The assistant never sees them.
 */
import { Figures, Reviews } from "@careroute/agent-kit/partner-page";

/** The band of figures under the hero. */
export function RidesFigures() {
  return (
    <Figures
      name="The service in numbers"
      figures={[
        { value: "97", unit: "%", label: "pickups on time" },
        { value: "4.9", unit: "/ 5", label: "average passenger rating" },
        { value: "6", unit: "zones", label: "every part of the city" },
        { value: "52,600", unit: "", label: "rides last year" },
      ]}
      note="Riverbend Rides is a fictional service. These figures are examples."
    />
  );
}

/** What passengers say. */
export function RidesReviews() {
  return (
    <Reviews
      label="Passengers"
      heading="On time, and never in a hurry."
      reviews={[
        {
          text: "The ramp was already down when I came out. I rolled in, he checked the straps twice, and we were at the clinic ten minutes early.",
          name: "Harold B., 81",
          about: "Rides in the accessible van",
        },
        {
          text: "She walked my mother from the kitchen to the waiting room, arm in arm. I was at work and could finally stop worrying.",
          name: "Lucía F., 49",
          about: "Books assisted care rides",
        },
        {
          text: "I can't see the map, so I just tell the assistant where I'm going. It reads me the price, I say yes, and the car comes.",
          name: "Thomas W., 67",
          about: "Rides in the standard car",
        },
      ]}
      note="Example reviews, written for this demo. These passengers are not real."
    />
  );
}
