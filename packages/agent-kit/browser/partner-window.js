// The window a site opens when a partner site's assistant asks it to make a booking.
// Adapted from the agentify-website skill's templates/bridge/write-window.js (Apache-2.0)
// into one reusable class, so every CareRoute service shows the same, accessible window.
//
// The window runs on the providing site's own origin. The visitor sees what will be
// booked and types their personal details here, never in the partner's chat; the calling
// assistant gets back only what the site chooses to return (a code and the booking's
// public details).
//
// Voice: browsers do not let a new window speak before the visitor presses a key in it,
// so the window asks the page that opened it to read it aloud (protocol
// careroute-voice/v1). It sends only words that are on screen: the summary, labels,
// errors and the outcome. Never what the visitor types. That page reads them only if
// its visitor turned reading aloud on (see packages/a11y/browser/careroute-a11y.js).

/**
 * One booking window. Build it with the site's texts and callbacks, then await open().
 */
export class PartnerWindow {
  /**
   * @param {object} config
   * @param {string} config.siteName - The providing site's name, shown in the header.
   * @param {string} config.title - The heading, such as "Confirm your ride".
   * @param {string} config.callerOrigin - The calling site's origin, from the bridge.
   * @param {string} config.detailsNote - What the visitor types here, such as "the passenger's details".
   * @param {string[]} config.summaryLines - Lines describing what will be booked.
   * @param {Array<{name: string, label: string, type?: string, autocomplete?: string, maxLength?: number, value?: string}>} config.fields - Text inputs.
   * @param {{legend: string, name: string, items: Array<{id: string, name: string}>, checked?: string[]}} [config.choices] - Optional checkboxes.
   * @param {string} config.confirmLabel - The submit button, named after what it does.
   * @param {(values: object) => Promise<object>} config.submit - Makes the booking; returns {ok: true, ...} or a refusal with a field.
   * @param {(result: object) => {heading: string, lines: string[]}} config.confirmation - What the window shows once booked.
   * @param {(result: object) => object} config.resultForAgent - What the calling assistant gets back. No personal data.
   * @param {string} config.cancelReason - The reason the assistant gets when the visitor cancels.
   * @param {string} config.stylesheet - URL of the site's window stylesheet.
   * @param {string} [config.logo] - URL of the site's logo mark, the same one its pages show.
   * @param {{src: string}} [config.picture] - A decorative picture for the summary, such as the doctor's face.
   */
  constructor(config) {
    this.config = config;
    this.caller = PartnerWindow.hostOf(config.callerOrigin);
    this.done = false;
    this.messages = {};
  }

  /**
   * Ask the page that opened this window to read words aloud. Sent only to the calling
   * site's origin, and only on-screen text, never a value the visitor typed.
   *
   * @param {string} text - What to say.
   * @param {boolean} [interrupt] - Stop what is being said first.
   */
  speak(text, interrupt = false) {
    try {
      window.opener?.postMessage({ protocol: "careroute-voice/v1", type: "say", text: String(text).slice(0, 1200), interrupt }, this.config.callerOrigin);
    } catch {
      // No opener or another origin: the window still works without a voice.
    }
  }

  /**
   * Read each control when the keyboard reaches it: a field by its label, a checkbox by
   * its name and state, a button by its words.
   */
  speakOnFocus() {
    this.box.addEventListener("focusin", (event) => {
      if (this.quietFocus) {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "checkbox") {
        this.speak(`${target.parentElement?.textContent.trim()}, checkbox, ${target.checked ? "checked" : "not checked"}. Space changes it.`, true);
      } else if (target instanceof HTMLInputElement) {
        const label = this.box.querySelector(`label[for="${target.id}"]`)?.textContent || target.name;
        this.speak(`${label}. Type it here.${target.value ? " It is already filled in." : ""}`, true);
      } else if (target instanceof HTMLButtonElement) {
        const what = target.type === "submit" ? "Press Enter to book." : "Press Enter to cancel; nothing is booked.";
        this.speak(`${target.textContent.trim()}, button. ${what}`, true);
      }
    });
    this.box.addEventListener("change", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "checkbox") {
        this.speak(target.checked ? "Checked." : "Not checked.", true);
      }
    });
  }

  /**
   * Show the window and wait for the visitor.
   *
   * @returns {Promise<object>} The result for the agent, or {ok: false, reason} on cancel.
   */
  open() {
    return new Promise((resolve) => {
      this.resolve = resolve;
      document.title = `${this.config.title} · ${this.config.siteName}`;
      PartnerWindow.applyDisplaySettings();
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = this.config.stylesheet;
      document.head.append(sheet);
      this.box = PartnerWindow.element("main", "", "booking-window");
      this.box.append(this.intro(), this.summary(), this.form());
      document.body.append(this.header(), this.box);
      this.speakOnFocus();
      const fieldNames = this.config.fields.map((field) => field.label).join(", then ");
      this.speak(
        [
          `${this.config.siteName} opened a window: ${this.config.title}.`,
          ...this.config.summaryLines,
          `Type ${fieldNames}. Your details stay in this window; the chat does not get them.`,
          `Then press Tab to reach "${this.config.confirmLabel}" and press Enter. To stop, choose Cancel.`,
        ].join(" "),
        true,
      );
      // The first focus is silent, so it does not cut off the window's introduction.
      this.focusQuietly(this.formElement.elements[this.config.fields[0].name]);
    });
  }

  /**
   * Use the text size and theme the visitor chose on this site's pages (same origin, so
   * the same saved settings), so the window looks like the page it belongs to.
   */
  static applyDisplaySettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("careroute.display.v1") || "{}") || {};
      if (saved.text) {
        document.documentElement.dataset.text = saved.text;
      }
      if (saved.theme) {
        document.documentElement.dataset.theme = saved.theme;
      }
    } catch {
      // No saved settings: the window follows the system's light or dark mode.
    }
  }

  /** The site's own header, as on its pages: logo, name, and that this window is safe. */
  header() {
    const header = document.createElement("header");
    const brand = PartnerWindow.element("span", "", "brand");
    if (this.config.logo) {
      const logo = document.createElement("img");
      Object.assign(logo, { src: this.config.logo, alt: "", width: 32, height: 32 });
      brand.append(logo);
    }
    // "Riverbend Health Clinic": the first word stays, the rest hides on narrow windows.
    const [first, ...rest] = this.config.siteName.split(" ");
    const name = PartnerWindow.element("span", first);
    if (rest.length) {
      name.append(" ", PartnerWindow.element("span", rest.join(" "), "brand-rest"));
    }
    brand.append(name);
    header.append(brand, PartnerWindow.element("span", "Secure booking window", "secure"));
    return header;
  }

  /** The heading, with its last word highlighted as on the sites' pages. */
  heading() {
    const words = this.config.title.split(" ");
    const last = words.pop();
    const heading = PartnerWindow.element("h1", words.length ? `${words.join(" ")} ` : "");
    heading.append(PartnerWindow.element("span", last, "highlight"));
    return heading;
  }

  /** Say which site asked, and where the visitor's details go. */
  intro() {
    const intro = PartnerWindow.element("section", "", "intro");
    intro.append(
      this.heading(),
      PartnerWindow.element(
        "p",
        `The assistant on ${this.caller} asked ${this.config.siteName} to book this for you. Type ${this.config.detailsNote} here, not in the chat. When you confirm, the chat gets only the booking code and times, not your details.`,
      ),
    );
    return intro;
  }

  /** What will be booked, from the site's own check. */
  summary() {
    const card = PartnerWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are booking");
    const lines = PartnerWindow.element("div", "", "lines");
    if (this.config.picture?.src) {
      const picture = document.createElement("img");
      Object.assign(picture, { src: this.config.picture.src, alt: "", width: 72, height: 72, className: "picture" });
      // A missing picture simply leaves the card without it.
      picture.addEventListener("error", () => picture.remove());
      card.append(picture);
      card.classList.add("with-picture");
    }
    card.append(lines);
    for (const line of this.config.summaryLines) {
      // A line such as "When: Tuesday" shows its label in bold.
      const [, label, rest] = line.match(/^([A-Z][a-z ]{1,14}): (.+)$/) ?? [];
      const text = PartnerWindow.element("p", label ? ` ${rest}` : line);
      if (label) {
        text.prepend(PartnerWindow.element("strong", label));
      }
      lines.append(text);
    }
    return card;
  }

  /** The details form with the confirm button and Cancel. */
  form() {
    const form = PartnerWindow.element("form", "", "panel");
    form.noValidate = true;
    this.formElement = form;
    this.messages.request = PartnerWindow.message("request");
    this.messages.request.setAttribute("role", "alert");

    const details = document.createElement("fieldset");
    details.append(PartnerWindow.element("legend", "Your details"));
    for (const field of this.config.fields) {
      details.append(this.field(field));
    }
    form.append(this.messages.request, details);

    const { choices } = this.config;
    if (choices) {
      const group = document.createElement("fieldset");
      group.className = "choices";
      group.append(PartnerWindow.element("legend", choices.legend));
      for (const item of choices.items) {
        const label = PartnerWindow.element("label", "", "check");
        const box = document.createElement("input");
        Object.assign(box, { type: "checkbox", name: choices.name, value: item.id, checked: (choices.checked ?? []).includes(item.id) });
        label.append(box, document.createTextNode(` ${item.name}`));
        group.append(label);
      }
      form.append(group);
    }

    const confirmButton = PartnerWindow.element("button", this.config.confirmLabel);
    confirmButton.type = "submit";
    const cancelButton = PartnerWindow.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = PartnerWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(actions);

    form.addEventListener("submit", (event) => this.submit(event));
    cancelButton.addEventListener("click", () => this.cancel());
    return form;
  }

  /**
   * One labelled input with its error line.
   *
   * @param {object} field - From config.fields.
   */
  field(field) {
    const id = `window-${field.name}`;
    const wrap = PartnerWindow.element("div", "", "field");
    const label = PartnerWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    Object.assign(input, {
      id,
      name: field.name,
      type: field.type ?? "text",
      autocomplete: field.autocomplete ?? "off",
      maxLength: field.maxLength ?? 120,
      value: field.value ?? "",
      required: true,
    });
    this.messages[field.name] = PartnerWindow.message(field.name);
    input.setAttribute("aria-describedby", this.messages[field.name].id);
    wrap.append(label, input, this.messages[field.name]);
    return wrap;
  }

  /**
   * Collect the values, book through the site's own API and report back.
   *
   * @param {SubmitEvent} event - The submit event.
   */
  async submit(event) {
    event.preventDefault();
    if (this.done || this.busy) {
      return;
    }
    const values = {};
    for (const field of this.config.fields) {
      values[field.name] = this.formElement.elements[field.name].value;
    }
    if (this.config.choices) {
      const { name } = this.config.choices;
      values[name] = [...this.formElement.querySelectorAll(`input[name="${name}"]:checked`)].map((box) => box.value);
    }
    this.busy = true;
    let result;
    try {
      result = await this.config.submit(values);
    } catch (error) {
      this.busy = false;
      this.showError("request", "The booking could not be sent. Check your connection and try again.");
      console.error(error);
      return;
    }
    this.busy = false;
    if (!result.ok) {
      this.showError(result.field in this.messages ? result.field : "request", result.reason);
      return;
    }
    this.done = true;
    const shown = this.config.confirmation(result);
    const box = PartnerWindow.element("section", "", "confirmation");
    box.setAttribute("role", "status");
    box.append(PartnerWindow.element("h2", shown.heading));
    for (const line of [...shown.lines, `This window closes now. The chat on ${this.caller} shows the code too.`]) {
      box.append(PartnerWindow.element("p", line));
    }
    this.box.replaceChildren(box);
    this.speak([shown.heading, ...shown.lines].join(" "), true);
    this.resolve(this.config.resultForAgent(result));
  }

  /**
   * Show one error and focus its field.
   *
   * @param {string} name - The field name, or "request".
   * @param {string} text - The site's reason.
   */
  showError(name, text) {
    for (const [key, line] of Object.entries(this.messages)) {
      line.textContent = key === name ? text : "";
      line.hidden = key !== name;
      this.formElement.elements[key]?.setAttribute?.("aria-invalid", key === name ? "true" : "false");
    }
    const target = this.formElement.elements[name];
    this.focusQuietly(target instanceof HTMLElement ? target : this.messages.request);
    this.speak(text, true);
  }

  /**
   * Move focus without reading the control, when something more useful is being said.
   *
   * @param {HTMLElement | undefined} element
   */
  focusQuietly(element) {
    this.quietFocus = true;
    element?.focus();
    this.quietFocus = false;
  }

  /** End without booking, after the visitor clicks Cancel. */
  cancel() {
    if (this.done) {
      return;
    }
    this.done = true;
    const notice = PartnerWindow.element("section", "", "panel");
    notice.append(
      PartnerWindow.element("h2", "Cancelled"),
      PartnerWindow.element("p", `Nothing was booked. This window closes now, and the chat on ${this.caller} carries on.`),
    );
    this.box.replaceChildren(notice);
    this.speak("Cancelled. Nothing was booked.", true);
    this.resolve({ ok: false, reason: this.config.cancelReason });
  }

  /** The calling site's host, for the window's text. */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /** Make an element with text and an optional class. */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /** A hidden error line for one field. */
  static message(name) {
    const line = PartnerWindow.element("p", "", "field-error");
    line.id = `window-${name}-error`;
    line.hidden = true;
    line.tabIndex = -1;
    return line;
  }
}
