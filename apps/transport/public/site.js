// Boots the rides assistant. The React page loads it as a module once the page object
// exists. It reuses the shared mount from kit/.

import { App } from "./js/rides-page.js";
import { mountAssistant } from "./kit/assistant-mount.js";
import { attachVoice } from "./a11y/careroute-a11y.js";

// Voice input and output for the chat; written chat always works too.
attachVoice({ entry: true, siteName: "Riverbend Rides" });

/** First chat message once the visitor has a key. */
const GREETING =
  "Hi! I can price a ride across Riverbend, including wheelchair-accessible vans, and book it for you. You confirm before anything is booked.";

/** Dialog words for each irreversible action. */
const DIALOGS = {
  book_ride: {
    title: "Book this ride?",
    sentence: "We will book this ride with Riverbend Rides. The fare below is fixed.",
    confirm: "Book the ride",
    decline: "Don't book",
  },
};

/**
 * Readable details for the confirmation dialog, from the service's own read-only check.
 * A refusal opens no dialog: the agent gets the service's reason instead.
 *
 * @param {string} action - The action name.
 * @param {object} args - The action's arguments.
 */
async function reviewDetails(action, args) {
  if (action !== "book_ride") {
    return {};
  }
  const check = await App.page.checkBooking(args);
  if (!check.ok) {
    return { refusal: check.reason };
  }
  const { quote, assistance } = check;
  return {
    "Pickup": `${quote.pickupAt.label}, ${args.pickupAddress.trim()}`,
    "Drop-off": `About ${quote.arrivalAt.label}, ${args.dropoffAddress.trim()}`,
    "Vehicle": quote.rideTypeName,
    "Passengers": String(quote.passengers),
    "Passenger": args.fullName.trim(),
    "Phone": args.phone.trim(),
    "Driver help": assistance.length ? assistance.join(", ") : "None requested",
    "Fare": quote.fare.label,
  };
}

await App.ready();
await mountAssistant({
  siteBase: new URL("./", import.meta.url).href,
  greeting: GREETING,
  dialogs: DIALOGS,
  reviewDetails,
});
