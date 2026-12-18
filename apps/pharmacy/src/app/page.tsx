/**
 * The pharmacy home page. A server component: it loads the public info and the full
 * catalog, so the first paint already shows products.
 */
import { PharmacyApp } from "@/components/PharmacyApp";
import { loadInfo, searchProducts } from "@/server/pharmacy-repository";

// Stock changes with every order: never serve a cached page.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [info, catalog] = [loadInfo(), await searchProducts({})];
  return <PharmacyApp info={info} initialProducts={catalog.products} />;
}
