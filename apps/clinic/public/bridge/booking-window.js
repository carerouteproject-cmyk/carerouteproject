// The booking the clinic shares with partner sites, such as CareRoute.
//
// A partner's booking opens a window on the clinic's own origin (the shared
// PartnerWindow), where the visitor checks the time and types the patient's details.
// The calling assistant gets back only the appointment code and what was booked: names
// and phone numbers never pass through any agent or partner.

import { PartnerWindow } from "../kit/partner-window.js";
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
    const slug = String(doctorName).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
    return new URL(`./faces/${slug}.webp`, import.meta.url).href;
  }

  /** Describe the shared write. */
  static definition() {
    return {
      // The page has no action of this name: partners request, the visitor books here.
      name: "request_appointment",
      description:
        "Book one free time at the clinic. Call find_appointment_times first and use its slotId. A window opens on the clinic's site, where the visitor checks the time and types the patient's name and phone, so never ask for them. It returns once the visitor has confirmed or cancelled there: with ok true, the appointment is booked and the window has closed. Returns the appointment code, time and doctor, or ok false with the clinic's reason, such as the visitor cancelling.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WRITE_CALLERS,
      // The window shows the booking and asks to confirm, so no generic dialog is needed.
      confirmsInWindow: true,
      // Only what the agent knows. Never names, phone numbers or addresses.
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["slotId"],
        properties: {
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
   * @param {{slotId: string, accessNeeds?: string[]}} args - The validated request.
   * @param {{callerOrigin?: string}} context - The bridge's call details.
   */
  static async start(args, context) {
    // Check the slot itself before any form; the booking checks the visitor's details.
    const probe = await ClinicApi.checkSlot({ slotId: args.slotId, accessNeeds: args.accessNeeds ?? [] });
    if (!probe.ok) {
      return { ok: false, reason: probe.reason };
    }
    const { summary } = probe;
    const window = new PartnerWindow({
      siteName: "Riverbend Health Clinic",
      title: "Confirm your appointment",
      callerOrigin: context?.callerOrigin,
      detailsNote: "the patient's details",
      summaryLines: [
        `When: ${summary.startsAt.label}`,
        `Doctor: ${summary.doctorName}`,
        `Length: ${summary.durationMinutes} minutes`,
        `Where: ${summary.address}`,
        summary.arrival,
      ],
      fields: [
        { name: "fullName", label: "Patient's full name", autocomplete: "name", maxLength: 80 },
        { name: "phone", label: "Phone number", type: "tel", autocomplete: "tel", maxLength: 24 },
      ],
      choices: { legend: "Access support (optional)", name: "accessNeeds", items: BookingWindow.ACCESS_NEEDS, checked: args.accessNeeds ?? [] },
      confirmLabel: "Book the appointment",
      submit: (values) => ClinicApi.book({ slotId: args.slotId, ...values, note: "" }),
      confirmation: ({ receipt }) => ({
        heading: "Your appointment is booked",
        lines: [`Code: ${receipt.code}`, `${receipt.startsAt.label} with ${receipt.doctorName}.`],
      }),
      resultForAgent: ({ receipt }) => ({
        ok: true,
        code: receipt.code,
        when: receipt.startsAt,
        doctor: receipt.doctorName,
        accessSupport: receipt.accessSupport,
        arrival: receipt.arrival,
        address: receipt.address,
        note: "Booked. The visitor checked it and typed the patient's details in the clinic's window, which has now closed.",
      }),
      cancelReason: "The visitor cancelled in the clinic's window. Nothing was booked.",
      stylesheet: new URL("./booking-window.css", import.meta.url).href,
      logo: new URL("./logo.svg", import.meta.url).href,
      // The doctor's face, as on the clinic's doctor cards (AI-made, fictional doctors).
      picture: { src: BookingWindow.faceOf(summary.doctorName) },
    });
    return window.open();
  }
}
