// Boots the pharmacy assistant. The React page loads it as a module once the page object
// exists. It reuses the shared mount from kit/.

import { App } from "./js/pharmacy-page.js";
import { AssistantLayout } from "./kit/assistant-layout.js";
import { AssistantMount, mountAssistant } from "./kit/assistant-mount.js";
import { attachVoice } from "./a11y/careroute-a11y.js";

// Voice input and output for the chat; written chat always works too.
attachVoice({ entry: true, siteName: "Riverbend Pharmacy" });

/** First chat message once the visitor has a key. */
const GREETING =
  "Hi! I can help you find medicines and health products, fill your basket and order for pickup or home delivery. You confirm before any order is placed.";

/** First chat message while the visitor still has to connect an AI model. */
const WELCOME = "Hi! Tell me what you need and I'll find it on our shelves, put it in your basket and arrange pickup or delivery.";

/** Example questions to tap. They also keep the panel small (kit/assistant-layout.js). */
const EXAMPLES = ["Do you have drops for dry eyes?", "Add two packs of paracetamol to my basket.", "What does delivery to Lakeshore cost?"];

/** Dialog words for each irreversible action. */
const DIALOGS = {
  place_order: {
    title: "Place this order?",
    sentence: "We will place this order with Riverbend Pharmacy. You pay when you pick it up or when it is delivered.",
    confirm: "Place the order",
    decline: "Don't order",
  },
};

/**
 * Readable details for the confirmation dialog, from the pharmacy's own read-only check.
 * A refusal opens no dialog: the agent gets the pharmacy's reason instead.
 *
 * @param {string} action - The action name.
 * @param {object} args - The action's arguments.
 */
async function reviewDetails(action, args) {
  if (action !== "place_order") {
    return {};
  }
  const check = await App.page.checkOrder(args);
  if (!check.ok) {
    return { refusal: check.reason };
  }
  const { quote } = check;
  const details = {
    "Items": quote.lines.map((line) => `${line.quantity} × ${line.name}`).join("; "),
    "When": quote.when,
    "Customer": args.fullName.trim(),
    "Phone": args.phone.trim(),
  };
  if (quote.fulfillment === "delivery") {
    details["Deliver to"] = `${(args.address ?? "").trim()} (${quote.deliveryZone})`;
    details["Delivery fee"] = quote.fee.cents === 0 ? "Free" : quote.fee.label;
  }
  details["Total"] = quote.total.label;
  if (quote.needsPrescriptionCheck) {
    details["Prescription"] = quote.prescriptionNote;
  }
  return details;
}

await App.ready();
const mount = await mountAssistant({
  siteBase: new URL("./", import.meta.url).href,
  greeting: GREETING,
  dialogs: DIALOGS,
  reviewDetails,
});

if (mount.engine) {
  const needsKey = AssistantMount.needsKey(mount.engine);
  new AssistantLayout(document.querySelector("#agent-app"), needsKey, mount.engine.byokKey, WELCOME, EXAMPLES).arrange();
}
