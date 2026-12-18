/**
 * Seed every service's demo data. Run with `npm run db:seed -w @careroute/db`.
 *
 * Safe to run repeatedly (for example once a day by a cron job): existing rows are kept
 * and new calendar days are added.
 */
import { getDb } from "../client";
import { seedClinic } from "./clinic";
import { seedPharmacy } from "./pharmacy";
import { seedTransport } from "./transport";

async function main(): Promise<void> {
  const db = getDb();
  await seedClinic(db);
  await seedTransport(db);
  await seedPharmacy(db);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  });
