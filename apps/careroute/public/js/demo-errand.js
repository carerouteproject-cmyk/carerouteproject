// "Try the demo errand": one button under CareRoute's greeting that starts the whole
// demo scenario (a heart doctor, a wheelchair van to arrive on time and a home delivery
// from the pharmacy) in the visitor's own chat, so a judge or a first-time visitor sees a
// full errand without having to think of one.
//
// It only types the request and presses Send for the visitor: the assistant still asks
// before contacting each site, and every booking still opens in that site's own window.
// Riverbend is a fictional city, and the note under the button says so.

/** The demo request, the manifest's first sample query. */
export const DEMO_REQUEST =
  "I need a cardiology appointment next week, a wheelchair van to get there, and my blood pressure monitor delivered.";

/** Shows the demo button until the visitor sends their first message. */
export class DemoErrand {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat already in it.
   */
  constructor(root) {
    this.messages = root.querySelector("#ns-msgs");
    this.input = root.querySelector("#ns-input");
    this.send = root.querySelector("#ns-send");
    this.box = null;
  }

  /** Add the button under the greeting, unless the conversation has already started. */
  offer() {
    if (!this.messages || !this.input || !this.send || this.messages.querySelector(".ns-msg.user")) {
      return;
    }
    this.box = DemoErrand.build(() => this.start());
    this.messages.append(this.box);
    // Once the visitor talks, the demo is not needed any more.
    new MutationObserver((_, observer) => {
      if (this.messages.querySelector(".ns-msg.user")) {
        this.box?.remove();
        this.box = null;
        observer.disconnect();
      }
    }).observe(this.messages, { childList: true });
  }

  /** Type the demo request and send it, as if the visitor had. */
  start() {
    this.input.value = DEMO_REQUEST;
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
    this.send.click();
  }

  /**
   * The button and its note.
   *
   * @param {() => void} onStart - Runs when the visitor presses the button.
   * @returns {HTMLElement}
   */
  static build(onStart) {
    const box = document.createElement("div");
    box.className = "ns-msg bot demo-errand";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-dark demo-errand-start";
    button.textContent = "▶ Try the demo errand";
    button.setAttribute("aria-describedby", "demo-errand-note");
    button.addEventListener("click", onStart);
    const note = document.createElement("p");
    note.id = "demo-errand-note";
    note.className = "demo-errand-note";
    note.textContent = `Asks for: "${DEMO_REQUEST}" Riverbend is a fictional demo city: no real appointment, ride or order is made, and nothing is booked without your yes.`;
    box.append(button, note);
    return box;
  }
}
