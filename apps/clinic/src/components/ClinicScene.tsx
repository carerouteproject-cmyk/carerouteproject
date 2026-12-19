"use client";
/** The hero's picture of the clinic, by day or by night, with everything that moves in it. */
import { LiveScene, loadPicture } from "@careroute/agent-kit/live-scene";
import type { ReactNode } from "react";
import { ClinicStage } from "./scene/clinic-stage";
import dayEmpty from "./scene/clinic-day-empty.webp";
import dayMoving from "./scene/clinic-day-moving.webp";
import day from "./scene/clinic-day.webp";
import glass from "./scene/clinic-glass.webp";
import nightEmpty from "./scene/clinic-night-empty.webp";
import nightMoving from "./scene/clinic-night-moving.webp";
import night from "./scene/clinic-night.webp";

/**
 * @param props.children - What is pinned over the picture.
 */
export function ClinicScene({ children }: { children: ReactNode }) {
  return (
    <LiveScene
      day={{
        still: day,
        empty: dayEmpty,
        moving: dayMoving,
        alt: "The clinic: a white building with a glass elevator, a level path to the door and an accessible van in the drop-off bay.",
      }}
      night={{
        still: night,
        empty: nightEmpty,
        moving: nightMoving,
        alt: "The clinic at night, with its windows lit and an accessible van in the drop-off bay.",
      }}
      open={async (canvas, moving) => new ClinicStage(canvas, moving, await loadPicture(glass.src))}
    >
      {children}
    </LiveScene>
  );
}
