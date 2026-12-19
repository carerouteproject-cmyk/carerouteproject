/**
 * Each doctor's portrait, by the id in the clinic's catalog. The doctors are fictional, so
 * the portraits are 3D drawings (scene/doctors-3d.ts, scripts/render-clinic.mjs). To use
 * another picture, replace the .webp file.
 */
import type { StaticImageData } from "next/image";
import okafor from "./scene/dr-amara-okafor.webp";
import brandt from "./scene/dr-elias-brandt.webp";
import sato from "./scene/dr-hana-sato.webp";
import moreau from "./scene/dr-lucas-moreau.webp";
import silva from "./scene/dr-mateo-silva.webp";
import raman from "./scene/dr-priya-raman.webp";

const PORTRAITS: Record<string, StaticImageData> = {
  "dr-amara-okafor": okafor,
  "dr-elias-brandt": brandt,
  "dr-hana-sato": sato,
  "dr-lucas-moreau": moreau,
  "dr-mateo-silva": silva,
  "dr-priya-raman": raman,
};

/**
 * The address of a doctor's portrait.
 *
 * @param doctorId - The doctor's id.
 * @returns The image's URL, or undefined for a doctor without one.
 */
export function portraitOf(doctorId: string): string | undefined {
  return PORTRAITS[doctorId]?.src;
}
