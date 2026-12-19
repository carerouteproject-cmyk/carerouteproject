/** The days and times a ride can start, as the page shows them, in the service's time zone. */

const TIME_ZONE = "America/New_York";

/** How many days ahead rides can be booked (mirrors the domain rule). */
const HORIZON_DAYS = 30;

/** Something to pick in a list: the value sent and the words shown. */
export interface Option {
  value: string;
  label: string;
}

/** Every bookable day, from today. */
export function bookableDays(): Option[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const words = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  return Array.from({ length: HORIZON_DAYS + 1 }, (_, index) => {
    // Read at noon, so no zone moves the day.
    const day = new Date(`${today}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + index);
    const label = words.format(day);
    const date = label.split(", ")[1];
    return { value: day.toISOString().slice(0, 10), label: index === 0 ? `Today, ${date}` : index === 1 ? `Tomorrow, ${date}` : label };
  });
}

/** A 24-hour time such as "14:30" in words, such as "2:30 PM". */
export function timeLabel(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * The quarter hours to choose from: pickups run from 7:00 AM to 8:30 PM, and a ride can
 * arrive a little later.
 *
 * @param timeMeans - Whether the time is the pickup or the arrival.
 * @param chosen - A time the assistant set, which may be between two quarters.
 */
export function bookableTimes(timeMeans: "pickup" | "arrive-by", chosen: string): Option[] {
  const [first, last] = timeMeans === "pickup" ? [7 * 60, 20.5 * 60] : [7.5 * 60, 21 * 60];
  const times: string[] = [];
  for (let minutes = first; minutes <= last; minutes += 15)
    times.push(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
  if (chosen && !times.includes(chosen)) times.push(chosen);
  return times.sort().map((value) => ({ value, label: timeLabel(value) }));
}

/** The time of an instant, such as "9:45 AM", which never breaks in two lines. */
export function clockOf(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\s/, "\u00a0");
}

/** Cents as dollars, such as "$9.00". */
export function dollars(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
