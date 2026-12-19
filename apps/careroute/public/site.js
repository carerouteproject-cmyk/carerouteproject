// Boots the CareRoute assistant. The panel (src/app/app/page.tsx) loads it as a module
// once the page object exists. It reuses the shared mount from kit/.

import { App } from "./js/careroute-page.js";
import { AssistantMount, mountAssistant } from "./kit/assistant-mount.js";
import { AssistantLayout } from "./js/assistant-layout.js";
import { attachVoice } from "./a11y/careroute-a11y.js";

// Voice input and output for the chat; written chat always works too.
attachVoice({ entry: true, siteName: "CareRoute" });

/** First chat message once the visitor has a key. */
const GREETING =
  "Hi, I'm CareRoute. Tell me what you need, such as a doctor's appointment, a ride there or medicine, and I'll arrange it with your connected services. You agree before I contact any site, and each site asks you before it books anything.";

// Wait for the page object and the demo services, so the first turn sees them.
const page = await App.ready();
const mount = await mountAssistant({
  siteBase: new URL("./", import.meta.url).href,
  greeting: GREETING,
  // CareRoute's own actions are all undoable; bookings happen in each service's window.
  dialogs: {},
});

if (mount.engine) {
  new AssistantLayout(document.querySelector("#agent-app"), AssistantMount.needsKey(mount.engine)).arrange();
  // Bind every role in the live session, and keep doing so when the visitor changes one.
  page.connections.attach(mount.engine);
  // A role without a binding would make the runtime ask for a URL in the chat. CareRoute
  // answers instead: the role is not connected, so the assistant tells the visitor to
  // connect a site in the panel.
  mount.engine.onLinkRequired = async ({ reference }) => page.connections.get(reference)?.networkUrl || null;
}
