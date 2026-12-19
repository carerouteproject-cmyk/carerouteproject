"use client";
/**
 * The basket as a panel at the side of the page. It is a modal dialog, so Escape closes it
 * and the keyboard stays inside. While it is closed, a bar at the bottom says how many
 * packs are in the basket and opens it.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { dollars } from "@/lib/pharmacy-words";

interface Props {
  /** How many packs are in the basket, and their price in cents. */
  packs: number;
  cents: number;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** The basket itself. */
  children: ReactNode;
}

export function BasketPanel({ packs, cents, open, onOpen, onClose, children }: Props) {
  const panel = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = panel.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <>
      {packs > 0 ? (
        <button type="button" className="basket-bar" onClick={onOpen}>
          {/* A new number is a new element, so it pops each time. */}
          <span key={packs} className="basket-count">
            {packs}
          </span>
          <span>
            <span className="visually-hidden">in your basket, </span>
            {dollars(cents)}
          </span>
          <b>See the basket</b>
        </button>
      ) : null}
      <dialog
        ref={panel}
        className="basket-panel"
        aria-labelledby="basket-heading"
        onCancel={onClose}
        onClose={onClose}
        // A click on the dialog itself is a click outside the basket.
        onClick={(event) => (event.target === panel.current ? onClose() : undefined)}
      >
        {open ? children : null}
      </dialog>
    </>
  );
}
