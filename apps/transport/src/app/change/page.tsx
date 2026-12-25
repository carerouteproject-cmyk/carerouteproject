/** /change — move a booked ride (see @careroute/agent-kit/change-booking). */
import type { Metadata } from "next";
import { ChangeRide } from "@/components/ChangeRide";

export const metadata: Metadata = { title: "Move your ride · Riverbend Rides", robots: { index: false } };

export default function ChangePage() {
  return (
    <main id="main" className="wrap section">
      <ChangeRide />
    </main>
  );
}
