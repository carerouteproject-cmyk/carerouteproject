/**
 * "Add to calendar": an iCalendar (.ics) file with one event per dated errand step, made
 * in the browser and downloaded, so it works with Google, Apple and Outlook calendars
 * and nothing is uploaded.
 *
 * Times are "floating" (no time zone): the plan keeps the time the visitor saw, such as
 * 10:00, so the calendar shows 10:00 wherever it is opened. Each event lasts an hour,
 * since services give a start time; the reminder fires an hour before.
 */

/** What a calendar event needs from a plan step or a shared step. */
export interface CalendarStep {
  title: string;
  /** The service, such as "Health care". */
  service: string;
  /** YYYY-MM-DDTHH:MM local time, or "" when the step has no time. */
  startsAt: string;
  place: string;
  code: string;
  status: string;
}

/** How long each event lasts, in minutes. */
const EVENT_MINUTES = 60;

/**
 * Build the .ics text. Steps without a time, and cancelled ones, are left out.
 *
 * @param steps - The steps, in any order.
 * @param now - When the file is made (for DTSTAMP).
 * @returns The file's text, or "" when no step has a time.
 */
export function calendarFile(steps: CalendarStep[], now = new Date()): string {
  const events = steps.filter((step) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(step.startsAt) && step.status !== "cancelled");
  if (!events.length) {
    return "";
  }
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CareRoute//Errand//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const step of events) {
    const start = floating(step.startsAt, 0);
    const details = [step.service, step.code ? `Code ${step.code}` : "", step.status === "planned" ? "Not booked yet" : ""].filter(Boolean);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${start}-${hash(step.title + step.code)}@careroute`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${floating(step.startsAt, EVENT_MINUTES)}`,
      `SUMMARY:${escapeText(step.title || step.service)}`,
      ...(step.place ? [`LOCATION:${escapeText(step.place)}`] : []),
      `DESCRIPTION:${escapeText(`${details.join(" · ")}\nFrom CareRoute.`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(step.title || step.service)}`,
      "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  // RFC 5545: CRLF line ends, and lines folded at 75 characters.
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/**
 * Download the file in this browser.
 *
 * @param text - From calendarFile().
 * @param name - The file name, such as "careroute-errand.ics".
 */
export function downloadCalendar(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "2026-12-28T10:00" plus minutes as "20261228T100000" (local, no zone). */
function floating(value: string, plusMinutes: number): string {
  // value is checked as YYYY-MM-DDTHH:MM before it gets here.
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0] = value.split(/[-T:]/).map(Number);
  // Date.UTC only does the calendar arithmetic; no time zone is applied.
  const moment = new Date(Date.UTC(year, month - 1, day, hour, minute + plusMinutes));
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${moment.getUTCFullYear()}${pad(moment.getUTCMonth() + 1)}${pad(moment.getUTCDate())}T${pad(moment.getUTCHours())}${pad(moment.getUTCMinutes())}00`;
}

/** Escape text for an iCalendar value. */
function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold a line longer than 75 characters into continuation lines. */
function fold(line: string): string {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 75) {
    parts.push(rest.slice(0, 75));
    rest = ` ${rest.slice(75)}`;
  }
  parts.push(rest);
  return parts.join("\r\n");
}

/** A short, stable id from text, so re-imports update rather than duplicate. */
function hash(text: string): string {
  let value = 0;
  for (const char of text) {
    value = (value * 31 + char.charCodeAt(0)) | 0;
  }
  return (value >>> 0).toString(36);
}
