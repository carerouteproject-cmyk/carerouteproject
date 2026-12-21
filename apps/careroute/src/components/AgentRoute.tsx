"use client";
/**
 * "Agents working for you": CareRoute and the connected services as stops on one route.
 * A stop lights up while CareRoute talks to that service, and keeps a check afterwards.
 *
 * It replaces the runtime's own list (hidden in globals.css) and reads the same source:
 * the engine's trace events. It shows only; it never contacts a service.
 */
import { useEffect, useState } from "react";
import type { Connection, ServiceRole } from "@/lib/careroute-page-types";
import { Icon, roleIcon } from "./Icon";

/** The short name under each stop. */
const SHORT_NAMES: Record<string, string> = {
  health_care: "Doctor",
  transport: "Ride",
  pharmacy: "Pharmacy",
  medication_safety: "Safety",
  care_support: "Support",
  benefits: "Benefits",
  documents: "Documents",
  outings: "Outings",
  other_service: "Other",
};

/** The parts of a runtime trace event used here (see public/runtime/trace.js). */
interface TraceDetail {
  phase: "start" | "update" | "end" | "note";
  kind: string;
  origin?: string;
  peerOrigin?: string;
  network?: string;
}

type StopState = "active" | "done";

/** What the agents are doing now. */
interface Activity {
  phase: "ready" | "working" | "asking" | "done";
  /** Per service, by its network address. */
  stops: Record<string, StopState>;
}

/** Tell whether a trace event is about a connection: same host, and same network if named. */
function isAbout(event: TraceDetail, { networkUrl }: Connection): boolean {
  try {
    const url = new URL(networkUrl);
    return url.host === event.peerOrigin && (!event.network || url.pathname.split("/").filter(Boolean).pop() === event.network);
  } catch {
    return false;
  }
}

/** The activity after one trace event. */
function advance(activity: Activity, event: TraceDetail, connections: Connection[]): Activity {
  const finished = Object.fromEntries(Object.keys(activity.stops).map((url) => [url, "done" as const]));
  if (event.kind === "run" && event.origin === location.host) {
    if (event.phase === "start") return { phase: "working", stops: {} };
    if (event.phase === "end") return { phase: "done", stops: finished };
  }
  if (event.kind === "remote_fetch" || event.kind === "remote_call") {
    const service = connections.find((connection) => isAbout(event, connection));
    if (!service) return activity;
    if (event.phase === "start") return { phase: "working", stops: { ...finished, [service.networkUrl]: "active" } };
    if (event.phase === "end") return { ...activity, stops: { ...activity.stops, [service.networkUrl]: "done" } };
  }
  return activity;
}

/**
 * @param props.services - Every role and the site that fills it.
 */
export function AgentRoute({ services }: { services: ServiceRole[] }) {
  const [activity, setActivity] = useState<Activity>({ phase: "ready", stops: {} });
  const connected = services.flatMap(({ slot, connection }) => (connection ? [{ slot, connection }] : []));
  const key = connected.map(({ connection }) => connection.networkUrl).join(" ");
  const [trace, setTrace] = useState<EventTarget | null>(null);

  useEffect(() => {
    const onReady = (event: Event) => setTrace((event as CustomEvent<{ engine: { trace: EventTarget } }>).detail.engine.trace);
    const onAsking = () => setActivity((now) => ({ ...now, phase: "asking" }));
    const onAnswered = () => setActivity((now) => ({ ...now, phase: "working" }));
    window.addEventListener("careroute:assistant-ready", onReady);
    window.addEventListener("careroute:consent-shown", onAsking);
    window.addEventListener("careroute:consent-answered", onAnswered);
    return () => {
      window.removeEventListener("careroute:assistant-ready", onReady);
      window.removeEventListener("careroute:consent-shown", onAsking);
      window.removeEventListener("careroute:consent-answered", onAnswered);
    };
  }, []);

  useEffect(() => {
    if (!trace) return;
    const connections = connected.map(({ connection }) => connection);
    const onEvent = (event: Event) => setActivity((now) => advance(now, (event as CustomEvent<TraceDetail>).detail, connections));
    trace.addEventListener("event", onEvent);
    return () => trace.removeEventListener("event", onEvent);
    // `key` stands for the connections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace, key]);

  const active = connected.find(({ connection }) => activity.stops[connection.networkUrl] === "active");
  const status = {
    ready: `${connected.length} ${connected.length === 1 ? "service" : "services"} connected`,
    working: active ? `Talking to ${active.connection.label}` : "Planning",
    asking: "Waiting for your answer",
    done: "Done",
  }[activity.phase];

  return (
    <section className="agents" aria-labelledby="agents-heading" data-phase={activity.phase}>
      <div className="agents-head">
        <h3 id="agents-heading">Agents working for you</h3>
        <p key={status}>{status}</p>
      </div>
      <ol className="agents-route">
        <li className="agent agent-lead">
          <span className="agent-dot">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path d="M9 22h4c6 0 0-12 6-12h4" />
              <circle cx="9" cy="22" r="3" />
              <circle cx="23" cy="10" r="3" />
            </svg>
          </span>
          CareRoute
        </li>
        {connected.map(({ slot, connection }) => {
          const state = activity.stops[connection.networkUrl];
          return (
            <li key={slot} className="agent" data-state={state} title={connection.label}>
              <span className="agent-dot">
                <Icon name={roleIcon(slot)} />
              </span>
              {SHORT_NAMES[slot] ?? connection.label}
              {state ? <span className="visually-hidden">, {state === "active" ? "working" : "done"}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
