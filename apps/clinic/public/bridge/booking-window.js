// The booking the clinic shares with partner sites, such as CareRoute.
//
// A partner's booking opens a window on the clinic's own origin. It shows the clinic's
// real page (the shared PartnerPageWindow) with the doctor, day and time already chosen,
// and the visitor checks it and types the patient's details in the page's own form.
// The calling assistant gets back only the appointment code and what was booked: names
// and phone numbers never pass through any agent or partner.

import { PartnerPageWindow } from "../kit/partner-page-window.js";
import { ClinicApi } from "../js/clinic-api.js";
import { WRITE_CALLERS } from "../js/partners.js";

/**
 * Shares one write: booking an appointment, with the clinic's own rules.
 */
export class BookingWindow {
  /** Access support the clinic arranges (mirrors @careroute/domain/clinic). */
  static ACCESS_NEEDS = [
    { id: "wheelchair", name: "Wheelchair access" },
    { id: "sign-language", name: "Sign language interpreter" },
    { id: "large-print", name: "Large-print documents" },
    { id: "companion", name: "A companion joins the visit" },
  ];

  /**
   * The doctor's face picture in this folder, named after the doctor ("Dr. Hana Sato"
   * becomes faces/dr-hana-sato.webp). A doctor without one gets no picture.
   *
   * @param {string} doctorName
   * @returns {string} The picture's URL.
   */
  static faceOf(doctorName) {
    return new URL(`./faces/${BookingWindow.doctorIdOf(doctorName)}.webp`, import.meta.url).href;
  }

  /**
   * The doctor's id in the clinic's catalog, from their name ("Dr. Hana Sato" is
   * dr-hana-sato), as the page's doctor cards use it.
   *
   * @param {string} doctorName
   * @returns {string}
   */
  static doctorIdOf(doctorName) {
    return String(doctorName).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  }

  /**
   * The clinic's page with this time chosen: see src/lib/partner-booking.ts.
   *
   * @param {string} slotId
   * @param {object} summary - The slot check's summary.
   * @param {string[]} accessNeeds
   * @returns {string}
   */
  static pageUrlOf(slotId, summary, accessNeeds) {
    const params = new URLSearchParams({
      slot: slotId,
      doctor: BookingWindow.doctorIdOf(summary.doctorName),
      specialty: summary.specialtyId,
      // The day in the clinic's time zone (the ISO time is in UTC), as the page's days are.
      day: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(summary.startsAt.iso)),
      needs: accessNeeds.join(","),
    });
    return new URL(`../#partner-booking&${params}`, import.meta.url).href;
  }

  /**
   * The free time a partner described by doctor, day and hour.
   *
   * @param {{slotId?: string, doctorId?: string, date?: string, time?: string}} args
   * @returns {Promise<{ok: true, slotId: string} | {ok: false, reason: string}>}
   */
  static async slotOf({ slotId, doctorId, date, time }) {
    if (slotId) {
      return { ok: true, slotId };
    }
    if (!doctorId || !date || !time) {
      return { ok: false, reason: "Give the slotId, or the doctorId, date and time." };
    }
    const found = await ClinicApi.searchSlots({ doctorId, fromDate: date, toDate: date });
    if (!found.ok) {
      return { ok: false, reason: found.reason };
    }
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" });
    const slot = found.slots.find((item) => hour.format(new Date(item.startsAt.iso)) === time);
    if (slot) {
      return { ok: true, slotId: slot.slotId };
    }
    const free = found.slots.slice(0, 5).map((item) => item.startsAt.label).join("; ");
    return { ok: false, reason: `That time is not free. ${free ? `Free times that day: ${free}.` : "The doctor has no free time that day."}` };
  }

  /**
   * Describe the shared write.
   *
   * @param {string[]} doctorIds - The catalog's doctors, for the schema.
   */
  static definition(doctorIds) {
    return {
      // The page has no action of this name: partners request, the visitor books here.
      name: "request_appointment",
      description:
        "Book one free time at the clinic, by its slotId or by doctorId, date and time (no search is needed first: a time that is not free is refused). A window opens on the clinic's site, where the visitor checks the time and types the patient's name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: with ok true, the appointment is booked and the window has closed. Returns the appointment code, time and doctor, or ok false with the clinic's reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WRITE_CALLERS,
      // The window shows the booking and asks to confirm, so no generic dialog is needed.
      confirmsInWindow: true,
      // Only what the agent knows. Never names, phone numbers or addresses.
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          doctorId: { type: "string", enum: doctorIds, description: "The doctor, with date and time, when you have no slotId." },
          date: { type: "string", format: "date", description: "The day, YYYY-MM-DD." },
          // The runtime's schema subset has no "pattern"; a wrong form finds no time.
          time: { type: "string", minLength: 5, maxLength: 5, description: "The start, 24-hour HH:MM, such as 09:30." },
          slotId: {
            type: "string",
            minLength: 36,
            maxLength: 36,
            description: "The slotId of a free time from find_appointment_times.",
          },
          accessNeeds: {
            type: "array",
            maxItems: 4,
            items: { type: "string", enum: BookingWindow.ACCESS_NEEDS.map((need) => need.id) },
            description: "Access support ids the visitor asked for; the visitor can change them in the window.",
          },
        },
      },
      execute: BookingWindow.start,
    };
  }

  /**
   * Check the slot with the clinic's rules, then ask the visitor in this window.
   *
   * @param {{slotId?: string, doctorId?: string, date?: string, time?: string, accessNeeds?: string[]}} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   */
  static async start(args, context) {
    // Check the slot itself before any form; the booking checks the visitor's details.
    const chosen = await BookingWindow.slotOf(args);
    if (!chosen.ok) {
      return chosen;
    }
    const { slotId } = chosen;
    const probe = await ClinicApi.checkSlot({ slotId, accessNeeds: args.accessNeeds ?? [] });
    if (!probe.ok) {
      return { ok: false, reason: probe.reason };
    }
    const { summary } = probe;
    const window = new PartnerPageWindow({
      siteName: "Riverbend Health Clinic",
      title: "Book your appointment",
      callerOrigin: context?.callerOrigin,
      pageUrl: BookingWindow.pageUrlOf(slotId, summary, args.accessNeeds ?? []),
      task: "The time is already chosen on the page below: check it, type the patient's name and phone, and press Book.",
      summaryLines: [`${summary.startsAt.label} with ${summary.doctorName}, ${summary.durationMinutes} minutes.`, summary.arrival],
      confirmation: (receipt) => ({
        heading: "Your appointment is booked",
        lines: [`Code: ${receipt.code}`, `${receipt.startsAt.label} with ${receipt.doctorName}.`],
      }),
      resultForAgent: (receipt) => ({
        ok: true,
        code: receipt.code,
        when: receipt.startsAt,
        doctor: receipt.doctorName,
        accessSupport: receipt.accessSupport,
        arrival: receipt.arrival,
        address: receipt.address,
        // The zone a ride service needs (clinic.ts in packages/domain).
        zone: "Downtown",
        note: "Booked. The visitor checked it and typed the patient's details on the clinic's page, in the clinic's window.",
      }),
      cancelReason: "The visitor cancelled in the clinic's window. Nothing was booked.",
      stylesheet: new URL("./booking-window.css", import.meta.url).href,
    });
    return window.open();
  }
}
