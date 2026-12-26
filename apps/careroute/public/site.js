// Boots the CareRoute assistant. The panel (src/app/app/page.tsx) loads it as a module
// once the page object exists. It reuses the shared mount from kit/.

import { App } from "./js/careroute-page.js";
import { AssistantMount, mountAssistant } from "./kit/assistant-mount.js";
import { AboutYou } from "./js/about-you.js";
import { DemoErrand } from "./js/demo-errand.js";
import { PeerNames } from "./js/peer-names.js";
import { BookingCheck } from "./js/booking-check.js";
import { BookingKeeper } from "./js/booking-keeper.js";
import { ErrandWatch } from "./js/errand-watch.js";
import { NotBooked } from "./js/not-booked.js";
import { keepStateInInstructions } from "./js/live-state.js";
import { VisitorTime } from "./kit/visitor-time.js";
import { AssistantLayout } from "./kit/assistant-layout.js";
import { attachVoice } from "./a11y/careroute-a11y.js";

// Voice input and output for the chat; written chat always works too.
attachVoice({ entry: true, siteName: "CareRoute" });

/** First chat message once the visitor has a key. */
const GREETING =
  "Hi, I'm CareRoute. I arrange the doctor, the ride and the medicine with your connected services. Nothing is booked without your yes.";

/** First chat message while the visitor still has to connect an AI model. */
const WELCOME = "Hi, I'm CareRoute. Tell me what you need and I'll arrange the doctor, the ride and the medicine.";

// Time spent in a partner's booking window is the visitor's, not the agents' 90 seconds.
await VisitorTime.install(new URL("./", import.meta.url).href);

// Wait for the page object and the demo services, so the first turn sees them.
const page = await App.ready();
const mount = await mountAssistant({
  siteBase: new URL("./", import.meta.url).href,
  greeting: GREETING,
  // CareRoute's own actions are all undoable; bookings happen in each service's window.
  dialogs: {},
});

if (mount.engine) {
  const root = document.querySelector("#agent-app");
  const needsKey = AssistantMount.needsKey(mount.engine);
  new AssistantLayout(root, needsKey, mount.engine.byokKey, WELCOME).arrange();
  // Without a key, connecting a model is the first thing to do; the page reloads after it.
  if (!needsKey) {
    // One button that starts the full demo scenario, for judges and first-time visitors.
    new DemoErrand(root).offer();
    new AboutYou(root, page).ask();
  }
  // Bind every role in the live session, and keep doing so when the visitor changes one.
  page.connections.attach(mount.engine);
  // The assistant starts each message knowing the plan, without a model call to read it.
  keepStateInInstructions(mount.engine.top.network, () => page.getState());
  // Partner cards name the connected site ("Riverbend Health Clinic"), not the slot.
  new PeerNames(root, page.connections).watch();
  // What the visitor asked for and no service booked, said in the chat with a button.
  const notBooked = new NotBooked(root, page);
  notBooked.watch();
  page.askAssistant = (text) => notBooked.ask(text);
  // A "booked" with a code no partner site returned gets a visible, spoken warning. So does
  // a price or a link that no service gave.
  const bookings = new BookingCheck(root, mount.engine.trace, {
    connectedSites: () => page.connections.list().flatMap(({ connection }) => (connection ? [connection.siteUrl, connection.networkUrl] : [])),
    savedPlan: JSON.stringify(page.getState?.() ?? ""),
    errand: () => ({ missing: page.missing(), booked: page.bookedRoles() }),
    warnMissing: (roles) => notBooked.warn(roles),
  });
  bookings.watch();
  // The plan refuses a "booked" step with a made-up code (a model once saved one).
  // Another team's site gives its codes in words; a site with booking actions, through them.
  const isActionRole = (role) => {
    const connection = page.connections.get(role);
    return Boolean(connection?.sharesActions && !connection.external);
  };
  page.isRealCode = (code, role) => bookings.wasGiven(code, isActionRole(role));
  // What a service confirms goes into the plan even when the model forgets to save it.
  new BookingKeeper(mount.engine.actions, page, (code) => bookings.learnCodes(code), () => root.querySelectorAll("#ns-msgs .ns-msg.user").length).watch();
  // When a service moves its booking, the rest of the errand is offered a new time.
  const errand = new ErrandWatch(root, page);
  errand.watch();
  page.offerMove = (request) => errand.offerMove(request);
  // A role without a binding would make the runtime ask for a URL in the chat. CareRoute
  // answers instead: the role is not connected, so the assistant tells the visitor to
  // connect a site in the panel.
  mount.engine.onLinkRequired = async ({ reference }) => page.connections.get(reference)?.networkUrl || null;
}
