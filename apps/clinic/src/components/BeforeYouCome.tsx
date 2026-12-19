/** Where the clinic is, when it opens, how it helps and what to bring. */
import { Facts, PhoneLink } from "@careroute/agent-kit/partner-page";
import type { ClinicCatalog } from "@/server/clinic-types";

export function BeforeYouCome({ facts }: { facts: ClinicCatalog["facts"] }) {
  return (
    <Facts
      label="Before you come"
      heading="Everything you need for the day."
      facts={[
        { icon: "pin", title: "Address", text: facts.address },
        { icon: "clock", title: "Opening hours", text: facts.openingHours },
        { icon: "phone", title: "Phone", text: <PhoneLink phone={facts.phone} /> },
        { icon: "elevator", title: "Accessibility", text: facts.accessibility, wide: true },
        { icon: "bag", title: "On the day", text: facts.arrival },
      ]}
    />
  );
}
