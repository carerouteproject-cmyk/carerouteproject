/**
 * Data shapes the clinic's server returns. Kept in a module with no server-only code, so
 * client components can import the types.
 */
import type { MomentInfo } from "@careroute/domain";
import type { CLINIC_FACTS } from "@careroute/domain/clinic";

/** A doctor as the public catalog shows them. */
export interface PublicDoctor {
  id: string;
  fullName: string;
  specialtyId: string;
  languages: string[];
  stepFreeRoom: boolean;
  floor: number;
}

/** The clinic's public catalog. */
export interface ClinicCatalog {
  facts: typeof CLINIC_FACTS;
  specialties: Array<{ id: string; name: string; description: string }>;
  doctors: PublicDoctor[];
}

/** A free slot as a search returns it. */
export interface PublicSlot {
  slotId: string;
  doctorId: string;
  doctorName: string;
  specialtyId: string;
  startsAt: MomentInfo;
  durationMinutes: number;
  floor: number;
  stepFreeRoom: boolean;
}

/** What a successful booking returns. It holds no personal data. */
export interface BookingReceipt {
  code: string;
  doctorName: string;
  specialtyId: string;
  startsAt: MomentInfo;
  durationMinutes: number;
  accessSupport: string[];
  arrival: string;
  address: string;
}

/** One booking as the clinic staff view shows it: no patient name or phone. */
export interface StaffAppointment {
  /** Part of the code: whoever has all of it can move the appointment. */
  codeHint: string;
  doctorName: string;
  specialtyId: string;
  startsAt: MomentInfo;
  accessSupport: string[];
  /** When it was booked, ISO 8601. */
  bookedAt: string;
}
