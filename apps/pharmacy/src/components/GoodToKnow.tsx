/** How delivery and prescriptions work, and where the pharmacy is: plain questions and answers. */
import { PhoneLink } from "@careroute/agent-kit/partner-page";
import type { PharmacyInfo } from "@/server/pharmacy-types";

export function GoodToKnow({ info }: { info: PharmacyInfo }) {
  const { facts } = info;
  return (
    <section id="good-to-know" className="wrap know" aria-labelledby="know-heading">
      <div className="know-head">
        <h2 id="know-heading">Good to know</h2>
        <p>Not sure about a medicine? Ask the pharmacist.</p>
        <p className="know-phone">
          <PhoneLink phone={facts.phone} />
        </p>
      </div>
      <dl className="answers">
        <div>
          <dt>Do I need a prescription?</dt>
          <dd>Only for products marked “Prescription”. {facts.prescriptionPolicy}</dd>
        </div>
        <div>
          <dt>How does delivery work?</dt>
          <dd>
            We deliver to every zone of Riverbend for {info.deliveryFee.label}, free from {info.freeDeliveryFrom.label}. Choose a time:{" "}
            {info.deliveryWindows.map((window) => window.label).join(", ")}.
          </dd>
        </div>
        <div>
          <dt>Where are you, and when are you open?</dt>
          <dd>
            {facts.address}. {facts.openingHours}
          </dd>
        </div>
        <div>
          <dt>Is the shop accessible?</dt>
          <dd>{facts.accessibility}</dd>
        </div>
      </dl>
    </section>
  );
}
