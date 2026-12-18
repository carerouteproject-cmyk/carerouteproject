/**
 * The floating black pill navigation shared by the landing page and the panel.
 */
import Link from "next/link";

/** Props of {@link SiteNav}. */
export interface SiteNavProps {
  /** "landing" shows section links; "panel" shows a way back to the landing page. */
  variant: "landing" | "panel";
}

export function SiteNav({ variant }: SiteNavProps) {
  return (
    <div className="nav-wrap">
      <nav className="nav" aria-label="Main">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            CR
          </span>
          CareRoute
        </Link>
        {variant === "landing" ? (
          <>
            <ul className="nav-links">
              <li>
                <a href="#how">How it works</a>
              </li>
              <li>
                <a href="#any-site">Any website</a>
              </li>
              <li>
                <a href="#access">Accessibility</a>
              </li>
              <li>
                <a href="#privacy">Privacy</a>
              </li>
            </ul>
            <div className="nav-actions">
              <Link className="btn btn-accent btn-small" href="/app">
                Open CareRoute <span aria-hidden="true">→</span>
              </Link>
            </div>
          </>
        ) : (
          <div className="nav-actions">
            <Link className="btn btn-ghost btn-small" href="/">
              About CareRoute
            </Link>
          </div>
        )}
      </nav>
    </div>
  );
}
