/**
 * The top of the page: the headline, the two ways to start, and the clinic by day (or by
 * night in dark mode) with what makes it easy to reach.
 */
import { ClinicScene } from "./ClinicScene";
import { Icon, type IconName } from "@careroute/agent-kit/icon";

/** What the picture shows, each pinned beside its place. */
const PINS: Array<{ id: string; icon: IconName; title: string; detail: string }> = [
  { id: "elevator", icon: "elevator", title: "Elevators", detail: "To every floor" },
  { id: "door", icon: "door", title: "Step-free entrance", detail: "Straight from the street" },
  { id: "bay", icon: "car", title: "Drop-off bay", detail: "At the main door" },
];

export function Hero() {
  return (
    <header className="hero">
      <div className="wrap hero-grid">
        <div className="hero-words">
          <h1>
            Good care, <span className="highlight">easy to reach.</span>
          </h1>
          <p className="hero-text">Choose a doctor, pick a time and tell us what helps you. Booking takes about a minute.</p>
          <div className="hero-actions">
            <a className="btn btn-dark" href="#doctors">
              Find a time <Icon name="down" />
            </a>
            <a className="btn btn-light" href="#assistant">
              Ask the clinic
            </a>
          </div>
        </div>
        <ClinicScene>
          <ul className="pins">
            {PINS.map((pin) => (
              <li key={pin.id} className={`pin pin-${pin.id}`}>
                <Icon name={pin.icon} boxed />
                <span>
                  <b>{pin.title}</b>
                  <small>{pin.detail}</small>
                </span>
              </li>
            ))}
          </ul>
        </ClinicScene>
      </div>
    </header>
  );
}
