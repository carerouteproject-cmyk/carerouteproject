/**
 * The navigation: CareRoute's logo, the page's sections, the display switches and a link
 * to the assistant. It stays at the top while the page scrolls.
 */
import Link from "next/link";
import { DisplaySettings } from "./DisplaySettings";

/** The page's sections, in order. */
const SECTIONS = [
  { href: "#how", label: "How it works" },
  { href: "#access", label: "Accessibility" },
  { href: "#privacy", label: "Privacy" },
  { href: "#businesses", label: "For businesses" },
];

/** CareRoute's mark, a route between two stops, and its name. */
export function Logo() {
  return (
    <Link className="brand" href="/">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#0f4c3f" />
        <path d="M9 22h4c6 0 0-12 6-12h4" fill="none" stroke="#bfe8d4" strokeWidth="3" strokeLinecap="round" />
        <circle cx="9" cy="22" r="3" fill="#ffffff" />
        <circle cx="23" cy="10" r="3" fill="#ffffff" />
      </svg>
      CareRoute
    </Link>
  );
}

export function SiteNav() {
  return (
    <nav className="nav" aria-label="Main">
      <div className="wrap">
        <Logo />
        <ul className="nav-links">
          {SECTIONS.map((section) => (
            <li key={section.href}>
              <a href={section.href}>{section.label}</a>
            </li>
          ))}
        </ul>
        <div className="nav-actions">
          <DisplaySettings />
          <a className="btn btn-dark btn-small nav-ask" href="#assistant">
            Ask CareRoute
          </a>
        </div>
      </div>
    </nav>
  );
}
