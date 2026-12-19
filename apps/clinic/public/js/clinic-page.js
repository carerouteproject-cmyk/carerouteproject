// The clinic page object: the single source of page state and operations.
//
// Three callers share this one module instance, as the agentify-website skill requires:
//   - the React page (src/components), which imports it by URL and subscribes to it;
//   - site-actions.js, which wraps its operations as website_* tools for the assistant;
//   - site.js, which asks it for the confirmation dialog's details.
// They must all import it by the same URL (/js/clinic-page.js, no ?v= query), or the
// browser would create a second, separate copy of the state.
//
// Business rules are NOT here: they run on the clinic's server (@careroute/domain/clinic).
// Operations return {ok: false, reason, field} to refuse, and throw only on unexpected
// failures.

import { ClinicApi } from "./clinic-api.js";

/** Readable names of the access support the clinic arranges (mirrors the domain list). */
const ACCESS_NEEDS = [
  { id: "wheelchair", name: "Wheelchair access" },
  { id: "sign-language", name: "Sign language interpreter" },
  { id: "large-print", name: "Large-print documents" },
  { id: "companion", name: "A companion joins the visit" },
];

/** How many days ahead the clinic publishes its calendar (mirrors the domain rule). */
const BOOKING_HORIZON_DAYS = 30;

/** How many of the times on the page the assistant's state lists. The page always shows
    some, and the visitor pays for every word: a search returns the rest. */
const STATE_SLOTS = 10;

/** The service time zone, so "today" matches the clinic's calendar. */
const TIME_ZONE = "America/New_York";

/**
 * Holds what the page shows and the operations that change it.
 */
export class ClinicPage {
  /**
   * @param {object} catalog - The clinic catalog: facts, specialties and doctors.
   */
  constructor(catalog) {
    this.catalog = catalog;
    /** Increments on every visible change, so stale writes can be detected. */
    this.version = 0;
    /** The results panel: the last search shown on the page. */
    this.panel = { criteria: null, slots: [], truncated: false, refusal: null };
    /** The visitor's last booking on this page (their own receipt only). */
    this.lastBooking = null;
    /** Number of the latest search, so a slow earlier answer never replaces it. */
    this.latestSearch = 0;
    this.listeners = new Set();
    this.snapshot = this.buildSnapshot();
  }

  // ---------------------------------------------------------------- state for React

  /**
   * Subscribe to changes (React's useSyncExternalStore contract).
   *
   * @param {() => void} listener - Called after every change.
   * @returns {() => void} Unsubscribe.
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** The current immutable snapshot (React's useSyncExternalStore contract). */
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
      catalog: this.catalog,
      panel: this.panel,
      lastBooking: this.lastBooking,
    });
  }

  // ---------------------------------------------------------------- state for agents

  /**
   * The page state as plain JSON for the assistant: facts, catalog, today's date, the
   * results panel and the visitor's own last booking. Computed on every call, because the
   * page may stay open past midnight.
   */
  getState() {
    const now = new Date();
    const todayIso = ClinicPage.isoDate(now);
    return {
      today: { date: todayIso, label: ClinicPage.dayLabel(now) },
      bookableUntil: ClinicPage.addDays(todayIso, BOOKING_HORIZON_DAYS),
      clinic: { ...this.catalog.facts },
      specialties: this.catalog.specialties.map((item) => ({ ...item })),
      doctors: this.catalog.doctors.map((doctor) => ({ ...doctor, languages: [...doctor.languages] })),
      accessSupport: ACCESS_NEEDS.map((need) => ({ ...need })),
      resultsOnPage: {
        ...structuredClone({ ...this.panel, slots: this.panel.slots.slice(0, STATE_SLOTS) }),
        moreSlotsOnPage: Math.max(0, this.panel.slots.length - STATE_SLOTS),
      },
      yourLastBooking: this.lastBooking ? structuredClone(this.lastBooking) : null,
      version: this.version,
    };
  }

  /** Specialty ids, for action schemas: an enum stops the model inventing ids. */
  specialtyIds() {
    return this.catalog.specialties.map((item) => item.id);
  }

  /** Doctor ids, for action schemas. */
  doctorIds() {
    return this.catalog.doctors.map((doctor) => doctor.id);
  }

  /** Access support ids, for action schemas. */
  accessNeedIds() {
    return ACCESS_NEEDS.map((need) => need.id);
  }

  // ---------------------------------------------------------------- operations

  /**
   * Find free appointment times. Reads only: the page does not change.
   *
   * @param {{specialtyId?: string, doctorId?: string, fromDate: string, toDate: string, stepFreeOnly?: boolean}} search
   * @returns {Promise<object>} {ok: true, slots, truncated} or a refusal.
   */
  findTimes(search) {
    return ClinicApi.searchSlots(search);
  }

  /**
   * Find free times and show them in the page's results panel.
   *
   * @param {object} search - As for findTimes.
   * @returns {Promise<object>} The search result, which is now on the page.
   */
  async showTimes(search) {
    this.latestSearch += 1;
    const number = this.latestSearch;
    const result = await ClinicApi.searchSlots(search);
    if (number !== this.latestSearch) {
      return { ...result, version: this.version };
    }
    this.panel = result.ok
      ? { criteria: { ...search }, slots: result.slots, truncated: result.truncated, refusal: null }
      : { criteria: { ...search }, slots: [], truncated: false, refusal: result.reason };
    this.changed();
    return { ...result, version: this.version };
  }

  /**
   * The read-only check an irreversible booking runs first. Changes nothing.
   *
   * @param {object} booking - slotId, fullName, phone, accessNeeds, note.
   * @returns {Promise<object>} {ok: true, summary} or a refusal.
   */
  checkBooking(booking) {
    // A read with no personal data, so nothing is sent before the visitor answers.
    return ClinicApi.checkSlot(ClinicPage.normalizeBooking(booking));
  }

  /**
   * Book an appointment and show the receipt on the page.
   *
   * @param {object} booking - slotId, fullName, phone, accessNeeds, note.
   * @returns {Promise<object>} {ok: true, receipt} or a refusal.
   */
  async book(booking) {
    const result = await ClinicApi.book(ClinicPage.normalizeBooking(booking));
    if (result.ok) {
      this.lastBooking = result.receipt;
      // The booked time is no longer free: drop it from the results panel.
      this.panel = { ...this.panel, slots: this.panel.slots.filter((slot) => slot.slotId !== booking.slotId) };
      this.changed();
    }
    return result;
  }

  // ---------------------------------------------------------------- helpers

  /**
   * Fill optional fields so the server always gets the full shape.
   *
   * @param {object} booking - The booking as given.
   */
  static normalizeBooking(booking) {
    return {
      slotId: booking.slotId,
      fullName: booking.fullName ?? "",
      phone: booking.phone ?? "",
      accessNeeds: booking.accessNeeds ?? [],
      note: booking.note ?? "",
    };
  }

  /** ISO date of an instant in the clinic's time zone. */
  static isoDate(moment) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(moment);
  }

  /** Readable date with weekday in the clinic's time zone, such as "Tue, Jan 5, 2027". */
  static dayLabel(moment) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(moment);
  }

  /** Add whole days to an ISO date. */
  static addDays(isoDate, days) {
    const moment = new Date(`${isoDate}T12:00:00Z`);
    moment.setUTCDate(moment.getUTCDate() + days);
    return moment.toISOString().slice(0, 10);
  }
}

/**
 * Holder of the single page object, as the skill's templates expect (`App.page`).
 */
export class App {
  /** @type {ClinicPage | null} */
  static instance = null;

  /** @type {Promise<ClinicPage> | null} */
  static loading = null;

  /**
   * The page object. Throws if read before ready() resolved, which would be a bug in the
   * boot order (site.js always awaits ready() first).
   */
  static get page() {
    if (!App.instance) {
      throw new Error("The clinic page object is not ready yet.");
    }
    return App.instance;
  }

  /**
   * Create the page object once, from a catalog the server already rendered or, when
   * none is given, from the API.
   *
   * @param {object} [catalog] - The catalog the server component passed to the page.
   * @returns {Promise<ClinicPage>} The single page object.
   */
  static ready(catalog) {
    if (App.instance) {
      return Promise.resolve(App.instance);
    }
    if (!App.loading) {
      App.loading = (catalog ? Promise.resolve(catalog) : ClinicApi.catalog()).then((loaded) => {
        App.instance = new ClinicPage(loaded);
        return App.instance;
      });
    }
    return App.loading;
  }
}
