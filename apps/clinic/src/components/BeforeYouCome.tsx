/** Where the clinic is, when it opens, how it helps and what to bring. */
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";
import type { ClinicCatalog } from "@/server/clinic-types";
import { Icon } from "./Icon";

export function BeforeYouCome({ facts }: { facts: ClinicCatalog["facts"] }) {
  return (
    <section id="visit" className="section wrap" aria-labelledby="visit-heading">
      <p className="label" data-reveal="left">Before you come</p>
      <h2 id="visit-heading">
        <RevealWords>Everything you need for the day.</RevealWords>
      </h2>
      <dl className="visit">
        <div data-reveal="grow">
          <dt>
            <Icon name="pin" boxed /> Address
          </dt>
          <dd>{facts.address}</dd>
        </div>
        <div data-reveal="grow">
          <dt>
            <Icon name="clock" boxed /> Opening hours
          </dt>
          <dd>{facts.openingHours}</dd>
        </div>
        <div data-reveal="grow">
          <dt>
            <Icon name="phone" boxed /> Phone
          </dt>
          <dd>
            <a href={`tel:${facts.phone.replace(/\s/g, "")}`}>{facts.phone}</a>
          </dd>
        </div>
        <div className="visit-wide" data-reveal="grow">
          <dt>
            <Icon name="elevator" boxed /> Accessibility
          </dt>
          <dd>{facts.accessibility}</dd>
        </div>
        <div data-reveal="grow">
          <dt>
            <Icon name="bag" boxed /> On the day
          </dt>
          <dd>{facts.arrival}</dd>
        </div>
      </dl>
    </section>
  );
}
