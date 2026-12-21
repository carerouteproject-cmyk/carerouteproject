"use client";
/**
 * "Agents working for you": CareRoute and the connected services as stops on one route.
 * A stop lights up while CareRoute talks to that service and stays colored once it has
 * answered in this chat. It gets a check only when the errand plan holds a booking or an
 * order from it, so the checks show how far the errand is, message after message.
 *
 * It replaces the runtime's own list (hidden in globals.css) and reads the same source:
 * the engine's trace events. It shows only; it never contacts a service.
 */
import { useEffect, useState } from "react";
import type { Connection, PlanStep, ServiceRole } from "@/lib/careroute-page-types";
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
  other_service: "Other",
};

/** The parts of a runtime trace event used here (see public/runtime/trace.js). */
interface TraceDetail {
  phase: "start" | "update" | "end" | "note";
  kind: string;
  /** "error" on the end of a call that failed. */
  status?: string;
  origin?: string;
  peerOrigin?: string;
  network?: string;
}

type StopState = "active" | "answered" | "done";

/** What the agents are doing now. Services are named by their network address. */
interface Activity {
  phase: "ready" | "working" | "asking" | "done";
  /** The services CareRoute is talking to. */
  active: string[];
  /** The services that answered in this chat. */
  answered: string[];
}

/** Nothing has happened in this chat yet. */
const IDLE: Activity = { phase: "ready", active: [], answered: [] };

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
  if (event.kind === "run" && event.origin === location.host) {
    if (event.phase === "start") return { ...activity, phase: "working", active: [] };
    if (event.phase === "end") return { ...activity, phase: "done", active: [] };
  }
  if (event.kind === "remote_fetch" || event.kind === "remote_call") {
    const url = connections.find((connection) => isAbout(event, connection))?.networkUrl;
    if (!url) return activity;
    const others = activity.active.filter((other) => other !== url);
    if (event.phase === "start") return { ...activity, phase: "working", active: [...others, url] };
    if (event.phase === "end" && event.status === "error") return { ...activity, active: others };
    // Reading a site's files is only the start of the call: the stop stays lit until it answers.
    if (event.phase === "end" && event.kind === "remote_call") {
      return { ...activity, active: others, answered: [...new Set([...activity.answered, url])] };
    }
  }
  return activity;
}

/** The steps of the plan that a service confirmed and are not over yet. */
function bookedSteps(plan: PlanStep[], todayIso: string): PlanStep[] {
  return plan.filter(({ status, startsAt }) => (status === "booked" || status === "ordered") && (!startsAt || startsAt.slice(0, 10) >= todayIso));
}

/** What a stop's look means, for screen readers. */
const STATE_WORDS: Record<StopState, string> = { active: "working", answered: "answered", done: "booked" };

/**
 * @param props.services - Every role and the site that fills it.
 * @param props.plan - The errand plan, which says what is booked.
 * @param props.todayIso - Today, "YYYY-MM-DD".
 */
export function AgentRoute({ services, plan, todayIso }: { services: ServiceRole[]; plan: PlanStep[]; todayIso: string }) {
  const [activity, setActivity] = useState<Activity>(IDLE);
  const [inWindow, setInWindow] = useState(false);
  const connected = services.flatMap(({ slot, connection }) => (connection ? [{ slot, connection }] : []));
  const key = connected.map(({ connection }) => connection.networkUrl).join(" ");
  const [trace, setTrace] = useState<EventTarget | null>(null);

  useEffect(() => {
    const onReady = (event: Event) => setTrace((event as CustomEvent<{ engine: { trace: EventTarget } }>).detail.engine.trace);
    const onAsking = () => setActivity((now) => ({ ...now, phase: "asking" }));
    const onAnswered = () => setActivity((now) => ({ ...now, phase: "working" }));
    window.addEventListener("careroute:assistant-ready", onReady);
    window.addEventListener("careroute:consent-shown", onAsking);
    // The visitor is finishing a booking in a service's own window (kit/visitor-time.js).
    const onWindow = (event: Event) => setInWindow((event as CustomEvent<{ busy: boolean }>).detail.busy);
    // Another chat starts with no answers; what is booked stays, as the plan does.
    const onOtherChat = () => setActivity(IDLE);
    window.addEventListener("careroute:consent-answered", onAnswered);
    window.addEventListener("careroute:visitor-window", onWindow);
    window.addEventListener("careroute:chat-changed", onOtherChat);
    return () => {
      window.removeEventListener("careroute:assistant-ready", onReady);
      window.removeEventListener("careroute:consent-shown", onAsking);
      window.removeEventListener("careroute:consent-answered", onAnswered);
      window.removeEventListener("careroute:visitor-window", onWindow);
      window.removeEventListener("careroute:chat-changed", onOtherChat);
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

  const steps = bookedSteps(plan, todayIso);
  const booked = new Set(steps.map(({ role }) => role));
  const active = connected.find(({ connection }) => activity.active.includes(connection.networkUrl));
  const progress = steps.length ? `${steps.length} ${steps.length === 1 ? "step" : "steps"} booked` : "";
  const status = {
    ready: progress || `${connected.length} ${connected.length === 1 ? "service" : "services"} connected`,
    working: active ? `${inWindow ? "Waiting for you at" : "Talking to"} ${active.connection.label}` : "Planning",
    asking: "Waiting for your answer",
    done: progress || "Your turn",
  }[activity.phase];

  /** How one stop looks: what happens now first, then what is booked, then who answered. */
  const stateOf = (slot: string, { networkUrl }: Connection): StopState | undefined => {
    if (activity.active.includes(networkUrl)) return "active";
    if (booked.has(slot)) return "done";
    return activity.answered.includes(networkUrl) ? "answered" : undefined;
  };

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
          const state = stateOf(slot, connection);
          return (
            <li key={slot} className="agent" data-state={state} title={connection.label}>
              <span className="agent-dot">
                <Icon name={roleIcon(slot)} />
              </span>
              {SHORT_NAMES[slot] ?? connection.label}
              {state ? <span className="visually-hidden">, {STATE_WORDS[state]}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
