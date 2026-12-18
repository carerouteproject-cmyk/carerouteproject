/**
 * The clinic's home page. A server component: it loads the public catalog from Postgres
 * and hands it to the client page, so the first paint already shows doctors and facts.
 */
import { ClinicApp } from "@/components/ClinicApp";
import { loadCatalog } from "@/server/clinic-repository";

// Availability changes with every booking: never serve a cached page.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const catalog = await loadCatalog();
  return <ClinicApp catalog={catalog} />;
}
