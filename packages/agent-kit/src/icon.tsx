/**
 * The partner sites' line icons. Always decorative: the text beside an icon says what it means.
 */
import type { ReactNode } from "react";

const SHAPES = {
  stethoscope: (
    <>
      <path d="M5 3v6a5 5 0 0 0 10 0V3M3.500 3H6M14 3h2.500M10 14v2a5 5 0 0 0 10 0v-2" />
      <circle cx="20" cy="12" r="2" />
    </>
  ),
  heart: <path d="M12 20S3.500 15 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11z" />,
  eye: (
    <>
      <path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  walk: (
    <>
      <circle cx="12.500" cy="4" r="1.800" />
      <path d="m8 21 2.500-6.500L9 11l1-3.500 3-.5 2.500 3.500L18 12M10.500 14.500 14 17l1 4M9.800 8 7 10v3" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6-7-11.500a7 7 0 0 1 14 0C19 15 12 21 12 21z" />
      <circle cx="12" cy="9.500" r="2.500" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.500 2" />
    </>
  ),
  phone: <path d="M6 3h3l2 5-2.500 1.500a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />,
  elevator: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M12 3v18M6.700 10.500 8 9l1.300 1.500M14.700 13.500 16 15l1.300-1.500" />
    </>
  ),
  door: <path d="M3 21h18M6 21V4h12v17M12 4v17M9.500 12v1.500M14.500 12v1.500" />,
  car: (
    <>
      <path d="M3 16v-4l2-5.500h11L20 12l1 1v3h-2M9 16h6M3 16h2M4 12h16" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  wheelchair: (
    <>
      <circle cx="10" cy="4" r="1.800" />
      <path d="M10 8v6h5.500l2.500 5 2-1M10 10.500h5M7.500 11.800a5.200 5.200 0 1 0 7.300 6.200" />
    </>
  ),
  swap: <path d="M7 20V5M3.500 8.500 7 5l3.500 3.500M17 4v15M13.500 15.500 17 19l3.500-3.500" />,
  price: (
    <>
      <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" />
      <circle cx="8" cy="8" r="1.500" />
    </>
  ),
  map: <path d="m3 6 6-2.500L15 6l6-2.500V18l-6 2.500L9 18l-6 2.500zM9 3.500V18M15 6v14.500" />,
  bag: <path d="M5 8h14l1 13H4zM8.500 8V6.500a3.500 3.500 0 0 1 7 0V8M12 12v5M9.500 14.500h5" />,
  people: (
    <>
      <circle cx="9" cy="8" r="3.500" />
      <path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.700 3.500 5.500" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16.500 16.500 4.500 4.500" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  basket: <path d="M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6M9.500 13.500v3M14.500 13.500v3" />,
  truck: (
    <>
      <path d="M2 6h12v11H9M5 17H2M14 10h4l4 4v3h-2M14 17h2" />
      <circle cx="7" cy="17.500" r="2" />
      <circle cx="18" cy="17.500" r="2" />
    </>
  ),
  pill: <path d="M10 20.500a4.950 4.950 0 0 1-7-7L13.500 3a4.950 4.950 0 0 1 7 7zM8.200 8.300l7 7" />,
  flower: (
    <>
      <circle cx="12" cy="9" r="2" />
      <path d="M12 7a2.800 2.800 0 1 0-3.500 3.500A2.800 2.800 0 1 0 12 13a2.800 2.800 0 1 0 3.500-2.500A2.800 2.800 0 1 0 12 7zM12 14v7M12 19c2.500 0 4-1.200 4.500-3" />
    </>
  ),
  glass: <path d="M6 3h12l-1.500 18h-9zM6.700 11h10.600M14 3l1.500-2" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 18a9 9 0 1 1 16 0zM12 14l3.500-4" />
      <circle cx="12" cy="14.500" r="1" />
    </>
  ),
  note: <path d="M6 3h9l4 4v14H6zM14.500 3v4.500H19M9.500 12h6M9.500 16h6" />,
  check: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  back: <path d="m15 5-7 7 7 7" />,
  next: <path d="m9 5 7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
} satisfies Record<string, ReactNode>;

/** The available icons. */
export type IconName = keyof typeof SHAPES;

/**
 * Draw an icon.
 *
 * @param props.name - The icon.
 * @param props.boxed - Put it on a soft square in the brand color.
 */
export function Icon({ name, boxed = false }: { name: IconName; boxed?: boolean }) {
  const drawing = (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
  return boxed ? <span className="icon-box">{drawing}</span> : drawing;
}
