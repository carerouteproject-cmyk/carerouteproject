/**
 * The rides home page. A server component: it loads the public info from Postgres and
 * hands it to the client page, so the first paint already shows ride types and zones.
 */
import { RidesApp } from "@/components/RidesApp";
import { loadInfo } from "@/server/rides-repository";

// Prices and availability depend on bookings: never serve a cached page.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const info = await loadInfo();
  return <RidesApp info={info} />;
}
