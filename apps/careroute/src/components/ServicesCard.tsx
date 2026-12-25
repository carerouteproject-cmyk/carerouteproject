"use client";
/**
 * "Connected services": which website fills each role. The visitor can connect any Open
 * Agentic Web site to any role, disconnect it, or go back to the demo site.
 */
import { useId, useState, type FormEvent } from "react";
import type { CarePageObject, ServiceRole } from "@/lib/careroute-page-types";
import { Icon, roleIcon } from "./Icon";

/** Props of {@link ServicesCard}. */
export interface ServicesCardProps {
  page: CarePageObject;
  services: ServiceRole[];
}

export function ServicesCard({ page, services }: ServicesCardProps) {
  return (
    <section className="card" aria-labelledby="services-heading">
      <h2 id="services-heading">Connected services</h2>
      <p className="card-sub">
        Use any agentic website. CareRoute asks you before it contacts each one.
      </p>
      <p>
        <a className="link-button" href="#find-sites">
          Find more care sites
        </a>
      </p>
      <ul className="list">
        {services.map((service) => (
          <ServiceItem key={service.slot} page={page} service={service} />
        ))}
      </ul>
    </section>
  );
}

/** One role, its site and its controls. */
function ServiceItem({ page, service }: { page: CarePageObject; service: ServiceRole }) {
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const { connection } = service;

  /** Check the site's agent files and connect it. */
  async function connect(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await page.connections.connect(service.slot, address);
    setBusy(false);
    if (result.ok) {
      setEditing(false);
      setAddress("");
    } else {
      setError(result.reason);
    }
  }

  return (
    <li className="service">
      <div className="service-top">
        <Icon name={roleIcon(service.slot)} boxed />
        <p className="service-role">{service.title}</p>
        <span className={connection ? "badge" : "badge badge-off"}>
          {connection ? (connection.external ? "Connected · another team's site" : connection.demo ? "Connected · demo" : "Connected") : "Not connected"}
        </span>
      </div>
      {connection ? (
        <>
          <p className="service-name">
            <a href={connection.siteUrl} target="_blank" rel="noreferrer">
              {connection.label}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
          {connection.description ? <p className="service-desc">{connection.description}</p> : null}
        </>
      ) : (
        <p className="service-desc">{service.hint}.</p>
      )}

      {editing ? (
        <form className="connect-form" onSubmit={connect} noValidate>
          <label htmlFor={inputId}>Website address</label>
          <div className="row">
            <input
              id={inputId}
              type="url"
              inputMode="url"
              placeholder="https://clinic.example.com"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              required
              autoFocus
            />
            <button className="btn btn-dark btn-small" type="submit" disabled={busy || !address.trim()}>
              {busy ? "Checking…" : "Connect"}
            </button>
          </div>
          {error ? (
            <p id={errorId} className="field-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="button" className="link-button" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="service-actions">
          <button type="button" className="btn btn-light btn-small" onClick={() => setEditing(true)}>
            {connection ? "Change site" : "Connect a site"}
          </button>
          {connection ? (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => page.connections.disconnect(service.slot)}>
              Disconnect
            </button>
          ) : null}
          {service.hasDemo && !connection?.demo ? (
            <button type="button" className="link-button" onClick={() => page.connections.reset(service.slot)}>
              Use the default site
            </button>
          ) : null}
        </div>
      )}
    </li>
  );
}
