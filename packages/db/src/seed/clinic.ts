/**
 * Demo data for Riverbend Health Clinic. Every person and place here is fictional.
 *
 * The seed is idempotent: running it again keeps existing rows and only adds slots for
 * days that have none yet, so it can run daily to keep the calendar rolling forward.
 */
import { addDays, serviceTime, today } from "@careroute/domain";
import { BOOKING_HORIZON_DAYS } from "@careroute/domain/clinic";
import type { Database } from "../client";
import { doctors, slots, specialties } from "../schema/clinic";

const SPECIALTIES = [
  { id: "general-practice", name: "General practice", description: "Check-ups, ongoing conditions and referrals." },
  { id: "cardiology", name: "Cardiology", description: "Heart and blood pressure care." },
  { id: "ophthalmology", name: "Ophthalmology", description: "Eye exams, cataract and glaucoma care." },
  { id: "physiotherapy", name: "Physiotherapy", description: "Mobility, balance and recovery after injury." },
];

const DOCTORS = [
  { id: "dr-amara-okafor", fullName: "Dr. Amara Okafor", specialtyId: "general-practice", languages: ["English", "French"], stepFreeRoom: true, floor: 0 },
  { id: "dr-lucas-moreau", fullName: "Dr. Lucas Moreau", specialtyId: "general-practice", languages: ["English", "Spanish"], stepFreeRoom: true, floor: 1 },
  { id: "dr-hana-sato", fullName: "Dr. Hana Sato", specialtyId: "cardiology", languages: ["English", "Japanese"], stepFreeRoom: true, floor: 2 },
  { id: "dr-elias-brandt", fullName: "Dr. Elias Brandt", specialtyId: "cardiology", languages: ["English", "German"], stepFreeRoom: false, floor: 3 },
  { id: "dr-priya-raman", fullName: "Dr. Priya Raman", specialtyId: "ophthalmology", languages: ["English", "Hindi"], stepFreeRoom: true, floor: 1 },
  { id: "dr-mateo-silva", fullName: "Dr. Mateo Silva", specialtyId: "physiotherapy", languages: ["English", "Spanish", "Portuguese"], stepFreeRoom: true, floor: 0 },
];

/** Consulting times on weekdays; the gap at 12:00-13:00 is lunch. */
const DAY_TIMES = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00"];

/** Share of slots shown as already taken by other patients, so the calendar looks real. */
const TAKEN_SHARE = 0.35;

/**
 * A deterministic pseudo-random number in [0, 1) from a string, so every seed run marks
 * the same slots as taken.
 *
 * @param key - Any stable string, such as a doctor id and a start time.
 */
function stableRandom(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

/**
 * Insert the clinic's specialties, doctors and the published calendar.
 *
 * @param db - The database client.
 * @param now - The current instant; the calendar starts today.
 */
export async function seedClinic(db: Database, now: Date = new Date()): Promise<void> {
  await db.insert(specialties).values(SPECIALTIES).onConflictDoNothing();
  await db.insert(doctors).values(DOCTORS).onConflictDoNothing();

  const firstDay = today(now).date;
  const rows: Array<typeof slots.$inferInsert> = [];
  for (let offset = 0; offset <= BOOKING_HORIZON_DAYS; offset += 1) {
    const day = addDays(firstDay, offset);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) {
      continue; // The clinic is closed on weekends.
    }
    for (const doctor of DOCTORS) {
      for (const time of DAY_TIMES) {
        const startsAt = serviceTime(day, time);
        rows.push({
          doctorId: doctor.id,
          startsAt,
          durationMinutes: 30,
          isBooked: stableRandom(`${doctor.id}|${startsAt.toISOString()}`) < TAKEN_SHARE,
        });
      }
    }
  }
  // The unique index on (doctor, start) makes re-runs skip slots that already exist.
  await db.insert(slots).values(rows).onConflictDoNothing();
  console.log(`clinic: ${SPECIALTIES.length} specialties, ${DOCTORS.length} doctors, ${rows.length} slots checked`);
}
