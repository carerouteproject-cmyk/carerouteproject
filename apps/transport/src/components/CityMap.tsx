"use client";
/**
 * The map of the city: its six zones are buttons, the route between the chosen two is
 * drawn along the roads, and the chosen vehicle drives it.
 *
 * The map is a photograph of the 3D city (scripts/render-rides.mjs). map-plan.json says
 * where a place on the ground falls in it.
 */
import { usePageSettings } from "@careroute/agent-kit/page-settings";
import type { ZoneId } from "@careroute/domain";
import { useEffect, useMemo, useRef } from "react";
import { routeBetween, STOPS, type Spot } from "./scene/city-ground";
import mapDay from "./scene/map-day.webp";
import mapNight from "./scene/map-night.webp";
import plan from "./scene/map-plan.json";
import vehicles from "./scene/map-vehicles.webp";

/**
 * Where each zone's button points: the back zones have it over their roofs, the front ones
 * under their stop. So no button ever covers a route.
 */
const LABELS: Record<ZoneId, Spot & { y: number }> = {
  hillcrest: { x: -24, y: 7.6, z: -11 },
  northside: { x: 0, y: 10.4, z: -10 },
  eastgate: { x: 22, y: 6.6, z: -11 },
  lakeshore: { x: -24, y: 0, z: 19 },
  "old-town": { x: 0, y: 0, z: 19 },
  downtown: { x: 22, y: 0, z: 19 },
};

/** The rows of the sheet with every side of each vehicle. */
const VEHICLE_ROWS: Record<string, number> = { standard: 0, "accessible-van": 1, "assisted-care": 2 };
const { count: SIDES, columns: COLUMNS, size: SIZE } = plan.turns;
const ROWS = (SIDES / COLUMNS) * Object.keys(VEHICLE_ROWS).length;
/** Meters per second on the map, and the rest at each end, in seconds. */
const SPEED = 9;
const REST = 1.3;

/** A place of the city in the map's pixels. */
function onMap({ x, z }: Spot, y = 0): [number, number] {
  const at = (axis: 0 | 1) => plan.origin[axis]! + x * plan.x[axis]! + y * plan.y[axis]! + z * plan.z[axis]!;
  return [at(0), at(1)];
}

interface Props {
  zones: Array<{ id: string; name: string }>;
  from: string | null;
  to: string | null;
  /** The vehicle that drives the route. */
  rideTypeId: string;
  /** Without it, the page is still loading. */
  onPick?: (zoneId: string) => void;
}

export function CityMap({ zones, from, to, rideTypeId, onPick }: Props) {
  const { paused } = usePageSettings();
  const vehicle = useRef<HTMLDivElement>(null);
  const route = useMemo(() => (from && to ? routeBetween(from as ZoneId, to as ZoneId) : []), [from, to]);
  const line = route.map((spot) => onMap(spot).map((value) => value.toFixed(1)).join(" ")).join("L");

  // Drive the route again and again, resting at both ends. Paused, the vehicle waits at the pickup.
  useEffect(() => {
    const element = vehicle.current;
    if (!element || !from) return;
    const stops = route.length ? route : [STOPS[from as ZoneId]];
    const row = (VEHICLE_ROWS[rideTypeId] ?? 0) * (SIDES / COLUMNS);
    const show = (exact: number) => {
      const index = Math.min(Math.floor(exact), Math.max(0, stops.length - 2));
      const [a, b] = [stops[index]!, stops[index + 1] ?? stops[index]!];
      const part = exact - index;
      const [x, y] = onMap({ x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part });
      const turn = b === a ? 0 : -Math.atan2(b.z - a.z, b.x - a.x) / (2 * Math.PI);
      const side = Math.round((turn + 1) * SIDES) % SIDES;
      element.style.transform = `translate(${((x - SIZE / 2) / SIZE) * 100}%, ${((y - SIZE / 2) / SIZE) * 100}%)`;
      element.style.backgroundPosition = `${((side % COLUMNS) / (COLUMNS - 1)) * 100}% ${((row + Math.floor(side / COLUMNS)) / (ROWS - 1)) * 100}%`;
    };
    show(0);
    if (paused || stops.length < 2) return;
    const meters = stops.slice(1).reduce((sum, spot, index) => sum + Math.hypot(spot.x - stops[index]!.x, spot.z - stops[index]!.z), 0);
    const drive = meters / SPEED;
    let request = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const time = ((now - start) / 1000) % (drive + 2 * REST);
      const share = Math.max(0, Math.min(1, (time - REST) / drive));
      show((share * share * (3 - 2 * share) * 0.5 + share * 0.5) * (stops.length - 1));
      element.style.opacity = String(Math.min(1, time / 0.3, (drive + 2 * REST - time) / 0.3));
      request = requestAnimationFrame(step);
    };
    // Only while the map is on the screen.
    const watching = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (entry?.isIntersecting) request = requestAnimationFrame(step);
    });
    watching.observe(element.parentElement!);
    return () => {
      watching.disconnect();
      cancelAnimationFrame(request);
      element.style.opacity = "";
    };
  }, [route, from, rideTypeId, paused]);

  return (
    <div className="map">
      <img className="map-day" src={mapDay.src} width={mapDay.width} height={mapDay.height} alt="" loading="lazy" />
      <img className="map-night" src={mapNight.src} width={mapNight.width} height={mapNight.height} alt="" loading="lazy" />
      <svg className="map-route" viewBox={`0 0 ${plan.width} ${plan.height}`} aria-hidden="true">
        {line ? (
          // A new route is a new element, so it draws itself again.
          <g key={line}>
            <path className="map-road" d={`M${line}`} pathLength={1} />
            <path className="map-line" d={`M${line}`} pathLength={1} />
          </g>
        ) : null}
        {[from, to].map((zone, index) => {
          if (!zone || (index === 1 && zone === from)) return null;
          const [cx, cy] = onMap(STOPS[zone as ZoneId]);
          return (
            <g key={index} className={index ? "map-stop map-stop-to" : "map-stop"}>
              <ellipse cx={cx} cy={cy} rx={26} ry={21} />
              <ellipse cx={cx} cy={cy} rx={11} ry={9} />
            </g>
          );
        })}
      </svg>
      {from ? (
        <div
          ref={vehicle}
          className="map-vehicle"
          style={{ width: `${(SIZE / plan.width) * 100}%`, backgroundImage: `url(${vehicles.src})`, backgroundSize: `${COLUMNS * 100}% ${ROWS * 100}%` }}
          aria-hidden="true"
        />
      ) : null}
      <ul className="map-zones" aria-label="Zones of the city">
        {zones.map((zone) => {
          const label = LABELS[zone.id as ZoneId];
          if (!label) return null;
          const [x, y] = onMap(label, label.y);
          const role = zone.id === from ? "Pickup" : zone.id === to ? "Drop-off" : null;
          return (
            <li key={zone.id} className={label.y ? undefined : "zone-below"} style={{ left: `${(x / plan.width) * 100}%`, top: `${(y / plan.height) * 100}%` }}>
              <button type="button" className="zone" data-role={role ?? undefined} aria-pressed={role !== null} disabled={!onPick} onClick={() => onPick?.(zone.id)}>
                {role ? <small>{role}: </small> : null}
                {zone.name}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
