// The CareRoute page object: the single source of the panel's state and operations.
//
// The React panel, site-actions.js (the assistant's tools) and site.js all import this
// module by the same URL, so they share one instance: a click and an assistant action
// change the same state.
//
// Everything here stays in the visitor's browser. CareRoute keeps no server-side data:
// the care profile holds only coarse facts (zone, needs, language), and the plan holds
// what each service confirmed (times, public places, codes), never names, phone numbers
// or street addresses.

import { Connections } from "./connections.js";
import { ROLES, ROLE_SLOTS } from "./directory.js";
import { notAskedFor, learnWants, missingParts, PART_WORDS } from "./errand-needs.js";
import { conflictsIn, linkRides, repairsFor } from "./errand-rules.js";

const PROFILE_KEY = "careroute.profile.v1";
const PLAN_KEY = "careroute.plan.v1";
const WANTS_KEY = "careroute.wants.v1";

/** Needs a visitor can record, as the ids actions take. */
export const NEEDS = [
  { id: "wheelchair", label: "Uses a wheelchair" },
  { id: "walking-aid", label: "Uses a walker or cane" },
  { id: "low-vision", label: "Low vision" },
  { id: "hard-of-hearing", label: "Hard of hearing" },
  { id: "companion", label: "Travels with a companion" },
  { id: "service-animal", label: "Travels with a service animal" },
];

/** Statuses of a plan step. */
export const STEP_STATUSES = ["planned", "booked", "ordered", "cancelled"];

/** Readable words for the visitor's local date and time. */
const DATE_LABEL = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const TIME_LABEL = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

/** Pattern of a local date and time, "YYYY-MM-DDTHH:MM". Checked here, not in the schema. */
const UPCOMING_DAYS = 21;
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Today's date in the visitor's own time zone, in both forms, with the dates of "tomorrow"
 * and "next week" worked out: a small model once read "next week" as starting tomorrow.
 *
 * @param {Date} [now]
 */
export function today(now = new Date()) {
  const inDays = (days) => DATE_LABEL.format(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12));
  // The first Monday after today; Sunday is the last day of its week.
  const toMonday = (8 - now.getDay()) % 7 || 7;
  const pad = (value) => String(value).padStart(2, "0");
  return {
    iso: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    label: DATE_LABEL.format(now),
    tomorrow: inDays(1),
    nextWeek: `${inDays(toMonday)} to ${inDays(toMonday + 6)}`,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    // The next three weeks spelled out, so the model reads a weekday instead of
    // working it out (it once called Tuesday, December 29 a Monday).
    nextDays: Array.from({ length: UPCOMING_DAYS }, (_, offset) =>
      DATE_LABEL.format(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1))),
  };
}

/**
 * Read a JSON value from browser storage.
 *
 * @param {string} key - Storage key.
 * @param {unknown} fallback - Value when missing or malformed.
 */
function readStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Write a JSON value to browser storage, ignoring a refusal (private browsing).
 *
 * @param {string} key - Storage key.
 * @param {unknown} value - Value to keep.
 */
function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The value lasts for this visit.
  }
}

/**
 * A readable label for a "YYYY-MM-DDTHH:MM" local time.
 *
 * @param {string} value - Local date and time.
 */
function whenLabel(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : `${DATE_LABEL.format(date)} at ${TIME_LABEL.format(date)}`;
}

/** Text a visitor may have pasted that looks like a phone number or an email. */
const PERSONAL_DATA = /(\+?\d[\d\s().-]{6,}\d)|([^\s@]+@[^\s@]+\.[^\s@]+)/;

/** A date such as 2026-12-29, which has as many digits as a phone number but is not one. */
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/g;

/**
 * The CareRoute panel's state and operations.
 */
export class CarePage {
  /**
   * @param {string} base - This site's base URL.
   */
  constructor(base) {
    this.listeners = new Set();
    this.version = 0;
    this.profile = readStored(PROFILE_KEY, { zone: "", needs: [], language: "" });
    this.plan = readStored(PLAN_KEY, []);
    /** The parts of the errand the visitor asked for (errand-needs.js). */
    this.wants = readStored(WANTS_KEY, []);
    // Another tab of CareRoute changed the errand: show the same one here.
    window.addEventListener("storage", (event) => {
      if (event.key === PLAN_KEY || event.key === WANTS_KEY || event.key === PROFILE_KEY) {
        this.plan = readStored(PLAN_KEY, []);
        this.wants = readStored(WANTS_KEY, []);
        this.profile = readStored(PROFILE_KEY, this.profile);
        this.changed();
      }
    });
    this.connections = new Connections({ base, onChange: () => this.changed() });
    this.snapshot = this.buildSnapshot();
  }

  // --- React store contract -------------------------------------------------------

  /** @param {() => void} listener */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.snapshot;
  }

  /** Rebuild the snapshot and tell every listener. */
  changed() {
    this.version += 1;
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** An immutable view of everything the panel shows. */
  buildSnapshot() {
    return {
      version: this.version,
      today: today(),
      profile: { ...this.profile, needs: [...this.profile.needs] },
      plan: this.sortedPlan(),
      services: this.connections.list(),
      conflicts: conflictsIn(this.plan),
      repairs: repairsFor(this.plan),
      missing: missingParts(this.wants, this.plan).map((role) => ({ role, ...PART_WORDS[role] })),
    };
  }

  /**
   * Change the plan, starting from what is stored: another tab may have saved a step
   * since this one read it.
   *
   * @param {(plan: object[]) => object[]} change
   * @param {string} [changedId] - The step whose own time changed, if one did.
   */
  changePlan(change, changedId = "") {
    this.plan = linkRides(change(linkRides(readStored(PLAN_KEY, this.plan))), changedId);
    writeStored(PLAN_KEY, this.plan);
    this.changed();
  }

  /**
   * Remember what the visitor asks for in the chat. Only the parts are kept (a doctor, a
   * ride, a pharmacy order), never the words.
   *
   * @param {string} text
   */
  hearRequest(text) {
    const wants = learnWants(this.wants, text, this.plan);
    if (JSON.stringify(wants) !== JSON.stringify(this.wants)) {
      this.wants = wants;
      writeStored(WANTS_KEY, wants);
      this.changed();
    }
  }

  /**
   * The visitor does not need a part after all.
   *
   * @param {string} role
   */
  dropWant(role) {
    this.wants = this.wants.filter((want) => want.role !== role);
    writeStored(WANTS_KEY, this.wants);
    this.changed();
  }

  /** Whether the visitor asked for other parts and never for this one, by role. */
  isNotAskedFor(role) {
    return notAskedFor(this.wants, this.plan).includes(PART_WORDS[role]?.name);
  }

  /** The parts asked for that no service has booked, by role. */
  missing() {
    return missingParts(this.wants, this.plan);
  }

  /** The roles whose service booked or ordered something. */
  bookedRoles() {
    return [...new Set(this.plan.filter((step) => step.code && (step.status === "booked" || step.status === "ordered")).map((step) => step.role))];
  }

  /** Plan steps by time, undated ones last. */
  sortedPlan() {
    return [...this.plan]
      .sort((a, b) => (a.startsAt || "9999").localeCompare(b.startsAt || "9999"))
      .map((step) => ({ ...step, whenLabel: whenLabel(step.startsAt) }));
  }

  // --- Reads ----------------------------------------------------------------------

  /**
   * Everything the assistant needs at the start of a turn. Changes nothing.
   */
  getState() {
    const snapshot = this.buildSnapshot();
    return {
      ok: true,
      today: snapshot.today,
      profile: {
        zone: snapshot.profile.zone || "not set",
        needs: snapshot.profile.needs.map((id) => NEEDS.find((need) => need.id === id)?.label || id),
        language: snapshot.profile.language || "English",
      },
      services: snapshot.services.map(({ slot, title, connection }) =>
        connection
          ? {
              tool: slot,
              role: title,
              connected: true,
              name: connection.label,
              link: connection.siteUrl,
              whatItSays: connection.description,
            }
          : { tool: slot, role: title, connected: false },
      ),
      plan: snapshot.plan.map(({ id, role, title, startsAt, whenLabel: label, place, code, status, note }) => ({
        stepId: id,
        role,
        title,
        when: startsAt ? { iso: startsAt, label } : null,
        place,
        code,
        status,
        note,
      })),
      // Worked out by code from what each service confirmed, not by the model.
      conflicts: snapshot.conflicts,
      // Asked for, and no service has booked it: never say these are done.
      notBookedYet: snapshot.missing.map(({ name }) => name),
      notAskedFor: notAskedFor(this.wants, this.plan),
    };
  }

  // --- Writes ---------------------------------------------------------------------

  /**
   * Save coarse facts about the visitor. Refuses anything that looks like contact data.
   *
   * @param {{zone?: string, needs?: string[], language?: string}} changes
   */
  updateProfile(changes) {
    const next = { ...this.profile };
    for (const field of ["zone", "language"]) {
      if (typeof changes[field] === "string") {
        const value = changes[field].trim().slice(0, 60);
        if (PERSONAL_DATA.test(value) || /\d+\s+\w+\s+(street|st|avenue|ave|road|rd)\b/i.test(value)) {
          return { ok: false, field, reason: "Keep only a neighborhood or zone here, never a street address or contact details." };
        }
        next[field] = value;
      }
    }
    if (Array.isArray(changes.needs)) {
      const known = new Set(NEEDS.map((need) => need.id));
      next.needs = [...new Set(changes.needs.filter((id) => known.has(id)))];
    }
    this.profile = next;
    writeStored(PROFILE_KEY, next);
    this.changed();
    return { ok: true, profile: this.getState().profile };
  }

  /**
   * Add a step to the errand plan, or update one by its stepId.
   *
   * @param {{stepId?: string, role: string, title: string, startsAt?: string, place?: string,
   *   code?: string, status: string, note?: string, site?: string}} input - `site` is the home
   *   page of the service that gave the code; only BookingKeeper passes it, never the model.
   */
  saveStep(input) {
    if (!ROLE_SLOTS.includes(input.role)) {
      return { ok: false, field: "role", reason: `Role must be one of ${ROLE_SLOTS.join(", ")}.` };
    }
    if (!STEP_STATUSES.includes(input.status)) {
      return { ok: false, field: "status", reason: `Status must be one of ${STEP_STATUSES.join(", ")}.` };
    }
    if (input.startsAt && !LOCAL_DATE_TIME.test(input.startsAt)) {
      return { ok: false, field: "startsAt", reason: "Give the time as YYYY-MM-DDTHH:MM, such as 2026-12-22T10:00." };
    }
    // The code is checked on its own below: eight digits in one are not a phone number.
    const text = [input.title, input.place, input.note].filter(Boolean).join(" ");
    if (PERSONAL_DATA.test(text.replace(ISO_DATE, ""))) {
      return { ok: false, field: "note", reason: "The plan keeps no phone numbers or emails. Leave contact details out." };
    }
    const code = String(input.code || "").trim();
    // The same booking saved again, without its stepId, updates its step.
    const existing = input.stepId
      ? this.plan.find((step) => step.id === input.stepId)
      : this.plan.find((step) => code && step.code === code && step.role === input.role);
    if (input.stepId && !existing) {
      return { ok: false, field: "stepId", reason: "No plan step has that stepId. Read the plan with website_get_care_plan." };
    }
    // A planned step with a made-up code would look like a booking too.
    if ((code || input.status === "booked" || input.status === "ordered") && !this.isRealCode(code, input.role) && !(code && existing?.code === code)) {
      return {
        ok: false,
        field: "code",
        reason: "No service returned that code, so nothing is booked or ordered. Do not say it is. Ask the service to book it, then save the code it returns.",
      };
    }
    // BookingKeeper may already hold this booking in a step of its own: keep what the service said.
    const known = existing?.code === code ? existing : (this.plan.find((step) => code && step.code === code && step.role === input.role) ?? existing);
    const step = {
      id: existing?.id || crypto.randomUUID(),
      role: input.role,
      title: String(input.title || "").trim().slice(0, 80),
      // Once the service itself said when it is, the model's own reading does not replace it.
      startsAt: (known?.code === code && known?.kind && known.startsAt) || input.startsAt || known?.startsAt || "",
      place: String(input.place || known?.place || "").trim().slice(0, 120),
      code: code.slice(0, 24),
      status: input.status,
      note: String(input.note || known?.note || "").trim().slice(0, 200),
      roleTitle: ROLES.find((role) => role.slot === input.role)?.title || input.role,
      // When its booking first reached the plan.
      savedAt: (known?.code === code && known.savedAt) || Date.now(),
      ...this.bookingOf(known, code),
      ...(input.site ? { site: input.site, by: input.place } : {}),
    };
    // One booking is one step: a planned step that now has this code replaces the one
    // BookingKeeper saved with it.
    this.changePlan((plan) => {
      const others = plan.filter((item) => item.id === step.id || !step.code || item.code !== step.code || item.role !== step.role);
      return others.some((item) => item.id === step.id) ? others.map((item) => (item.id === step.id ? step : item)) : [...others, step];
    });
    return { ok: true, stepId: step.id, step: { ...step, whenLabel: whenLabel(step.startsAt) } };
  }

  /**
   * What the service said about a step's booking, kept while the step keeps its code.
   *
   * @param {object | undefined} step
   * @param {string} code
   */
  bookingOf(step, code) {
    if (!step || step.code !== code) {
      return {};
    }
    const { site, by, kind, endsAt, over, verified, changeUrl, visit, was } = step;
    return { site, by, kind, endsAt, over, verified, changeUrl, visit, was };
  }

  /**
   * Keep what a service says about its own booking (errand-watch.js). An appointment that
   * moved also keeps `was`, its first time, until the errand fits again.
   *
   * @param {string} stepId
   * @param {{kind: string, startsAt: string, endsAt: string, over: number, verified: boolean, changeUrl: string}} facts
   */
  learnBooking(stepId, facts) {
    const step = this.plan.find((item) => item.id === stepId);
    if (!step || Object.entries(facts).every(([name, value]) => step[name] === value)) {
      return;
    }
    const moved = Boolean(step.kind && step.startsAt !== facts.startsAt);
    const was = moved && facts.kind === "appointment" ? { was: step.was ?? { startsAt: step.startsAt, endsAt: step.endsAt } } : {};
    this.changePlan((plan) => plan.map((item) => (item.id === stepId ? { ...item, ...facts, ...was } : item)), moved ? stepId : "");
  }

  /**
   * Whether a service, or the visitor, really gave a booking code. site.js replaces it with
   * BookingCheck's answer once the assistant runs; before that no model can call this.
   *
   * @param {string} code
   * @param {string} role - The role of the service that would have given it.
   * @returns {boolean}
   */
  isRealCode(code) {
    return Boolean(code);
  }

  /**
   * Send a request in the visitor's name, for the buttons outside the chat. site.js replaces
   * it once the assistant runs.
   *
   * @param {string} _text
   */
  askAssistant(_text) {}

  /**
   * Open the service's own page to move one booking. Nothing changes until the visitor
   * confirms it there.
   *
   * @param {import("./errand-rules.js").Repair} repair
   * @returns {boolean} False when the browser blocked the window.
   */
  openRepair(repair) {
    const step = this.plan.find((item) => item.id === repair.stepId);
    if (!step?.changeUrl) {
      return false;
    }
    const url = new URL(step.changeUrl);
    // In the hash, so the code never reaches a server log.
    url.hash = new URLSearchParams({ code: step.code, ...repair.change }).toString();
    return Boolean(window.open(url.href, "_blank", "popup,width=720,height=820"));
  }

  /**
   * Forget that appointments moved: the errand fits again, or the visitor leaves it.
   */
  settleMoves() {
    if (this.plan.some((step) => step.was)) {
      this.changePlan((plan) => plan.map(({ was: _was, ...step }) => step));
    }
  }

  /**
   * Remove one step from the plan. It cancels nothing at the service.
   *
   * @param {string} stepId - The step's id.
   */
  removeStep(stepId) {
    if (!this.plan.some((step) => step.id === stepId)) {
      return { ok: false, field: "stepId", reason: "No plan step has that stepId." };
    }
    this.changePlan((plan) => plan.filter((step) => step.id !== stepId));
    return { ok: true, removed: stepId, note: "Removed from CareRoute's plan only. Cancel the booking itself with the service." };
  }

  /** Empty the plan (panel button only). */
  clearPlan() {
    this.wants = [];
    writeStored(WANTS_KEY, []);
    this.changePlan(() => []);
  }
}

/**
 * The shared instance. `App.ready()` creates it once and loads the demo services.
 */
export const App = {
  /** @type {CarePage | null} */
  page: null,
  /** @type {Promise<CarePage> | null} */
  loading: null,

  /**
   * Create the page object once, with the demo services connected.
   *
   * @returns {Promise<CarePage>}
   */
  ready() {
    if (!this.loading) {
      this.page = new CarePage(new URL("../", import.meta.url).href);
      this.page.connections.loadDemos();
      this.loading = Promise.resolve(this.page);
    }
    return this.loading;
  },
};
