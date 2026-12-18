"use client";
/**
 * The page's own search form. It calls the same page operation the assistant's
 * show_appointment_times action calls.
 */
import { useState, type FormEvent } from "react";
import type { ClinicPage } from "@/lib/clinic-page-types";
import type { ClinicCatalog } from "@/server/clinic-types";

/** Today's date in the clinic's time zone, as YYYY-MM-DD. */
function clinicToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

/** Add whole days to a YYYY-MM-DD date. */
function addDays(isoDate: string, days: number): string {
  const moment = new Date(`${isoDate}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
}

export function SearchForm({ page, catalog }: { page: ClinicPage; catalog: ClinicCatalog }) {
  const [busy, setBusy] = useState(false);
  const today = clinicToday();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const doctorId = String(form.get("doctorId") || "");
    setBusy(true);
    try {
      await page.showTimes({
        specialtyId: String(form.get("specialtyId") || "") || undefined,
        doctorId: doctorId || undefined,
        fromDate: String(form.get("fromDate")),
        toDate: String(form.get("toDate")),
        stepFreeOnly: form.get("stepFreeOnly") === "on",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="search-heading" className="card">
      <h2 id="search-heading">Find a free time</h2>
      <form onSubmit={onSubmit} className="form-grid">
        <label>
          Specialty
          <select name="specialtyId" defaultValue={catalog.specialties[0]?.id}>
            {catalog.specialties.map((specialty) => (
              <option key={specialty.id} value={specialty.id}>
                {specialty.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Doctor (optional)
          <select name="doctorId" defaultValue="">
            <option value="">Any doctor</option>
            {catalog.doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.fullName} ({doctor.languages.join(", ")})
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" name="fromDate" defaultValue={today} min={today} required />
        </label>
        <label>
          To
          <input type="date" name="toDate" defaultValue={addDays(today, 6)} min={today} required />
        </label>
        <label className="check">
          <input type="checkbox" name="stepFreeOnly" /> Only step-free rooms
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Searching…" : "Show free times"}
        </button>
      </form>
    </section>
  );
}
