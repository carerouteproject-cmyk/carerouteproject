/**
 * TypeScript view of the browser page object in public/js/careroute-page.js.
 *
 * The page object is plain JavaScript because the agent runtime loads it too; these
 * types describe the parts the React panel uses.
 */
import type { PageStore } from "@careroute/agent-kit/react";

/** A site connected to a role. */
export interface Connection {
  networkUrl: string;
  siteUrl: string;
  label: string;
  description: string;
  sampleQueries: string[];
  sharesActions: boolean;
  demo: boolean;
  /** True for a default that is a real site built by another team (not a Riverbend demo). */
  external?: boolean;
}

/** One role and the site that fills it, if any. */
export interface ServiceRole {
  slot: string;
  title: string;
  hint: string;
  connection: Connection | null;
  /** True when a Riverbend demo site exists for this role. */
  hasDemo: boolean;
}

/** One step of the errand plan. */
export interface PlanStep {
  id: string;
  role: string;
  roleTitle: string;
  title: string;
  startsAt: string;
  whenLabel: string;
  place: string;
  code: string;
  status: "planned" | "booked" | "ordered" | "cancelled";
  note: string;
  /** What the service itself said about the booking (public/js/errand-watch.js). */
  site?: string;
  /** The name of the service that gave the code: `place` may be the model's words. */
  by?: string;
  kind?: "appointment" | "ride" | "delivery" | "pickup";
  endsAt?: string;
  /** The service's page to move the booking. */
  changeUrl?: string;
  /** True when the service's signature on its receipt was checked. */
  verified?: boolean;
}

/** One booking to move, and the time that fits (public/js/errand-rules.js). */
export interface Repair {
  stepId: string;
  label: string;
  why: string;
  conflict: string;
  name: string;
  before: string;
  after: string;
  next: string;
  change: Record<string, string>;
}

/** A part of the errand the visitor asked for that no service has booked (public/js/errand-needs.js). */
export interface MissingPart {
  role: string;
  name: string;
  /** The button's words. */
  book: string;
  /** The message the button sends. */
  ask: string;
}

/** The panel's immutable snapshot. */
export interface CareSnapshot {
  version: number;
  today: { iso: string; label: string; tomorrow: string; nextWeek: string; timeZone: string };
  profile: { zone: string; needs: string[]; language: string };
  plan: PlanStep[];
  services: ServiceRole[];
  /** What does not fit together, in plain sentences. */
  conflicts: string[];
  /** The moves that would make it fit. */
  repairs: Repair[];
  missing: MissingPart[];
}

/** A refusal or success from a page operation. */
export type PageResult = { ok: true } | { ok: false; reason: string; field?: string };

/** The connections helper on the page object. */
export interface ConnectionsApi {
  connect(slot: string, address: string): Promise<PageResult>;
  disconnect(slot: string): void;
  reset(slot: string): void;
}

/** The page object. */
export interface CarePageObject extends PageStore<CareSnapshot> {
  connections: ConnectionsApi;
  updateProfile(changes: { zone?: string; needs?: string[]; language?: string }): PageResult;
  removeStep(stepId: string): PageResult;
  clearPlan(): void;
  /** Open the service's own page to move a booking; false when the browser blocked it. */
  openRepair(repair: Repair): boolean;
  askAssistant(text: string): void;
  dropWant(role: string): void;
}

/** The module's exports. */
export interface CarePageModule {
  App: { ready(): Promise<CarePageObject> };
  NEEDS: Array<{ id: string; label: string }>;
}
