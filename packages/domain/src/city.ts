/**
 * The demo city, Riverbend, where every CareRoute partner service operates.
 *
 * Agents talk about places by zone, never by street address: a zone is enough to
 * plan a trip, and a street address is personal data that only the visitor types on a
 * site's own form.
 */

/** Every zone of the city, as the id actions take. */
export const ZONE_IDS = ["downtown", "northside", "eastgate", "lakeshore", "old-town", "hillcrest"] as const;

/** A zone id, such as "lakeshore". */
export type ZoneId = (typeof ZONE_IDS)[number];

/** Readable zone names. */
export const ZONE_NAMES: Record<ZoneId, string> = {
  downtown: "Downtown",
  northside: "Northside",
  eastgate: "Eastgate",
  lakeshore: "Lakeshore",
  "old-town": "Old Town",
  hillcrest: "Hillcrest",
};

/**
 * Typical driving minutes between zones. The matrix is symmetric, so only one
 * direction is listed; `travelMinutes` looks up both.
 */
const TRAVEL_MINUTES: Partial<Record<`${ZoneId}|${ZoneId}`, number>> = {
  "downtown|northside": 14,
  "downtown|eastgate": 12,
  "downtown|lakeshore": 18,
  "downtown|old-town": 8,
  "downtown|hillcrest": 16,
  "northside|eastgate": 15,
  "northside|lakeshore": 26,
  "northside|old-town": 17,
  "northside|hillcrest": 12,
  "eastgate|lakeshore": 20,
  "eastgate|old-town": 16,
  "eastgate|hillcrest": 22,
  "lakeshore|old-town": 13,
  "lakeshore|hillcrest": 28,
  "old-town|hillcrest": 19,
};

/** Minutes for a trip inside one zone. */
const SAME_ZONE_MINUTES = 7;

/**
 * Check that a value is a known zone id.
 *
 * @param value - The candidate.
 */
export function isZoneId(value: string): value is ZoneId {
  return (ZONE_IDS as readonly string[]).includes(value);
}

/**
 * Typical driving time between two zones, in whole minutes.
 *
 * @param from - The pickup zone.
 * @param to - The drop-off zone.
 */
export function travelMinutes(from: ZoneId, to: ZoneId): number {
  if (from === to) {
    return SAME_ZONE_MINUTES;
  }
  const minutes = TRAVEL_MINUTES[`${from}|${to}`] ?? TRAVEL_MINUTES[`${to}|${from}`];
  if (minutes === undefined) {
    // Every pair is listed above; reaching this means the matrix and ZONE_IDS disagree.
    throw new Error(`No travel time between ${from} and ${to}.`);
  }
  return minutes;
}

/** The zone list in the shape a state reader returns. */
export function listZones(): Array<{ id: ZoneId; name: string }> {
  return ZONE_IDS.map((id) => ({ id, name: ZONE_NAMES[id] }));
}
