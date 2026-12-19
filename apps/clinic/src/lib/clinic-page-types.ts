/**
 * TypeScript view of the browser page object in public/js/clinic-page.js.
 *
 * That module is plain JavaScript because the agent runtime loads it directly; these
 * types let the React code use it safely. Keep them in step with the module.
 */
import type { ClinicCatalog, PublicSlot, BookingReceipt } from "@/server/clinic-types";

/** A refusal from the clinic: nothing changed. */
export interface Refusal {
  ok: false;
  reason: string;
  field?: string;
}

/** What the page's results panel shows. */
export interface ResultsPanel {
  criteria: SlotSearchInput | null;
  slots: PublicSlot[];
  truncated: boolean;
  refusal: string | null;
}

/** A slot search as the page and the assistant send it. */
export interface SlotSearchInput {
  specialtyId?: string;
  doctorId?: string;
  fromDate: string;
  toDate: string;
  stepFreeOnly?: boolean;
}

/** A booking as the page's form and the assistant send it. */
export interface BookingInput {
  slotId: string;
  fullName: string;
  phone: string;
  accessNeeds: string[];
  note: string;
}

/** The immutable snapshot React renders. */
export interface ClinicSnapshot {
  version: number;
  catalog: ClinicCatalog;
  panel: ResultsPanel;
  lastBooking: BookingReceipt | null;
}

/** The page object's public surface. */
export interface ClinicPage {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ClinicSnapshot;
  findTimes(search: SlotSearchInput): Promise<{ ok: true; slots: PublicSlot[]; truncated: boolean } | Refusal>;
  showTimes(search: SlotSearchInput): Promise<({ ok: true; slots: PublicSlot[]; truncated: boolean } | Refusal) & { version: number }>;
  book(booking: BookingInput): Promise<{ ok: true; receipt: BookingReceipt } | Refusal>;
}

/** The module's exports. */
export interface ClinicPageModule {
  App: {
    ready(catalog?: ClinicCatalog): Promise<ClinicPage>;
  };
}
