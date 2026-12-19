/**
 * Each vehicle's photo, by ride type id. They were made with AI and show no real person;
 * the page says so under the cards. The vehicles driving on the map are still the 3D ones.
 */
import van from "./vehicle-photos/accessible-van.webp";
import care from "./vehicle-photos/assisted-care.webp";
import car from "./vehicle-photos/standard.webp";

export const PICTURES: Record<string, typeof car> = { standard: car, "accessible-van": van, "assisted-care": care };
