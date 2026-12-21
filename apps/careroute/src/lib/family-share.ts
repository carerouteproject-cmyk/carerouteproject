/**
 * Family share links: a read-only copy of "My errand" that a visitor can send to a
 * relative or caregiver.
 *
 * CareRoute keeps nothing on a server, so the link carries the plan itself, in the URL's
 * fragment (after "#"). Browsers never send the fragment to the server, so the plan
 * stays between the visitor and whoever they send the link to. It holds only what the
 * family needs to help: what, which service, when, where, the code and the status.
 * Never the plan's notes (free text) or the care profile.
 */
import type { PlanStep } from "./careroute-page-types";

/** The family page's path. */
export const FAMILY_PATH = "/family";

/** One shared step, with short keys so the link stays short. */
interface SharedStepWire {
  /** What, such as "Cardiology check-up". */
  t: string;
  /** Which service, such as "Health care". */
  r: string;
  /** The service's role slot, such as "health_care", for its icon. */
  ro: string;
  /** When, as the visitor saw it. */
  w: string;
  /** When, as YYYY-MM-DDTHH:MM local time, for calendars. */
  s: string;
  /** Where. */
  p: string;
  /** The booking or order code. */
  c: string;
  /** planned, booked, ordered or cancelled. */
  st: PlanStep["status"];
}

/** A shared plan, as the family page shows it. */
export interface SharedPlan {
  /** When the link was made, YYYY-MM-DD. */
  sharedOn: string;
  steps: Array<{
    title: string;
    service: string;
    role: string;
    when: string;
    startsAt: string;
    place: string;
    code: string;
    status: PlanStep["status"];
  }>;
}

const STATUSES: ReadonlyArray<PlanStep["status"]> = ["planned", "booked", "ordered", "cancelled"];

/** At most this many steps in one link. */
const MAX_STEPS = 20;

/**
 * Turn the plan into a family link.
 *
 * @param plan - The plan steps, in time order.
 * @param origin - This site's origin, such as https://careroute-tau.vercel.app.
 * @param today - Today's date, YYYY-MM-DD.
 * @returns The link.
 */
export function familyLink(plan: PlanStep[], origin: string, today: string): string {
  const steps: SharedStepWire[] = plan.slice(0, MAX_STEPS).map((step) => ({
    t: step.title,
    r: step.roleTitle,
    ro: step.role,
    w: step.whenLabel,
    s: step.startsAt,
    p: step.place,
    c: step.code,
    st: step.status,
  }));
  const json = JSON.stringify({ v: 1, d: today, steps });
  return `${origin}${FAMILY_PATH}#${toBase64Url(json)}`;
}

/**
 * Read a family link's fragment. Anything malformed gives null, and each value is
 * trimmed to the plan's own limits, so a crafted link cannot show more than a plan could.
 *
 * @param hash - location.hash, with or without "#".
 * @returns The shared plan, or null.
 */
export function readFamilyLink(hash: string): SharedPlan | null {
  try {
    const data = JSON.parse(fromBase64Url(hash.replace(/^#/, "")));
    if (data?.v !== 1 || !Array.isArray(data.steps)) {
      return null;
    }
    const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
    return {
      sharedOn: /^\d{4}-\d{2}-\d{2}$/.test(data.d) ? data.d : "",
      steps: data.steps.slice(0, MAX_STEPS).map((step: Partial<SharedStepWire>) => ({
        title: text(step.t, 80),
        service: text(step.r, 40),
        role: text(step.ro, 40),
        when: text(step.w, 80),
        startsAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(step.s ?? "") ? step.s! : "",
        place: text(step.p, 120),
        code: text(step.c, 24),
        status: STATUSES.includes(step.st as PlanStep["status"]) ? step.st! : "planned",
      })),
    };
  } catch {
    return null;
  }
}

/** UTF-8 text to base64url (no padding). */
function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** base64url back to UTF-8 text. */
function fromBase64Url(value: string): string {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}
