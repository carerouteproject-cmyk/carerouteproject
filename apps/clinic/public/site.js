// Boots the clinic assistant. The React page loads it as a module once the page object
// exists (src/components/AssistantSection.tsx). It reuses the shared mount from kit/.

import { App } from "./js/clinic-page.js";
import { AssistantLayout } from "./kit/assistant-layout.js";
import { AssistantMount, mountAssistant } from "./kit/assistant-mount.js";
import { attachVoice } from "./a11y/careroute-a11y.js";

// Voice input and output for the chat; written chat always works too.
attachVoice({ entry: true, siteName: "Riverbend Clinic" });

/** First chat message once the visitor has a key. */
const GREETING =
  "Hi! I can tell you about our doctors and accessibility, find free appointment times, and book one for you. You confirm before anything is booked.";

/** First chat message while the visitor still has to connect an AI model. */
const WELCOME = "Hi! Ask me about our doctors or accessibility, or tell me when you can come and I'll find a time.";

/** Example questions to tap. They also keep the panel small (kit/assistant-layout.js). */
const EXAMPLES = ["Which doctors speak Spanish?", "A heart doctor on Tuesday morning", "Is the entrance step-free?"];

/** Dialog words for each irreversible action, with buttons named after what they do. */
const DIALOGS = {
  book_appointment: {
    title: "Book this appointment?",
    sentence: "We will book this appointment at Riverbend Health Clinic with the details below.",
    confirm: "Book the appointment",
    decline: "Don't book",
  },
};

/**
 * Readable details for the confirmation dialog, from the clinic's own read-only check.
 * A refusal opens no dialog: the agent gets the clinic's reason instead.
 *
 * @param {string} action - The action name.
 * @param {object} args - The action's arguments.
 * @returns {Promise<object>} Details by label, or {refusal: reason}.
 */
async function reviewDetails(action, args) {
  if (action !== "book_appointment") {
    return {};
  }
  const check = await App.page.checkBooking(args);
  if (!check.ok) {
    return { refusal: check.reason };
  }
  const { summary } = check;
  return {
    "When": summary.startsAt.label,
    "Doctor": summary.doctorName,
    "Length": `${summary.durationMinutes} minutes`,
    "Patient": args.fullName.trim(),
    "Phone": args.phone.trim(),
    "Access support": summary.accessSupport.length ? summary.accessSupport.join(", ") : "None requested",
    "Where": summary.address,
  };
}

// Wait for the page object, so site-actions.js can build its enums from the catalog.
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
