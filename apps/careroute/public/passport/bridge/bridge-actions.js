// The care passport's one shared action. When a Riverbend site's assistant calls the
// care passport network, its bridge loads this module on CareRoute's origin. The check
// is a write in the runtime's terms, so it runs in CareRoute's own window
// (passport-window.js), where the visitor sees and chooses every answer before anything
// is shared.
//
// Only the Riverbend sites may ask, as exact origins: never "*" for an action that
// shares something about the visitor.

import { SITE_URLS } from "/js/site-urls.js";
import { PASSPORT_NEEDS, PassportWindow } from "./passport-window.js";

/** The sites whose visitors may be asked, from the generated site list. */
const PASSPORT_CALLERS = ["clinic", "transport", "pharmacy"].map((app) => SITE_URLS[app]?.origin).filter(Boolean);

/**
 * Registers the care needs check.
 */
class PassportActions {
  /**
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(PassportActions.checkNeedsAction());
  }

  /** Ask the visitor, in CareRoute's window, whether to share yes or no for some needs. */
  static checkNeedsAction() {
    return {
      name: "check_care_needs",
      description:
        "Ask the visitor's CareRoute care passport whether they have some care needs. A CareRoute window opens where the visitor sees the yes or no answer for each need and chooses which to share. Returns the shared answers (need, label, yes or no) and the needs kept private, or ok false when the visitor shares nothing. Never returns names, addresses, phones or anything else.",
      // Sharing cannot be taken back, so the visitor confirms it in the window.
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: PASSPORT_CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["needs"],
        properties: {
          needs: {
            type: "array",
            minItems: 1,
            maxItems: PASSPORT_NEEDS.length,
            items: { type: "string", enum: PASSPORT_NEEDS.map((need) => need.id) },
            description: "The need ids to ask about, only those the asking site needs to know.",
          },
        },
      },
      execute: (args, context) => {
        const ids = [...new Set(args.needs)].filter((id) => PASSPORT_NEEDS.some((need) => need.id === id));
        if (!ids.length) {
          return { ok: false, reason: "Ask about at least one of the passport's needs." };
        }
        return new PassportWindow(ids, context?.callerOrigin).open();
      },
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = PassportActions.registerActions;
