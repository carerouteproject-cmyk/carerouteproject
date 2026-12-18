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
    /** The quote panel: the last ride priced on the page. */
    this.panel = { request: null, quote: null, refusal: null };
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
    return Object.freeze({ version: this.version, info: this.info, panel: this.panel, lastRide: this.lastRide });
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
      quoteOnPage: structuredClone(this.panel),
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
   * Price a ride and show it in the page's quote panel.
   *
   * @param {object} request - As for quote.
   */
  async showQuote(request) {
    const normalized = RidesPage.normalizeRequest(request);
    const result = await RidesApi.quote(normalized);
    this.panel = result.ok
      ? { request: normalized, quote: result.quote, refusal: null }
      : { request: normalized, quote: null, refusal: result.reason };
    this.changed();
    return { ...result, version: this.version };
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
      this.panel = { request: null, quote: null, refusal: null };
      this.changed();
    }
    return result;
  }

  // ---------------------------------------------------------------- helpers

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
