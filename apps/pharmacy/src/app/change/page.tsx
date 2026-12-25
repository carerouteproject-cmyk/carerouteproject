/** /change — move a delivery (see @careroute/agent-kit/change-booking). */
import type { Metadata } from "next";
import { ChangeDelivery } from "@/components/ChangeDelivery";

export const metadata: Metadata = { title: "Move your delivery · Riverbend Pharmacy", robots: { index: false } };

export default function ChangePage() {
  return (
    <main id="main" className="wrap section">
      <ChangeDelivery />
    </main>
  );
}
