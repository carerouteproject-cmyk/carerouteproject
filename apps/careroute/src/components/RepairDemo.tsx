"use client";
/**
 * "See an example", under How it works: opens a sample errand whose visit the clinic moved
 * and shows how CareRoute repairs it, in a few seconds, with no AI, no key and no booking.
 *
 * The errand is made up and says so. What clashes and which times fit is worked out by the
 * same rules a real errand uses (public/js/errand-rules.js), and the visitor's own plan is
 * never read or changed.
 */
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import type { Repair } from "@/lib/careroute-page-types";
import { sampleRepairs } from "@/lib/sample-errand";

/** How long the page takes to show each move, in milliseconds. */
const MOVE_MS = 700;

/** Read a text aloud, when the visitor has reading aloud on (kit a11y). */
const say = (text: string) => window.dispatchEvent(new CustomEvent("careroute:say", { detail: { text } }));

export function RepairDemo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const [repairs, setRepairs] = useState<Repair[]>([]);
  /** How many repairs are done, and whether the visitor asked for them. */
  const [done, setDone] = useState(0);
  const [moving, setMoving] = useState(false);
  const finished = repairs.length > 0 && done === repairs.length;

  /** Open the sample with the visit already moved to 2:30 PM. */
  async function start() {
    const sample = await sampleRepairs();
    setRepairs(sample.repairs);
    setDay(sample.day);
    setDone(0);
    setMoving(false);
    setOpen(true);
    if (!dialog.current?.open) dialog.current?.showModal();
    say("A sample errand. The clinic moved your visit from 9:00 AM to 2:30 PM. The van would come much too early, and the delivery would come while you are out. Press Enter to move both, or Escape to close.");
  }

  function close() {
    dialog.current?.close();
    setOpen(false);
  }

  // Show the moves one after another.
  useEffect(() => {
    if (!open || !moving || finished) return;
    const timer = setTimeout(() => setDone((count) => count + 1), MOVE_MS);
    return () => clearTimeout(timer);
  }, [open, moving, finished, done]);

  useEffect(() => {
    if (open && finished) say(`${repairs.map(({ name, after }) => `${name}: ${after}`).join(". ")}. Everything fits again.`);
  }, [open, finished, repairs]);

  return (
    <>
      <button type="button" className="btn btn-dark" aria-haspopup="dialog" onClick={() => void start()}>
        See an example
      </button>
      <dialog ref={dialog} className="repair-demo" aria-labelledby="repair-demo-title" onClose={() => setOpen(false)}>
        <p className="label">Sample errand · {day}</p>
        <h2 id="repair-demo-title">{finished ? "Everything fits again" : "The clinic moved your visit"}</h2>
        <ul className="repair-demo-list">
          <Line icon="clinic" name="Visit" before="9:00 AM" after="2:30 PM" note="Moved by the clinic" moved />
          {repairs.map((repair, index) => (
            <Line
              key={repair.stepId}
              icon={repair.name === "Delivery" ? "pill" : "van"}
              name={repair.name === "Ride" ? "Van" : repair.name}
              before={repair.before}
              after={repair.after}
              note={index < done ? "Moved" : repair.why}
              moved={index < done}
            />
          ))}
        </ul>
        <p className="visually-hidden" role="status">
          {finished ? "Everything fits again." : ""}
        </p>
        <div className="repair-demo-actions">
          {finished ? (
            <a className="btn btn-dark" href="#assistant" onClick={close}>
              Try your own errand
            </a>
          ) : (
            // Not disabled while it works, so the keyboard stays in place.
            <button type="button" className="btn btn-dark" autoFocus aria-disabled={moving} onClick={() => setMoving(true)}>
              {moving ? "Moving…" : "Move the van and the delivery"}
            </button>
          )}
          <button type="button" className="btn btn-light" onClick={close}>
            Close
          </button>
        </div>
        <p className="card-sub">A made-up errand: nothing is booked. In a real one, CareRoute finds the new times the same way, and you confirm each move on that service&apos;s own page.</p>
      </dialog>
    </>
  );
}

/** One booking: its old time crossed out once it moved, or why it no longer fits. */
function Line({ icon, name, before, after, note, moved }: { icon: IconName; name: string; before: string; after: string; note: string; moved: boolean }) {
  return (
    <li data-moved={moved}>
      <Icon name={icon} boxed />
      <div>
        <b>{name}</b>
        <small>{note}</small>
      </div>
      <p>
        {moved ? (
          <>
            <s>{before}</s>
            <span className="visually-hidden"> changed to </span> <strong>{after}</strong>
          </>
        ) : (
          <strong>{before}</strong>
        )}
      </p>
    </li>
  );
}
