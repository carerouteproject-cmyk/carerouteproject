/**
 * CareRoute's line icons. Always decorative: the text beside an icon says what it means.
 */
import type { ReactNode } from "react";

const SHAPES = {
  van: (
    <>
      <path d="M3 16V7h11v9M14 10h4l3 3v3h-2M9 16h6M3 16h2" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  clinic: (
    <>
      <path d="M12 7v10M7 12h10" />
      <rect x="3" y="3" width="18" height="18" rx="5" />
    </>
  ),
  pill: (
    <>
      <rect x="2" y="8" width="20" height="8" rx="4" transform="rotate(-45 12 12)" />
      <path d="m9 9 6 6" />
    </>
  ),
  home: <path d="m3 11 9-8 9 8M6 9v11h12V9" />,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4" />,
  link: <path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />,
  pin: <path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  heart: <path d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11z" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9c-.6-1-1.700-1.500-3-1.500-1.700 0-3 .8-3 2.200 0 3 6 1.500 6 4.500 0 1.400-1.300 2.300-3 2.300-1.400 0-2.500-.5-3-1.500M12 5.800v1.700M12 16.500v1.700" />
    </>
  ),
  document: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  moon: <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
} satisfies Record<string, ReactNode>;

/** The available icons. */
export type IconName = keyof typeof SHAPES;

/** The icon of each service role (see public/js/directory.js). */
const ROLE_ICONS: Record<string, IconName> = {
  health_care: "clinic",
  transport: "van",
  pharmacy: "pill",
  medication_safety: "shield",
  care_support: "heart",
  benefits: "coin",
  documents: "document",
  outings: "pin",
};

/**
 * The icon for a service role.
 *
 * @param role - The role's slot name.
 */
export function roleIcon(role: string): IconName {
  return ROLE_ICONS[role] ?? "link";
}

/**
 * Draw an icon.
 *
 * @param props.name - The icon.
 * @param props.boxed - Put it on a soft mint square.
 */
export function Icon({ name, boxed = false }: { name: IconName; boxed?: boolean }) {
  const drawing = (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
  return boxed ? <span className="icon-box">{drawing}</span> : drawing;
}
