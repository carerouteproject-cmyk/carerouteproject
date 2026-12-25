"use client";
/** Runs the checks of public/js/spec-check.js and shows what each one saw. */
import { useEffect, useState } from "react";
import { importPublicModule } from "@careroute/agent-kit/react";

/** One check of the module. */
interface Check {
  id: string;
  title: string;
  asks?: boolean;
  run(): Promise<string>;
}

/** What a check answered. */
type Outcome = { ok: boolean; text: string };

export function SpecCheck() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [failed, setFailed] = useState(false);

  /** Run one check and keep its answer. */
  async function run(check: Check) {
    const outcome = await check.run().then(
      (text): Outcome => ({ ok: true, text }),
      (error: unknown): Outcome => ({ ok: false, text: error instanceof Error ? error.message : "It did not run." }),
    );
    setOutcomes((known) => ({ ...known, [check.id]: outcome }));
  }

  useEffect(() => {
    importPublicModule<{ CHECKS: Check[] }>("/js/spec-check.js").then(
      ({ CHECKS }) => {
        setChecks(CHECKS);
        CHECKS.filter((check) => !check.asks).forEach(run);
      },
      () => setFailed(true),
    );
  }, []);

  if (failed) {
    return <p role="alert">The checks could not load. Please reload the page.</p>;
  }
  const passed = Object.values(outcomes).filter((outcome) => outcome.ok).length;
  return (
    <>
      <p role="status">
        <strong>
          {passed} of {checks.length || 7} hold.
        </strong>
      </p>
      <ol className="spec-list">
        {checks.map((check) => {
          const outcome = outcomes[check.id];
          return (
            <li key={check.id}>
              <h2>
                <span className={outcome ? (outcome.ok ? "badge" : "badge badge-off") : "badge badge-off"}>
                  {outcome ? (outcome.ok ? "Holds" : "Fails") : check.asks ? "Asks first" : "Running…"}
                </span>{" "}
                {check.title}
              </h2>
              {outcome ? <p>{outcome.text}</p> : null}
              {check.asks && !outcome ? (
                <button type="button" className="btn btn-light btn-small" onClick={() => run(check)}>
                  Contact Riverbend Health Clinic and check
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
    </>
  );
}
