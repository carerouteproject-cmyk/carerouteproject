"use client";
/**
 * The page's beginning: the search beside the capsule, and the categories under them. Both
 * run the same page operation as the assistant's show_products, and show what the
 * assistant searched for.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CATEGORIES } from "@/lib/categories";
import type { PharmacyPage, PharmacySnapshot } from "@/lib/pharmacy-page-types";
import type { PharmacyInfo } from "@/server/pharmacy-types";
import { Capsule } from "./Capsule";

/** How long typing must pause before the shelves follow it, in milliseconds. */
const PAUSE = 350;

interface Props {
  page: PharmacyPage | null;
  info: PharmacyInfo;
  criteria: PharmacySnapshot["results"]["criteria"];
}

export function Hero({ page, info, criteria }: Props) {
  const [words, setWords] = useState("");
  const [failed, setFailed] = useState(false);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);

  // When the assistant searches, the box shows its words. The visitor's own typing stays.
  useEffect(() => setWords((typed) => (typed.trim() === (criteria?.query ?? "") ? typed : (criteria?.query ?? ""))), [criteria]);
  useEffect(() => () => clearTimeout(waiting.current), []);

  function search(query: string, category?: string) {
    clearTimeout(waiting.current);
    page?.showProducts({ query, category }).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }

  function onType(typed: string) {
    setWords(typed);
    clearTimeout(waiting.current);
    // Typed words look in the whole shop, not only in the open category.
    waiting.current = setTimeout(() => search(typed), PAUSE);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    search(words);
    document.querySelector("#shop")?.scrollIntoView();
  }

  return (
    <>
      <header className="opening">
        <div className="opening-words">
          <h1>
            Your medicines, ready <span className="highlight">in an hour.</span>
          </h1>
          <p className="opening-text">Pick them up at the counter, or have them brought to your door. You pay when you get them.</p>
          <form className="search" role="search" onSubmit={onSubmit}>
            <Icon name="search" />
            <input
              type="search"
              aria-label="Search by name or by what it is for"
              placeholder="Eye drops, pain…"
              maxLength={80}
              value={words}
              onChange={(event) => onType(event.target.value)}
            />
            <button type="submit" className="btn btn-dark">
              Search
            </button>
          </form>
          {failed ? (
            <p role="alert" className="form-error">
              The search did not work. Please try again, or call {info.facts.phone}.
            </p>
          ) : null}
        </div>
        <div className="opening-picture">
          <Capsule />
          <ul className="pins">
            <li className="pin pin-pickup">
              <span className="icon-box">
                <Icon name="clock" />
              </span>
              <span>
                <b>Pickup in 1 hour</b>
                <small>Free, at our counter</small>
              </span>
            </li>
            <li className="pin pin-delivery">
              <span className="icon-box">
                <Icon name="truck" />
              </span>
              <span>
                <b>Delivery {info.deliveryFee.label}</b>
                <small>Free from {info.freeDeliveryFrom.label}</small>
              </span>
            </li>
          </ul>
        </div>
      </header>
      <div className="wrap categories" role="group" aria-label="Categories">
        {[{ id: "", name: "Everything" }, ...info.categories].map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={!criteria?.query && (criteria?.category ?? "") === category.id}
            disabled={!page}
            onClick={() => search("", category.id || undefined)}
          >
            <Icon name={CATEGORIES[category.id]?.icon ?? "basket"} />
            {CATEGORIES[category.id]?.short ?? category.name}
          </button>
        ))}
      </div>
    </>
  );
}
