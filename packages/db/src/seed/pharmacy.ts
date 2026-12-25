/**
 * Demo data for Riverbend Pharmacy: common medicines and health products, with stock.
 * Prices are illustrative. Idempotent: existing products keep their current stock; the
 * nightly job calls restockPharmacy, so test orders never empty the shelves.
 */
import { eq, lt, and } from "drizzle-orm";
import type { Database } from "../client";
import { products } from "../schema/pharmacy";

const PRODUCTS = [
  { id: "paracetamol-500", name: "Paracetamol 500 mg", category: "pain-relief", usedFor: "Pain and fever", pack: "20 tablets", requiresPrescription: false, priceCents: 450, stock: 40 },
  { id: "ibuprofen-200", name: "Ibuprofen 200 mg", category: "pain-relief", usedFor: "Pain, fever and swelling", pack: "24 tablets", requiresPrescription: false, priceCents: 620, stock: 35 },
  { id: "diclofenac-gel", name: "Diclofenac gel 1%", category: "pain-relief", usedFor: "Joint and muscle pain, applied on the skin", pack: "100 g tube", requiresPrescription: false, priceCents: 1150, stock: 12 },
  { id: "loratadine-10", name: "Loratadine 10 mg", category: "allergy", usedFor: "Allergies and hay fever", pack: "30 tablets", requiresPrescription: false, priceCents: 890, stock: 20 },
  { id: "artificial-tears", name: "Lubricating eye drops", category: "eye-care", usedFor: "Dry eyes", pack: "10 ml bottle", requiresPrescription: false, priceCents: 760, stock: 18 },
  { id: "latanoprost-drops", name: "Latanoprost eye drops 0.005%", category: "eye-care", usedFor: "Glaucoma (eye pressure)", pack: "2.5 ml bottle", requiresPrescription: true, priceCents: 2450, stock: 6 },
  { id: "atorvastatin-20", name: "Atorvastatin 20 mg", category: "heart", usedFor: "High cholesterol", pack: "30 tablets", requiresPrescription: true, priceCents: 1890, stock: 15 },
  { id: "amlodipine-5", name: "Amlodipine 5 mg", category: "heart", usedFor: "High blood pressure", pack: "30 tablets", requiresPrescription: true, priceCents: 1240, stock: 14 },
  { id: "bp-monitor", name: "Talking blood pressure monitor", category: "devices", usedFor: "Measuring blood pressure at home; reads results aloud", pack: "1 device", requiresPrescription: false, priceCents: 4990, stock: 40 },
  { id: "pill-organizer", name: "Weekly pill organizer, large print", category: "devices", usedFor: "Sorting daily medicines", pack: "1 organizer", requiresPrescription: false, priceCents: 690, stock: 25 },
  { id: "vitamin-d-1000", name: "Vitamin D3 1000 IU", category: "vitamins", usedFor: "Vitamin D supplement", pack: "60 capsules", requiresPrescription: false, priceCents: 980, stock: 30 },
  { id: "oral-rehydration", name: "Oral rehydration salts", category: "digestive", usedFor: "Replacing fluids after diarrhea", pack: "10 sachets", requiresPrescription: false, priceCents: 540, stock: 0 },
];

/**
 * Insert the products.
 *
 * @param db - The database client.
 */
export async function seedPharmacy(db: Database): Promise<void> {
  await db.insert(products).values(PRODUCTS).onConflictDoNothing();
  console.log(`pharmacy: ${PRODUCTS.length} products`);
}

/**
 * Fill every shelf back up to its demo stock. A product with more keeps what it has, and
 * one that is out of stock on purpose stays so.
 *
 * @param db - The database client.
 */
export async function restockPharmacy(db: Database): Promise<void> {
  for (const { id, stock } of PRODUCTS) {
    await db.update(products).set({ stock }).where(and(eq(products.id, id), lt(products.stock, stock)));
  }
}
