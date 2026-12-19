/** How the page writes days, names and prices. Days are in the pharmacy's time zone. */

/** How many days ahead an order can be scheduled (mirrors the domain rule). */
const HORIZON_DAYS = 14;

/** A day to pick: the date sent and the words shown. */
export interface OrderDay {
  date: string;
  label: string;
}

/** Every day the pharmacy is open, from today. It closes on Sundays. */
export function orderDays(): OrderDay[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const words = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
  return Array.from({ length: HORIZON_DAYS + 1 }, (_, index) => {
    // Read at noon, so no zone moves the day.
    const day = new Date(`${today}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + index);
    const label = words.format(day);
    return { day, date: day.toISOString().slice(0, 10), label: index === 0 ? `Today, ${label}` : index === 1 ? `Tomorrow, ${label}` : label };
  })
    .filter(({ day }) => day.getUTCDay() !== 0)
    .map(({ date, label }) => ({ date, label }));
}

/** A product's name whose strength never breaks in two lines, such as "5 mg". */
export function nameOf(name: string): string {
  return name.replace(/(\d) (mg|IU)\b/, "$1\u00a0$2");
}

/** Cents as dollars, such as "$9.00". */
export function dollars(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
