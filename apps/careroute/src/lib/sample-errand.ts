/**
 * The made-up errand that the hero's city and "See an example" repair. The clinic moves the
 * visit from 9:00 AM to 2:30 PM; what clashes and which times fit comes from the rules a
 * real errand uses (public/js/errand-rules.js), never from here.
 */
import { importPublicModule } from "@careroute/agent-kit/react";
import type { Repair } from "@/lib/careroute-page-types";

/** A step of the sample errand, as errand-rules.js reads it. */
interface SampleStep {
  id: string;
  kind: string;
  title: string;
  startsAt: string;
  endsAt: string;
  status: string;
}

/** The parts of errand-rules.js used here. */
interface Rules {
  linkRides(plan: SampleStep[]): SampleStep[];
  repairsFor(plan: SampleStep[]): Repair[];
  dayLabel(value: string): string;
}

/** Next Tuesday, "YYYY-MM-DD". */
function nextTuesday(): string {
  const day = new Date();
  day.setDate(day.getDate() + ((9 - day.getDay()) % 7 || 7));
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

/** The sample errand: everything fits a visit at 9:00 AM. */
function sample(date: string): SampleStep[] {
  const step = (id: string, kind: string, title: string, from: string, to: string) => ({ id, kind, title, startsAt: `${date}T${from}`, endsAt: `${date}T${to}`, status: "booked" });
  return [
    step("visit", "appointment", "Dr. Hana Sato", "09:00", "09:30"),
    step("van", "ride", "Wheelchair van", "08:27", "08:45"),
    step("monitor", "delivery", "Blood pressure monitor", "15:00", "18:00"),
  ];
}

/** The sample's day, and the moves it needs once the clinic moved the visit to 2:30 PM. */
export async function sampleRepairs(): Promise<{ day: string; repairs: Repair[] }> {
  const rules = await importPublicModule<Rules>("/js/errand-rules.js");
  const date = nextTuesday();
  // The ride is tied to the visit first, as it is when a real one is booked.
  const plan = rules.linkRides(sample(date)).map((step) => (step.id === "visit" ? { ...step, startsAt: `${date}T14:30`, endsAt: `${date}T15:00` } : step));
  return { day: rules.dayLabel(`${date}T12:00`), repairs: rules.repairsFor(plan) };
}
