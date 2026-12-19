"use client";
/**
 * The top of the page: the headline, the two ways to start, and the city by day (or by
 * night in dark mode), where the van picks up someone in a wheelchair.
 */
import { Icon, type IconName } from "@careroute/agent-kit/icon";
import { LiveScene } from "@careroute/agent-kit/live-scene";
import { CityStage } from "./scene/city-stage";
import dayEmpty from "./scene/city-day-empty.webp";
import dayMoving from "./scene/city-day-moving.webp";
import day from "./scene/city-day.webp";
import nightEmpty from "./scene/city-night-empty.webp";
import nightMoving from "./scene/city-night-moving.webp";
import night from "./scene/city-night.webp";

/** What the picture shows, each pinned beside its place. */
const PINS: Array<{ id: string; icon: IconName; title: string; detail: string }> = [
  { id: "door", icon: "door", title: "Door to door", detail: "Your driver can walk with you" },
  { id: "ramp", icon: "wheelchair", title: "Roll straight in", detail: "Vans with a ramp" },
  { id: "fare", icon: "price", title: "Fixed price", detail: "You know it before you book" },
];

export function Hero() {
  return (
    <header className="hero">
      <div className="wrap hero-grid">
        <div className="hero-words">
          <h1>
            A ride that <span className="highlight">waits for you.</span>
          </h1>
          <p className="hero-text">Tap where you are and where you&apos;re going. You see the route and the price before you book.</p>
          <div className="hero-actions">
            <a className="btn btn-dark" href="#ride">
              Plan a ride <Icon name="down" />
            </a>
            <a className="btn btn-light" href="#assistant">
              Ask Rides
            </a>
          </div>
        </div>
        <LiveScene
          day={{
            still: day,
            empty: dayEmpty,
            moving: dayMoving,
            alt: "Riverbend from above: houses, towers and a river. A white van has its ramp down for a person in a wheelchair.",
          }}
          night={{
            still: night,
            empty: nightEmpty,
            moving: nightMoving,
            alt: "Riverbend at night, with lit windows. A white van has its ramp down for a person in a wheelchair.",
          }}
          open={(canvas, moving) => new CityStage(canvas, moving)}
        >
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
        </LiveScene>
      </div>
    </header>
  );
}
