/** Each vehicle's picture, by ride type id (scripts/render-rides.mjs). */
import van from "./scene/ride-accessible-van.webp";
import care from "./scene/ride-assisted-care.webp";
import car from "./scene/ride-standard.webp";

export const PICTURES: Record<string, typeof car> = { standard: car, "accessible-van": van, "assisted-care": care };
