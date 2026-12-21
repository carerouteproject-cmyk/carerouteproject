// Partner names in the chat's cards.
//
// Cognizant's runtime names a partner in its consent card ("Contact health_care on your
// behalf?") and in its window card ("Open health_care") by the link slot the coordinator
// called. For an older visitor, or one listening to the card, "Riverbend Health Clinic"
// says much more than "health_care". The runtime is vendored unchanged, so this page
// renames the slot in each new card to the brand of the site connected to that role.
// The note left after opening the window ("Opened health_care") is renamed as well.
// The origin line under the title still shows exactly which site will be contacted.

/** Renames slot names to connected sites' brands in the chat's partner cards. */
export class PeerNames {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat already in it.
   * @param {{ get(slot: string): { label: string } | null }} connections - The page's connections.
   */
  constructor(root, connections) {
    this.messages = root.querySelector("#ns-msgs");
    this.connections = connections;
  }

  /** Rename the cards already in the chat and every card added later. */
  watch() {
    if (!this.messages) {
      return;
    }
    this.messages.querySelectorAll(".ns-consent").forEach((card) => this.rename(card));
    // A MutationObserver callback runs before the next frame, so the voice layer, which
    // reads a card on the next frame, already hears the site's name.
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.classList.contains("ns-consent")) {
            this.rename(node);
          }
        }
        // The runtime swaps a card's buttons for a note once the visitor answers.
        this.renameNote(record);
      }
    }).observe(this.messages, { childList: true, subtree: true });
  }

  /**
   * Replace the slot name in one card's title and buttons.
   *
   * @param {HTMLElement} card
   */
  rename(card) {
    const name = card.querySelector(".ns-consent-title b");
    const slot = name?.textContent.trim() || "";
    const label = this.labelFor(slot);
    if (!label) {
      return;
    }
    name.textContent = label;
    for (const button of card.querySelectorAll("button")) {
      if (button.textContent.trim() === `Open ${slot}`) {
        button.textContent = `Open ${label}`;
      }
    }
  }

  /**
   * Replace the slot name in the note a window card shows once it was opened.
   *
   * @param {MutationRecord} record
   */
  renameNote({ addedNodes }) {
    for (const node of addedNodes) {
      const [, slot] = (node instanceof HTMLElement && node.matches(".ns-consent-done") && node.textContent.match(/^✓ Opened (\S+)$/)) || [];
      const label = slot && this.labelFor(slot);
      if (label) {
        node.textContent = `✓ Opened ${label}`;
      }
    }
  }

  /**
   * The brand of the site connected to a slot, without a trailing "Assistant".
   *
   * @param {string} slot - A link slot such as "health_care".
   * @returns {string} The brand, or "" when the name is not a connected slot.
   */
  labelFor(slot) {
    if (!/^[a-z][a-z0-9_]*$/.test(slot)) {
      return "";
    }
    const label = this.connections.get(slot)?.label || "";
    return label.replace(/\s+Assistant$/i, "").trim();
  }
}
