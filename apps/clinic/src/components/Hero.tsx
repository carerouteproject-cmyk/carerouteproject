/**
 * The top of the page: the headline, the two ways to start, and the clinic by day (or by
 * night in dark mode) with what makes it easy to reach.
 */
import { Icon, type IconName } from "./Icon";
import day from "./scene/clinic-day.webp";
import night from "./scene/clinic-night.webp";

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
        <div className="scene">
          {/* globals.css shows the picture for the theme; a hidden lazy image is not loaded. */}
          <img
            className="scene-day"
            src={day.src}
            width={day.width}
            height={day.height}
            alt="The clinic: a white building with a glass elevator, a level path to the door and an accessible van in the drop-off bay."
          />
          <img
            className="scene-night"
            src={night.src}
            width={night.width}
            height={night.height}
            loading="lazy"
            alt="The clinic at night, with its windows lit and an accessible van in the drop-off bay."
          />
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
        </div>
      </div>
    </header>
  );
}
