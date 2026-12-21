// JSON Schema of a ride request, shared by the page's actions and the bridge's, so the
// assistant here and partner assistants describe rides the same way.
//
// A request names zones, never addresses: an agent can plan with it without personal data.

/** The service time zone, so "today" matches the rides calendar. */
export const TIME_ZONE = "America/New_York";

/**
 * The schema properties of a ride request.
 *
 * @param {{rideTypes: Array<{id: string}>, zones: Array<{id: string}>}} info - The service info.
 * @returns {object} JSON Schema properties.
 */
export function rideRequestProperties(info) {
  const zoneIds = info.zones.map((zone) => zone.id);
  return {
    rideTypeId: {
      type: "string",
      enum: info.rideTypes.map((type) => type.id),
      description: "Ride type id from get_rides_info. Use a wheelchair-accessible type when the passenger stays in a wheelchair.",
    },
    fromZone: { type: "string", enum: zoneIds, description: "Zone id of the pickup, from get_rides_info." },
    toZone: { type: "string", enum: zoneIds, description: "Zone id of the drop-off, from get_rides_info." },
    date: { type: "string", format: "date", description: "Date of the ride, YYYY-MM-DD." },
    // The runtime's schema subset has no "pattern"; the server checks the HH:MM form.
    time: { type: "string", minLength: 5, maxLength: 5, description: "24-hour time, HH:MM, such as 09:30. Its meaning is set by timeMeans." },
    timeMeans: {
      type: "string",
      enum: ["pickup", "arrive-by"],
      description: "\"pickup\": picked up at time (a quarter hour). \"arrive-by\": arrive no later than time, such as an appointment's start.",
    },
    passengers: { type: "integer", minimum: 1, maximum: 6, description: "People who travel, counting a companion only when the visitor said one comes. Default 1." },
  };
}

/** Required fields of a ride request. */
export const RIDE_REQUEST_REQUIRED = ["rideTypeId", "fromZone", "toZone", "date", "time", "timeMeans"];

/**
 * Today's date in both forms, in the service time zone.
 *
 * @param {Date} [now] - The current instant.
 */
export function todayInfo(now = new Date()) {
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now),
    label: new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(now),
  };
}
