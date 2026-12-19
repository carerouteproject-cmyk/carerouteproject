"use client";
/**
 * "How it works": four steps beside a sample screen. They advance on their own until the
 * visitor picks one or pauses the page's animations.
 */
import { useEffect, useState, type ReactNode } from "react";
import { usePageSettings } from "@careroute/agent-kit/page-settings";
import { Icon, type IconName } from "./Icon";
import { Wave } from "./Wave";

/** Time each step stays, in milliseconds. Keep in sync with step-fill in globals.css. */
const STEP_MS = 5000;

/** One line of a sample screen. */
function Row({ icon, title, detail, value }: { icon: IconName; title: string; detail: string; value?: string }) {
  return (
    <div className="sample-row">
      <Icon name={icon} boxed />
      <div>
        <b>{title}</b>
        <small>{detail}</small>
      </div>
      {value ? <em>{value}</em> : null}
    </div>
  );
}

/** The steps, each with its sample screen. */
const STEPS: Array<{ title: string; text: string; screen: ReactNode }> = [
  {
    title: "Say what you need",
    text: "Speak or type, in your own words.",
    screen: (
      <>
        <Wave bars={28} />
        <p className="sample-message">A heart doctor on Monday, and a van to get there.</p>
      </>
    ),
  },
  {
    title: "CareRoute asks each site",
    text: "Times, prices and access, checked together.",
    screen: (
      <>
        <Row icon="clinic" title="Riverbend Health Clinic" detail="Step-free room" value="10:00 AM" />
        <Row icon="van" title="Riverbend Rides" detail="Wheelchair van" value="$17.40" />
        <Row icon="pill" title="Riverbend Pharmacy" detail="Delivery" value="3:00 PM" />
      </>
    ),
  },
  {
    title: "You approve",
    text: "Nothing is booked without your yes.",
    screen: (
      <>
        <Row icon="clinic" title="Dr. Hana Sato" detail="Monday, 10:00 AM" />
        <span className="btn btn-dark">Yes, book it</span>
        <span className="btn btn-light">Not now</span>
      </>
    ),
  },
  {
    title: "Everything in one plan",
    text: "Every time, place and code in one list.",
    screen: (
      <>
        <Row icon="van" title="9:16 AM" detail="Van to the clinic" value="Booked" />
        <Row icon="clinic" title="10:00 AM" detail="Dr. Hana Sato" value="Booked" />
        <Row icon="pill" title="3:00 PM" detail="Medicine at home" value="Ordered" />
      </>
    ),
  },
];

export function HowItWorks() {
  const { paused } = usePageSettings();
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState(false);
  const moving = !paused && !chosen;

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => setStep((step + 1) % STEPS.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [moving, step]);

  return (
    <div className={moving ? "steps steps-moving" : "steps"}>
      <ol>
        {STEPS.map((item, index) => (
          <li key={item.title} data-reveal="left">
            <button
              type="button"
              aria-current={index === step ? "step" : undefined}
              onClick={() => {
                setChosen(true);
                setStep(index);
              }}
            >
              <span className="step-title">{item.title}</span>
              <span className="step-text">
                <span>{item.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {/* The sample repeats the step's words as a picture. */}
      <div className="stage" data-reveal="right" aria-hidden="true">
        <div className="sample" key={step}>
          {STEPS[step]?.screen}
        </div>
      </div>
    </div>
  );
}
