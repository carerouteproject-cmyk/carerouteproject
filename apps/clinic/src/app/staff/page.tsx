/**
 * The clinic staff view (/staff): the other side of a booking. A judge or visitor books
 * through CareRoute, then opens this page and sees the appointment arrive at the clinic,
 * with what the front desk must prepare. Clearly labelled as a demo, and it never shows a
 * patient's name or phone (see GET /api/appointments/recent).
 */
import type { Metadata } from "next";
import { StaffBoard } from "@/components/StaffBoard";

export const metadata: Metadata = {
  title: "Riverbend Health Clinic — staff view (demo)",
  robots: { index: false },
};

export default function StaffPage() {
  return (
    <main id="main" className="wrap section staff-view">
      <header className="staff-head">
        <a className="staff-brand" href="/">
          Riverbend Health Clinic
        </a>
        <p className="staff-badge">Demo persona: clinic front desk</p>
      </header>
      <h1>Today&apos;s new bookings</h1>
      <p>
        What the clinic sees when an assistant books for a patient: the code, the time, the doctor and the access support
        to prepare. Names and phone numbers stay in the clinic&apos;s own records and are not shown on this public demo
        page. Riverbend is a fictional city.
      </p>
      <p>
        <a href="/">Back to the patient&apos;s side: the clinic&apos;s page</a>
      </p>
      <section className="staff-card" aria-labelledby="staff-board-heading">
        <h2 id="staff-board-heading">Front desk board</h2>
        <StaffBoard />
      </section>
    </main>
  );
}
