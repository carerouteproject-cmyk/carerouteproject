/**
 * The layout of the city's images, shared by scripts/render-city.mjs, which makes them,
 * and city-picture.ts, which draws them. Sizes are in pixels of the standard images; the
 * "-large" ones, for sharp screens, are LARGE times as big.
 */
export const LARGE = 2;

export const PICTURE = {
  /** city.webp: the sphere's radius, the top of its horizon and the image's size. */
  radius: 1100,
  top: 132,
  width: 2420,
  height: 1342,
  /** city-van.webp: the van at even steps along its route, in rows of square cells. */
  van: { frames: 96, columns: 12, cell: 184, size: 0.088 },
  /** city-cars.webp: one row per car of TRAFFIC, at even steps across the city. */
  cars: { frames: 48, cell: 64 },
  /** city-front.webp: for each of LANES, the shape of what stands in front of it, stacked. */
  frontScale: 0.5,
} as const;
