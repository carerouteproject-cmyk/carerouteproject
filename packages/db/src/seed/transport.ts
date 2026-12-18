/**
 * Demo data for Riverbend Rides. Fictional.
 *
 * Only the ride types are seeded; the fleet starts with no bookings. Idempotent.
 */
import type { Database } from "../client";
import { rideTypes } from "../schema/transport";

const RIDE_TYPES = [
  {
    id: "standard",
    name: "Standard car",
    description: "A sedan for up to 3 passengers. The driver can stow a foldable wheelchair or walker.",
    wheelchairAccessible: false,
    maxPassengers: 3,
    fleetSize: 4,
    baseFareCents: 500,
    perMinuteCents: 45,
  },
  {
    id: "accessible-van",
    name: "Accessible van",
    description: "A van with a ramp: the passenger stays seated in their wheelchair. Room for 1 companion.",
    wheelchairAccessible: true,
    maxPassengers: 2,
    fleetSize: 2,
    baseFareCents: 900,
    perMinuteCents: 60,
  },
  {
    id: "assisted-care",
    name: "Assisted care ride",
    description: "A trained driver helps from inside the home to the reception desk. For passengers who need a steady arm.",
    wheelchairAccessible: true,
    maxPassengers: 2,
    fleetSize: 1,
    baseFareCents: 1500,
    perMinuteCents: 70,
  },
];

/**
 * Insert the ride types.
 *
 * @param db - The database client.
 */
export async function seedTransport(db: Database): Promise<void> {
  await db.insert(rideTypes).values(RIDE_TYPES).onConflictDoNothing();
  console.log(`transport: ${RIDE_TYPES.length} ride types`);
}
