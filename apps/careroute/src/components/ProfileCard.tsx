"use client";
/**
 * "About me": the coarse facts CareRoute uses to plan (zone, needs, language). The
 * assistant reads and updates the same profile. Names, addresses and phone numbers are
 * never kept here: each service asks for them on its own window.
 */
import { useEffect, useState, type FormEvent } from "react";
import type { CarePageObject, CareSnapshot } from "@/lib/careroute-page-types";

/** Props of {@link ProfileCard}. */
export interface ProfileCardProps {
  page: CarePageObject;
  profile: CareSnapshot["profile"];
  needs: Array<{ id: string; label: string }>;
}

export function ProfileCard({ page, profile, needs }: ProfileCardProps) {
  const [zone, setZone] = useState(profile.zone);
  const [language, setLanguage] = useState(profile.language);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // The assistant may change the profile: show its values.
  useEffect(() => {
    setZone(profile.zone);
    setLanguage(profile.language);
  }, [profile.zone, profile.language]);

  /** Save the text fields. */
  function save(event: FormEvent) {
    event.preventDefault();
    const result = page.updateProfile({ zone, language });
    setError(result.ok ? "" : result.reason);
    setSaved(result.ok);
    // The chat may be waiting for this answer (public/js/about-you.js).
    if (result.ok) window.dispatchEvent(new Event("careroute:profile-saved"));
  }

  /** Add or remove one need right away. */
  function toggleNeed(id: string, checked: boolean) {
    const next = checked ? [...profile.needs, id] : profile.needs.filter((need) => need !== id);
    page.updateProfile({ needs: next });
  }

  return (
    <section className="card" aria-labelledby="profile-heading">
      <h2 id="profile-heading">About me</h2>
      <p className="card-sub">Kept only in this browser. No names or addresses: each service asks for those itself.</p>
      <form className="stack" onSubmit={save}>
        <div>
          <label htmlFor="profile-zone">Neighborhood or zone</label>
          <input id="profile-zone" type="text" value={zone} maxLength={60} onChange={(event) => setZone(event.target.value)} placeholder="Lakeshore" />
        </div>
        <div>
          <label htmlFor="profile-language">Preferred language</label>
          <input
            id="profile-language"
            type="text"
            value={language}
            maxLength={40}
            onChange={(event) => setLanguage(event.target.value)}
            placeholder="English"
          />
        </div>
        <fieldset className="needs">
          <legend>What helps me</legend>
          {needs.map((need) => (
            <label key={need.id} className="need">
              <input type="checkbox" checked={profile.needs.includes(need.id)} onChange={(event) => toggleNeed(need.id, event.target.checked)} />
              {need.label}
            </label>
          ))}
        </fieldset>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div>
          <button className="btn btn-dark btn-small" type="submit">
            Save
          </button>{" "}
          <span role="status">{saved ? "Saved." : ""}</span>
        </div>
      </form>
    </section>
  );
}
