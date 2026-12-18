/**
 * The floating black pill navigation: links to the sections of CareRoute's single page.
 */
import Link from "next/link";

/** The page's sections, in order. */
const SECTIONS = [
  { href: "#how", label: "How it works" },
  { href: "#any-site", label: "Any website" },
  { href: "#access", label: "Accessibility" },
  { href: "#privacy", label: "Privacy" },
];

export function SiteNav() {
  return (
    <div className="nav-wrap">
      <nav className="nav" aria-label="Main">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            CR
          </span>
          CareRoute
        </Link>
        <ul className="nav-links">
          {SECTIONS.map((section) => (
            <li key={section.href}>
              <a href={section.href}>{section.label}</a>
            </li>
          ))}
        </ul>
        <div className="nav-actions">
          <a className="btn btn-accent btn-small" href="#assistant">
            Ask CareRoute <span aria-hidden="true">↑</span>
          </a>
        </div>
      </nav>
    </div>
  );
}
