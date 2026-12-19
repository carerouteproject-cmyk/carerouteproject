// The rides page object: the single source of page state and operations.
//
// Three callers share this one module instance, as the agentify-website skill requires:
//   - the React page (src/components), which imports it by URL and subscribes to it;
//   - site-actions.js, which wraps its operations as website_* tools for the assistant;
//   - site.js, which asks it for the confirmation dialog's details.
// They must all import it by the same URL (/js/rides-page.js, no ?v= query).
//
// Business rules are NOT here: they run on the server (@careroute/domain/transport).

import { RidesApi } from "./rides-api.js";
import { todayInfo } from "./ride-schema.js";

/** How many days ahead rides can be booked (mirrors the domain rule). */
const BOOKING_HORIZON_DAYS = 30;

/**
 * Holds what the page shows and the operations that change it.
 */
export class RidesPage {
  /**
   * @param {object} info - Facts, ride types, zones and driver help.
   */
  constructor(info) {
    this.info = info;
    this.version = 0;
    /** The trip being planned on the page: zones and times, never addresses. */
    this.trip = { fromZone: null, toZone: null, ...RidesPage.firstTime(), timeMeans: "pickup", passengers: 1 };
    /** That trip with each ride type: {rideTypeId, quote, refusal}. Empty until both zones are chosen. */
    this.options = [];
    /** The ride type chosen for the trip, whose booking form is open. */
    this.chosenId = null;
    /** Number of the latest pricing, so a slow earlier answer never replaces it. */
    this.latestPricing = 0;
    /** The visitor's last booking on this page (their own receipt only). */
    this.lastRide = null;
    this.listeners = new Set();
    this.snapshot = this.buildSnapshot();
  }

  // ---------------------------------------------------------------- state for React

  /** Subscribe to changes (React's useSyncExternalStore contract). */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** The current immutable snapshot. */
  getSnapshot() {
    return this.snapshot;
  }

  /** Record a visible change: bump the version, rebuild the snapshot, notify React. */
  changed() {
    this.version += 1;
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Build a fresh, frozen view of the page state. */
  buildSnapshot() {
    return Object.freeze({
      version: this.version,
      info: this.info,
      trip: this.trip,
      options: this.options,
      chosenId: this.chosenId,
      lastRide: this.lastRide,
    });
  }

  // ---------------------------------------------------------------- state for agents

  /** The page state as plain JSON for the assistant, computed on every call. */
  getState() {
    const today = todayInfo();
    const until = new Date(`${today.date}T12:00:00Z`);
    until.setUTCDate(until.getUTCDate() + BOOKING_HORIZON_DAYS);
    return {
      today,
      bookableUntil: until.toISOString().slice(0, 10),
      service: { ...this.info.facts },
      rideTypes: this.info.rideTypes.map((type) => ({
        ...type,
        fareRule: `${RidesPage.money(type.baseFareCents)} plus ${RidesPage.money(type.perMinuteCents)} per minute of travel`,
      })),
      zones: this.info.zones.map((zone) => ({ ...zone })),
      driverHelp: this.info.assistance.map((option) => ({ ...option })),
      tripOnPage: {
        ...this.trip,
        chosenRideTypeId: this.chosenId,
        options: this.options.map(({ rideTypeId, quote, refusal }) => ({
          rideTypeId,
          ...(quote ? { pickupAt: quote.pickupAt.label, arrivalAt: quote.arrivalAt.label, fare: quote.fare.label } : { refusal }),
        })),
      },
      yourLastRide: this.lastRide ? structuredClone(this.lastRide) : null,
      version: this.version,
    };
  }

  /** Ride type ids, zone ids and help ids, for action schemas. */
  assistanceIds() {
    return this.info.assistance.map((option) => option.id);
  }

  // ---------------------------------------------------------------- operations

  /**
   * Price a ride and check a vehicle is free. Reads only.
   *
   * @param {object} request - rideTypeId, fromZone, toZone, date, time, timeMeans, passengers.
   */
  quote(request) {
    return RidesApi.quote(RidesPage.normalizeRequest(request));
  }

  /**
   * Change the trip planned on the page. Once it has both zones, every ride type is
   * priced for it. The assistant's show_ride_quote ends here too.
   *
   * @param {object} changes - Any of fromZone, toZone, date, time, timeMeans, passengers.
   * @param {string | null} [chosenId] - The ride type to open; by default the open one stays.
   */
  async planTrip(changes, chosenId = this.chosenId) {
    this.trip = { ...this.trip, ...changes };
    this.chosenId = chosenId;
    this.latestPricing += 1;
    const number = this.latestPricing;
    const { trip } = this;
    if (!trip.fromZone || !trip.toZone) {
      this.options = [];
      this.chosenId = null;
      this.changed();
      return;
    }
    // The earlier prices stay, and the page shows them as being updated, until the new ones arrive.
    this.changed();
    const options = await Promise.all(
      this.info.rideTypes.map(async ({ id }) => {
        const result = await RidesApi.quote(RidesPage.normalizeRequest({ ...trip, rideTypeId: id })).catch(() => ({
          ok: false,
          reason: "The price could not be read. Please try again.",
        }));
        return { rideTypeId: id, trip, quote: result.ok ? result.quote : null, refusal: result.ok ? null : result.reason };
      }),
    );
    if (number === this.latestPricing) {
      this.options = options;
      this.changed();
    }
  }

  /**
   * Open a ride type's booking form for the trip on the page, or close it.
   *
   * @param {string | null} rideTypeId - The ride type, or null to close.
   */
  chooseRide(rideTypeId) {
    this.chosenId = rideTypeId;
    this.changed();
  }

  /**
   * Price a ride and show it on the page: the route on the map, every ride type's price
   * and the asked one open.
   *
   * @param {object} request - As for quote.
   */
  async showQuote(request) {
    const { rideTypeId, ...trip } = RidesPage.normalizeRequest(request);
    await this.planTrip(trip, rideTypeId);
    const shown = this.options.find((option) => option.rideTypeId === rideTypeId);
    if (shown?.quote) {
      return { ok: true, quote: shown.quote, version: this.version };
    }
    return { ok: false, reason: shown?.refusal ?? "The page shows a newer trip.", version: this.version };
  }

  /**
   * The read-only check an irreversible booking runs first. Changes nothing.
   *
   * @param {object} booking - The request plus addresses, name, phone, assistance, note.
   */
  async checkBooking(booking) {
    // A read with zones only, so nothing personal is sent before the visitor answers;
    // the booking checks the addresses, name and phone.
    const normalized = RidesPage.normalizeBooking(booking);
    const quoted = await RidesApi.quote(RidesPage.normalizeRequest(normalized));
    if (!quoted.ok) {
      return quoted;
    }
    const names = new Map(this.info.assistance.map((option) => [option.id, option.name]));
    return { ...quoted, assistance: normalized.assistance.map((id) => names.get(id) ?? id) };
  }

  /**
   * Book a ride and show the receipt on the page.
   *
   * @param {object} booking - As for checkBooking.
   */
  async book(booking) {
    const result = await RidesApi.book(RidesPage.normalizeBooking(booking));
    if (result.ok) {
      this.lastRide = result.receipt;
      this.latestPricing += 1;
      this.trip = { ...this.trip, fromZone: null, toZone: null };
      this.options = [];
      this.chosenId = null;
      this.changed();
    }
    return result;
  }

  // ---------------------------------------------------------------- helpers

  /** The date and time the page starts with: tomorrow at 10:00, which is always bookable. */
  static firstTime() {
    const day = new Date(`${todayInfo().date}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1);
    return { date: day.toISOString().slice(0, 10), time: "10:00" };
  }

  /** Fill a request's defaults so the server always gets the full shape. */
  static normalizeRequest(request) {
    return {
      rideTypeId: request.rideTypeId,
      fromZone: request.fromZone,
      toZone: request.toZone,
      date: request.date,
      time: request.time,
      timeMeans: request.timeMeans ?? "pickup",
      passengers: request.passengers ?? 1,
    };
  }

  /** Fill a booking's optional fields. */
  static normalizeBooking(booking) {
    return {
      ...RidesPage.normalizeRequest(booking),
      pickupAddress: booking.pickupAddress ?? "",
      dropoffAddress: booking.dropoffAddress ?? "",
      fullName: booking.fullName ?? "",
      phone: booking.phone ?? "",
      assistance: booking.assistance ?? [],
      note: booking.note ?? "",
    };
  }

  /** Cents as dollars, such as "$9.00". */
  static money(cents) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  }
}

/**
 * Holder of the single page object, as the skill's templates expect (`App.page`).
 */
export class App {
  /** @type {RidesPage | null} */
  static instance = null;

  /** @type {Promise<RidesPage> | null} */
  static loading = null;

  /** The page object. Throws if read before ready() resolved. */
  static get page() {
    if (!App.instance) {
      throw new Error("The rides page object is not ready yet.");
    }
    return App.instance;
  }

  /**
   * Create the page object once, from the info the server rendered or from the API.
   *
   * @param {object} [info] - The info the server component passed to the page.
   */
  static ready(info) {
    if (App.instance) {
      return Promise.resolve(App.instance);
    }
    if (!App.loading) {
      App.loading = (info ? Promise.resolve(info) : RidesApi.info()).then((loaded) => {
        App.instance = new RidesPage(loaded);
        return App.instance;
      });
    }
    return App.loading;
  }
}
