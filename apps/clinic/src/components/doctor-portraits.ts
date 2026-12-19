/**
 * Each doctor's two pictures, by the id in the clinic's catalog: a large portrait and a
 * close-up of the face. The doctors are fictional and the pictures were made with AI, so
 * they show no real person; the page says so under "Meet our doctors". To change one,
 * replace the .webp files: 760x836 for the portrait, 240x240 for the face.
 */
import type { StaticImageData } from "next/image";
import okaforFace from "./doctors/dr-amara-okafor-face.webp";
import okafor from "./doctors/dr-amara-okafor.webp";
import brandtFace from "./doctors/dr-elias-brandt-face.webp";
import brandt from "./doctors/dr-elias-brandt.webp";
import satoFace from "./doctors/dr-hana-sato-face.webp";
import sato from "./doctors/dr-hana-sato.webp";
import moreauFace from "./doctors/dr-lucas-moreau-face.webp";
import moreau from "./doctors/dr-lucas-moreau.webp";
import silvaFace from "./doctors/dr-mateo-silva-face.webp";
import silva from "./doctors/dr-mateo-silva.webp";
import ramanFace from "./doctors/dr-priya-raman-face.webp";
import raman from "./doctors/dr-priya-raman.webp";

/** A doctor's pictures. */
interface DoctorPictures {
  portrait: StaticImageData;
  face: StaticImageData;
}

const PICTURES: Record<string, DoctorPictures> = {
  "dr-amara-okafor": { portrait: okafor, face: okaforFace },
  "dr-elias-brandt": { portrait: brandt, face: brandtFace },
  "dr-hana-sato": { portrait: sato, face: satoFace },
  "dr-lucas-moreau": { portrait: moreau, face: moreauFace },
  "dr-mateo-silva": { portrait: silva, face: silvaFace },
  "dr-priya-raman": { portrait: raman, face: ramanFace },
};

/**
 * A doctor's pictures.
 *
 * @param doctorId - The doctor's id.
 * @returns The pictures, or undefined for a doctor without them.
 */
export function picturesOf(doctorId: string): DoctorPictures | undefined {
  return PICTURES[doctorId];
}

/**
 * A doctor's initials, for when there is no picture.
 *
 * @param name - The doctor's full name.
 */
export function initialsOf(name: string): string {
  return name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .map((word) => word[0])
    .join("");
}
