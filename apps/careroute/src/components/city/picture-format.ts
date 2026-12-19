/**
 * The layout of the two images of the city, shared by scripts/render-city.mjs, which
 * makes them, and city-picture.ts, which draws them. All sizes are in pixels.
 */
export const PICTURE = {
  /** The sphere's radius and the top of its horizon in city.webp. */
  radius: 1100,
  top: 132,
  width: 2420,
  height: 1342,
  /** city-van.webp: the van at even steps along its route, in rows of square cells. */
  frames: 96,
  columns: 12,
  cell: 184,
  /** The van's length in the cells, in sphere radii. */
  vanSize: 0.088,
} as const;
