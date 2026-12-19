// CareRoute accessibility layer: voice input and output for the Cognizant runtime's chat.
//
// It is copied into each app's public/a11y/ folder by scripts/sync-runtime.mjs. Any page
// that runs Cognizant's agent runtime can use it, CareRoute's or anyone else's:
//   <script type="module">
//     import { attachVoice } from "https://careroute-tau.vercel.app/a11y/careroute-a11y.js";
//     attachVoice();
//   </script>
// attachVoice() can run before or after the runtime boots: it waits until the chat
// (#ns-input, #ns-msgs, #ns-send) exists, then adds two buttons to its input bar:
//   - "Speak": dictate a message with the browser's speech recognition. What was heard
//     is written into the chat box and sent, so the visitor sees it in the chat as well;
//   - "Read aloud": read the assistant's replies, consent cards and confirmation dialogs
//     aloud with the browser's speech synthesis. The choice is remembered in this browser.
//
// Rules it keeps:
//   - Written chat always works. Each button is shown only where the browser supports it.
//   - Voice never confirms anything. Dialogs and consent cards are read aloud, but the
//     visitor answers them with a click or the keyboard, so a misheard word cannot book.
//   - Nothing leaves the page here: no request of our own. The browser's own speech
//     service may process the dictated audio (Chrome sends it to Google), which the
//     button's tooltip says.

/** localStorage key of the visitor's voice settings. */
const STORAGE_KEY = "careroute.voice.v1";

/** CSS class of runtime bubbles that only show progress, not replies. */
const STATUS_CLASS = "ns-turn-status";

/**
 * The browser's speech recognition constructor, or null when the browser has none
 * (Firefox, most embedded browsers).
 *
 * @returns {typeof SpeechRecognition | null}
 */
function recognitionClass() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Read the saved settings, ignoring anything malformed.
 *
 * @returns {{readAloud: boolean}}
 */
function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return { readAloud: saved.readAloud === true };
  } catch {
    return { readAloud: false };
  }
}

/**
 * Turn a bubble or card into plain text worth hearing: no emoji warnings, no runs of
 * blank lines, no technical blocks.
 *
 * @param {Element} element - The element to read.
 * @returns {string} The words to say.
 */
export function speakableText(element) {
  const copy = element.cloneNode(true);
  // Technical details and code are for reading on screen, not for listening.
  copy.querySelectorAll("details, pre, code, button, script, style").forEach((node) => node.remove());
  return (copy.textContent || "")
    .replace(/⚠️|[\u{1F300}-\u{1FAFF}]/gu, "")
    // Slot names such as health_care would be spelled out.
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Voice input and output on top of the runtime's chat.
 */
export class VoiceLayer {
  /**
   * @param {object} [options]
   * @param {string} [options.lang] - BCP 47 language of speech; defaults to the page's.
   */
  constructor(options = {}) {
    this.lang = options.lang || document.documentElement.lang || "en";
    this.settings = readSettings();
    this.synth = window.speechSynthesis || null;
    this.Recognition = recognitionClass();
    /** @type {SpeechRecognition | null} The running recognition, while listening. */
    this.recognition = null;
    this.observer = null;
    this.attached = false;
    this.speakButton = null;
    this.listenButton = null;
  }

  /** True when this browser can read aloud. */
  get canSpeak() {
    return Boolean(this.synth && window.SpeechSynthesisUtterance);
  }

  /** True when this browser can take dictation. */
  get canListen() {
    return Boolean(this.Recognition);
  }

  /**
   * Add the buttons to the chat and start listening for new replies, dialogs and cards.
   * Safe to call once the runtime has drawn #ns-input and #ns-msgs.
   */
  attach() {
    const input = document.querySelector("#ns-input");
    const messages = document.querySelector("#ns-msgs");
    const send = document.querySelector("#ns-send");
    if (this.attached || !input || !messages || !send) {
      return this.attached;
    }
    this.attached = true;
    this.addButtons(input, send);
    this.watchMessages(messages);
    this.watchDialogs();
    // CareRoute's own dialog sends its readable content; other dialogs are read from the page.
    window.addEventListener("careroute:dialog-opened", (event) => this.readDialog(event.detail));
    // Escape stops the voice; the runtime's and the dialog's own Escape still work.
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.stopSpeaking();
      }
    });
  }

  // ---------------------------------------------------------------- buttons

  /**
   * Put "Speak" and "Read aloud" before the Send button.
   *
   * @param {HTMLInputElement} input - The chat box.
   * @param {HTMLButtonElement} send - The Send button.
   */
  addButtons(input, send) {
    const group = document.createElement("div");
    group.className = "voice-controls";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Voice");
    if (this.canListen) {
      this.listenButton = VoiceLayer.button("🎤", "Speak", "Say your message instead of typing it. Your browser turns your voice into text, and may use its own online speech service to do so.");
      this.listenButton.addEventListener("click", () => (this.recognition ? this.stopListening() : this.listen(input, send)));
      group.append(this.listenButton);
    }
    if (this.canSpeak) {
      this.speakButton = VoiceLayer.button("🔊", "Read aloud", "Read the assistant's replies and questions aloud.");
      this.speakButton.setAttribute("aria-pressed", String(this.settings.readAloud));
      this.speakButton.addEventListener("click", () => this.toggleReadAloud());
      group.append(this.speakButton);
    }
    if (group.childElementCount) {
      send.before(group);
    }
  }

  /**
   * Make one voice button: an icon for sight, a word for everyone.
   *
   * @param {string} icon - Decorative icon.
   * @param {string} label - Visible and spoken name.
   * @param {string} hint - Tooltip with what the button does.
   * @returns {HTMLButtonElement}
   */
  static button(icon, label, hint) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "voice-button";
    button.title = hint;
    const iconSpan = document.createElement("span");
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.textContent = icon;
    const text = document.createElement("span");
    text.className = "voice-label";
    text.textContent = label;
    button.append(iconSpan, text);
    return button;
  }

  /** Turn reading aloud on or off, remember it, and say so. */
  toggleReadAloud() {
    this.settings.readAloud = !this.settings.readAloud;
    this.speakButton?.setAttribute("aria-pressed", String(this.settings.readAloud));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // The setting lasts for this visit.
    }
    if (this.settings.readAloud) {
      this.say("Reading aloud is on. Press Escape to stop me talking.");
    } else {
      this.stopSpeaking();
    }
  }

  // ---------------------------------------------------------------- listening

  /**
   * Dictate one message: show what is heard in the chat box as it comes, then send it.
   *
   * @param {HTMLInputElement} input - The chat box.
   * @param {HTMLButtonElement} send - The Send button.
   */
  listen(input, send) {
    // The assistant's voice would otherwise be heard and written down.
    this.stopSpeaking();
    const recognition = new this.Recognition();
    recognition.lang = this.lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    const before = input.value.trim();
    let heard = "";
    recognition.onresult = (event) => {
      heard = Array.from(event.results, (result) => result[0].transcript).join(" ").trim();
      input.value = [before, heard].filter(Boolean).join(" ");
    };
    recognition.onerror = (event) => {
      // "no-speech" and "aborted" are normal ends; others are worth telling.
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.announce("The microphone is blocked. Allow it in your browser's address bar, or type your message.");
      } else if (event.error === "network") {
        this.announce("Voice typing needs an internet connection. You can type your message instead.");
      }
    };
    recognition.onend = () => {
      this.recognition = null;
      this.setListening(false);
      input.focus();
      // Send only what was actually heard; the visitor sees it in the chat.
      if (heard && !send.disabled) {
        send.click();
      }
    };
    this.recognition = recognition;
    this.setListening(true);
    try {
      recognition.start();
    } catch {
      this.recognition = null;
      this.setListening(false);
    }
  }

  /** Stop dictation early; what was heard so far is still sent. */
  stopListening() {
    this.recognition?.stop();
  }

  /**
   * Show whether the microphone is on.
   *
   * @param {boolean} listening
   */
  setListening(listening) {
    if (!this.listenButton) {
      return;
    }
    this.listenButton.classList.toggle("listening", listening);
    this.listenButton.setAttribute("aria-pressed", String(listening));
    this.listenButton.querySelector(".voice-label").textContent = listening ? "Listening… tap to stop" : "Speak";
  }

  // ---------------------------------------------------------------- reading

  /**
   * Read each new reply once it is drawn. The runtime first adds a bubble, then fills it
   * in the same task, so the text is read on the next frame.
   *
   * @param {HTMLElement} messages - #ns-msgs.
   */
  watchMessages(messages) {
    this.observer = new MutationObserver((records) => {
      if (!this.settings.readAloud) {
        return;
      }
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (VoiceLayer.isReply(node)) {
            requestAnimationFrame(() => this.say(speakableText(node)));
          } else if (node instanceof HTMLElement && node.classList.contains("ns-consent")) {
            // The runtime draws the card's buttons in the same task.
            requestAnimationFrame(() => this.readConsentCard(messages));
          }
        }
      }
    });
    this.observer.observe(messages, { childList: true });
  }

  /**
   * Read confirmation dialogs that the page adds to <body>, such as the runtime's own
   * action review. CareRoute's dialog is read from its event instead, with its details.
   */
  watchDialogs() {
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLDialogElement) {
            requestAnimationFrame(() => this.readPageDialog(node));
          }
        }
      }
    }).observe(document.body, { childList: true });
  }

  /**
   * Read a dialog from its text and buttons, unless it was already read.
   *
   * @param {HTMLDialogElement} dialog
   */
  readPageDialog(dialog) {
    if (!this.settings.readAloud || dialog.dataset.voiceRead || !dialog.isConnected) {
      return;
    }
    dialog.dataset.voiceRead = "true";
    const choices = Array.from(dialog.querySelectorAll("button"), (button) => `"${button.textContent.trim()}"`).filter((label) => label !== '""');
    const ask = choices.length ? ` Your choices are ${choices.join(", ")}.` : "";
    this.say(`${speakableText(dialog)}${ask}`, { interrupt: true });
  }

  /**
   * Tell whether an added chat node is a reply worth reading: a bot bubble that is not a
   * progress line or a consent card (cards are read from their own event).
   *
   * @param {Node} node
   * @returns {boolean}
   */
  static isReply(node) {
    return (
      node instanceof HTMLElement &&
      node.classList.contains("ns-msg") &&
      node.classList.contains("bot") &&
      !node.classList.contains(STATUS_CLASS) &&
      !node.classList.contains("ns-consent")
    );
  }

  /**
   * Read a confirmation dialog: the question, the plain sentence, the details and the
   * two choices. The visitor still answers with a button.
   *
   * @param {{content: {title: string, sentence: string, details: object, confirm: string, decline: string}}} detail
   */
  readDialog(detail) {
    if (detail?.dialog) {
      // Keep the page-dialog watcher from reading it a second time.
      detail.dialog.dataset.voiceRead = "true";
    }
    if (!this.settings.readAloud || !detail?.content) {
      return;
    }
    const { title, sentence, details, confirm, decline } = detail.content;
    const facts = Object.entries(details || {}).map(([label, value]) => `${label}: ${value}.`);
    this.say([title, sentence, ...facts, `To go ahead, press "${confirm}". Otherwise press "${decline}".`].join(" "), { interrupt: true });
  }

  /**
   * Read the newest consent card: which site the assistant wants to contact and the
   * choices. The visitor still answers with a button.
   *
   * @param {HTMLElement} messages - #ns-msgs.
   */
  readConsentCard(messages) {
    if (!this.settings.readAloud) {
      return;
    }
    const cards = messages.querySelectorAll(".ns-consent");
    const card = cards[cards.length - 1];
    if (!card) {
      return;
    }
    const choices = Array.from(card.querySelectorAll(".ns-consent-actions button"), (button) => `"${button.textContent.trim()}"`);
    const ask = choices.length ? ` Your choices are ${choices.join(", ")}.` : "";
    const title = speakableText(card);
    this.say(`${/[.?!]$/.test(title) ? title : `${title}.`}${ask}`, { interrupt: true });
  }

  /**
   * Say something. Replies queue behind each other; questions interrupt what is playing.
   *
   * @param {string} text - The words.
   * @param {{interrupt?: boolean}} [options]
   */
  say(text, options = {}) {
    if (!this.canSpeak || !text) {
      return;
    }
    if (options.interrupt) {
      this.synth.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.lang;
    // A little slower than the default, for older listeners.
    utterance.rate = 0.92;
    this.synth.speak(utterance);
  }

  /** Stop talking now and drop what was queued. */
  stopSpeaking() {
    this.synth?.cancel();
  }

  /**
   * Tell the visitor something on screen and, if reading aloud, out loud too.
   *
   * @param {string} message
   */
  announce(message) {
    const status = document.querySelector("#assistant-status");
    if (status) {
      status.textContent = message;
    }
    if (this.settings.readAloud) {
      this.say(message, { interrupt: true });
    }
  }
}

/**
 * Add voice to the page's agent chat as soon as it exists. Works on any page that runs
 * Cognizant's runtime, whether called before or after the runtime boots.
 *
 * @param {object} [options] - See the VoiceLayer constructor.
 * @returns {VoiceLayer}
 */
export function attachVoice(options) {
  const layer = new VoiceLayer(options);
  if (!layer.attach()) {
    // Wait for the runtime to draw its chat, then stop watching.
    const waiting = new MutationObserver(() => {
      if (layer.attach()) {
        waiting.disconnect();
      }
    });
    waiting.observe(document.documentElement, { childList: true, subtree: true });
  }
  // The stylesheet travels with the script, so a site needs only the import.
  if (!document.querySelector("link[data-careroute-a11y]")) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("careroute-a11y.css", import.meta.url).href;
    link.setAttribute("data-careroute-a11y", "");
    document.head.append(link);
  }
  return layer;
}
