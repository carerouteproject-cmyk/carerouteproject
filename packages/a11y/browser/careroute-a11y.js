// CareRoute accessibility layer: voice input and output for the Cognizant runtime's chat.
//
// It is copied into each app's public/a11y/ folder by scripts/sync-runtime.mjs. Any page
// that runs Cognizant's agent runtime can use it, CareRoute's or anyone else's:
//   <script type="module">
//     import { attachVoice } from "https://careroute-tau.vercel.app/a11y/careroute-a11y.js";
//     attachVoice();
//   </script>
// attachVoice() can run before or after the runtime boots: it waits until the chat
// (#ns-input, #ns-msgs, #ns-send) exists, then adds voice controls to its input bar:
//   - "Speak": dictate a message. It keeps listening through short pauses and sends what
//     was heard after a longer one, so the visitor sees it in the chat as well;
//   - "Read aloud": read replies, choice lists, consent cards and confirmation dialogs;
//   - "Hands-free": after each reply is read, the microphone opens again by itself;
//   - the voice's language and speed.
// With { entry: true } it also puts a "Use CareRoute by voice" button first on the page
// (the first thing a keyboard or screen reader user reaches) and listens for Alt+V.
//
// What the visitor can say while a question is on screen:
//   - a choice list: its number ("two", "option 2", "dos") or the option's words;
//   - a consent card: "allow" / "yes" (allow once) or "decline" / "no";
//   - anytime: "repeat" (say the last thing again) and "stop listening".
//
// Rules it keeps:
//   - Written chat always works. Each control is shown only where the browser supports it.
//   - Voice never confirms a booking, an order or anything else that cannot be undone:
//     confirmation dialogs are read aloud and answered with a click or the keyboard, and
//     hands-free listening pauses while one is open. A consent card only lets CareRoute
//     ask a site a question, so voice may answer it, once, never "always allow".
//   - Browsers do not let a page talk before the visitor presses a key or clicks, so the
//     entry button is how a blind visitor starts; screen readers already read the page.
//   - Nothing leaves the page here: no request of our own. The browser's own speech
//     service may process the dictated audio (Chrome sends it to Google), which the
//     button's tooltip says.

/** localStorage key of the visitor's voice settings. */
const STORAGE_KEY = "careroute.voice.v1";

/** CSS class of runtime bubbles that only show progress, not replies. */
const STATUS_CLASS = "ns-turn-status";

/** How long a pause ends a dictated message, in milliseconds. */
const END_OF_MESSAGE_PAUSE_MS = 1800;

/** The voice's languages: recognition and speech use the same one. */
export const VOICE_LANGUAGES = [
  { code: "en-US", label: "English" },
  { code: "es-AR", label: "Español" },
];

/** Speech speeds, as SpeechSynthesisUtterance.rate values, in the order the button cycles. */
const SPEEDS = [
  { rate: 0.8, label: "Slow" },
  { rate: 0.95, label: "Normal" },
  { rate: 1.15, label: "Fast" },
];

/** Spoken numbers, in English and Spanish, for choosing an option by voice. */
const NUMBER_WORDS = {
  one: 1, first: 1, uno: 1, una: 1, primera: 1, primero: 1,
  two: 2, second: 2, to: 2, too: 2, dos: 2, segunda: 2, segundo: 2,
  three: 3, third: 3, tres: 3, tercera: 3, tercero: 3,
  four: 4, fourth: 4, for: 4, cuatro: 4, cuarta: 4, cuarto: 4,
  five: 5, fifth: 5, cinco: 5, quinta: 5, quinto: 5,
  six: 6, sixth: 6, seis: 6,
  seven: 7, siete: 7,
  eight: 8, ocho: 8,
  nine: 9, nueve: 9,
};

/** Words that answer a consent card. "Always" is left out on purpose. */
const ALLOW_WORDS = ["allow", "yes", "ok", "okay", "sure", "go ahead", "si", "sí", "permitir", "dale", "acepto"];
const DECLINE_WORDS = ["decline", "no", "don't", "do not", "rechazar", "cancelar"];

/** Words of the commands that work anytime. */
const REPEAT_WORDS = ["repeat", "say that again", "again", "repetir", "repeti", "repetí", "otra vez"];
const STOP_WORDS = ["stop listening", "stop", "dejar de escuchar", "basta", "para"];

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
 * @param {string} defaultLang - The language to use when none was saved.
 * @returns {{readAloud: boolean, handsFree: boolean, lang: string, speed: number}}
 */
function readSettings(defaultLang) {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    saved = {};
  }
  const lang = VOICE_LANGUAGES.some((language) => language.code === saved.lang) ? saved.lang : defaultLang;
  const speed = Number.isInteger(saved.speed) && SPEEDS[saved.speed] ? saved.speed : 1;
  return { readAloud: saved.readAloud === true, handsFree: saved.handsFree === true, lang, speed };
}

/**
 * Pick the supported voice language closest to the page's or the browser's language.
 *
 * @returns {string} A code from VOICE_LANGUAGES.
 */
function defaultLanguage() {
  const wanted = (navigator.language || document.documentElement.lang || "en").toLowerCase();
  return wanted.startsWith("es") ? "es-AR" : "en-US";
}

/**
 * Lowercase words without accents or punctuation, for matching what was said.
 *
 * @param {string} text
 * @returns {string}
 */
export function normalizeSpeech(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tell whether what was said is one of the given words or phrases, alone or nearly alone.
 *
 * @param {string} said - Normalized speech.
 * @param {string[]} phrases - Phrases to match.
 * @returns {boolean}
 */
function saysOneOf(said, phrases) {
  return phrases.some((phrase) => {
    const wanted = normalizeSpeech(phrase);
    return said === wanted || said === `${wanted} please` || said === `${wanted} por favor`;
  });
}

/**
 * Find which option of a list the visitor named: by number or by the option's words.
 *
 * @param {string} said - Normalized speech.
 * @param {string[]} titles - The options' titles, in order.
 * @returns {number} The option's index, or -1.
 */
export function matchChoice(said, titles) {
  const words = said.split(" ");
  // "two", "option two", "number 2", "la dos", "opcion 3".
  const filler = new Set(["option", "number", "the", "opcion", "numero", "la", "el", "choose", "elijo", "pick"]);
  const rest = words.filter((word) => !filler.has(word));
  if (rest.length === 1) {
    const number = /^\d+$/.test(rest[0]) ? Number(rest[0]) : NUMBER_WORDS[rest[0]];
    if (number >= 1 && number <= titles.length) {
      return number - 1;
    }
  }
  // The option's own words: the whole title, or the title inside what was said.
  const normalized = titles.map(normalizeSpeech);
  const exact = normalized.findIndex((title) => title && (said === title || said.includes(title)));
  if (exact >= 0) {
    return exact;
  }
  // Most of the title's words, when the recognizer dropped one.
  let best = -1;
  let bestScore = 0;
  normalized.forEach((title, index) => {
    const titleWords = title.split(" ").filter((word) => word.length > 2);
    if (!titleWords.length) {
      return;
    }
    const hits = titleWords.filter((word) => words.includes(word)).length / titleWords.length;
    if (hits > bestScore) {
      bestScore = hits;
      best = index;
    }
  });
  return bestScore >= 0.6 ? best : -1;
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
 * End a sentence with a full stop, so the next one is read as a new sentence.
 *
 * @param {string} text
 * @returns {string}
 */
function sentence(text) {
  const trimmed = text.trim();
  return !trimmed || /[.?!:]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Voice input and output on top of the runtime's chat.
 */
export class VoiceLayer {
  /**
   * @param {object} [options]
   * @param {string} [options.lang] - Voice language when the visitor saved none.
   * @param {boolean} [options.entry] - Add the "Use CareRoute by voice" entry button and Alt+V.
   * @param {string} [options.siteName] - The site's name, for the entry button and welcome.
   */
  constructor(options = {}) {
    this.options = options;
    this.siteName = options.siteName || "this site";
    this.settings = readSettings(options.lang || defaultLanguage());
    this.synth = window.speechSynthesis || null;
    this.Recognition = recognitionClass();
    /** @type {SpeechRecognition | null} The running recognition, while listening. */
    this.recognition = null;
    this.attached = false;
    this.elements = {};
    /** The last thing said, for "repeat". */
    this.lastSpoken = "";
    /** Utterances queued or playing; hands-free waits until there are none. */
    this.pendingSpeech = 0;
    this.relistenTimer = null;
  }

  /** True when this browser can read aloud. */
  get canSpeak() {
    return Boolean(this.synth && window.SpeechSynthesisUtterance);
  }

  /** True when this browser can take dictation. */
  get canListen() {
    return Boolean(this.Recognition);
  }

  /** True while the assistant is working on a turn. */
  get turnActive() {
    return this.elements.inputBar?.dataset.turnActive === "true";
  }

  /** True while a confirmation dialog is open: voice must not answer it. */
  get dialogOpen() {
    return Boolean(document.querySelector("dialog[open]"));
  }

  /**
   * Add the controls to the chat and start following replies, questions and dialogs.
   *
   * @returns {boolean} True once attached.
   */
  attach() {
    const input = document.querySelector("#ns-input");
    const messages = document.querySelector("#ns-msgs");
    const send = document.querySelector("#ns-send");
    if (this.attached || !input || !messages || !send) {
      return this.attached;
    }
    this.attached = true;
    this.elements = { input, messages, send, inputBar: input.closest(".ns-inputbar") };
    this.addControls(send);
    this.watchMessages(messages);
    this.watchDialogs();
    this.watchTurns();
    // CareRoute's own dialog sends its readable content; other dialogs are read from the page.
    window.addEventListener("careroute:dialog-opened", (event) => this.readDialog(event.detail));
    document.addEventListener("keydown", (event) => {
      // Escape stops the voice; the runtime's and the dialog's own Escape still work.
      if (event.key === "Escape") {
        this.stopSpeaking();
      }
      // Alt+V starts or ends voice mode from anywhere on the page.
      if (this.options.entry && event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        this.toggleVoiceMode();
      }
    });
    return true;
  }

  // ---------------------------------------------------------------- controls

  /**
   * Put the voice controls before the Send button.
   *
   * @param {HTMLButtonElement} send - The Send button.
   */
  addControls(send) {
    const group = document.createElement("div");
    group.className = "voice-controls";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Voice");
    if (this.canListen) {
      this.elements.listen = VoiceLayer.button("🎤", "Speak", "Say your message instead of typing it. Your browser turns your voice into text, and may use its own online speech service to do so.");
      this.elements.listen.addEventListener("click", () => (this.recognition ? this.stopListening() : this.listen()));
      group.append(this.elements.listen);
    }
    if (this.canSpeak) {
      this.elements.read = VoiceLayer.button("🔊", "Read aloud", "Read the assistant's replies and questions aloud. Escape stops it.");
      this.elements.read.addEventListener("click", () => this.setReadAloud(!this.settings.readAloud, true));
      group.append(this.elements.read);
    }
    if (this.canListen && this.canSpeak) {
      this.elements.handsFree = VoiceLayer.button("🔁", "Hands-free", "After each reply, listen again by itself, so you never need to press a button. Say “stop listening” to end it.");
      this.elements.handsFree.addEventListener("click", () => this.setHandsFree(!this.settings.handsFree, true));
      group.append(this.elements.handsFree);
    }
    if (group.childElementCount) {
      group.append(this.languageSelect());
      if (this.canSpeak) {
        this.elements.speed = VoiceLayer.button("⏩", "", "Change how fast the voice speaks.");
        this.elements.speed.addEventListener("click", () => this.cycleSpeed());
        group.append(this.elements.speed);
      }
      send.before(group);
    }
    this.refreshControls();
    if (this.options.entry) {
      this.addEntryButton();
    }
  }

  /**
   * The voice-language picker.
   *
   * @returns {HTMLLabelElement}
   */
  languageSelect() {
    const label = document.createElement("label");
    label.className = "voice-language";
    const text = document.createElement("span");
    text.className = "voice-label";
    text.textContent = "Voice language";
    const select = document.createElement("select");
    for (const language of VOICE_LANGUAGES) {
      const option = document.createElement("option");
      option.value = language.code;
      option.textContent = language.label;
      option.lang = language.code;
      select.append(option);
    }
    select.value = this.settings.lang;
    select.addEventListener("change", () => {
      this.settings.lang = select.value;
      this.save();
      this.say(select.value.startsWith("es") ? "Voy a escuchar y hablar en español." : "I will listen and speak in English.", { interrupt: true });
    });
    label.append(text, select);
    return label;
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

  /** Show each setting on its control. */
  refreshControls() {
    this.elements.read?.setAttribute("aria-pressed", String(this.settings.readAloud));
    this.elements.handsFree?.setAttribute("aria-pressed", String(this.settings.handsFree));
    if (this.elements.speed) {
      this.elements.speed.querySelector(".voice-label").textContent = `Speed: ${SPEEDS[this.settings.speed].label}`;
    }
    if (this.elements.entry) {
      const on = this.settings.readAloud && this.settings.handsFree;
      this.elements.entry.setAttribute("aria-pressed", String(on));
      this.elements.entry.textContent = on
        ? `Voice mode is on. Press Enter or Alt+V to turn it off.`
        : `Use ${this.siteName} by voice: press Enter, or Alt+V anytime.`;
    }
  }

  /** Remember the settings in this browser. */
  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // The settings last for this visit.
    }
    this.refreshControls();
  }

  /**
   * Turn reading aloud on or off.
   *
   * @param {boolean} on
   * @param {boolean} [tell] - Say the change out loud.
   */
  setReadAloud(on, tell = false) {
    this.settings.readAloud = on;
    if (!on) {
      // Hands-free without a voice would listen without telling the visitor anything.
      this.settings.handsFree = false;
      this.stopSpeaking();
    }
    this.save();
    if (on && tell) {
      this.say(this.t("Reading aloud is on. Press Escape to stop me talking.", "La lectura en voz alta está activada. Escape me hace callar."), { interrupt: true });
    }
  }

  /**
   * Turn hands-free listening on or off. It needs reading aloud, so it turns that on.
   *
   * @param {boolean} on
   * @param {boolean} [tell] - Say the change out loud, then start listening.
   */
  setHandsFree(on, tell = false) {
    this.settings.handsFree = on;
    if (on) {
      this.settings.readAloud = true;
    } else {
      this.stopListening();
    }
    this.save();
    if (tell) {
      this.say(
        on
          ? this.t("Hands-free is on. After each answer I will listen again. Say stop listening to end it.", "Manos libres activado. Después de cada respuesta vuelvo a escuchar. Decí basta para terminar.")
          : this.t("Hands-free is off.", "Manos libres desactivado."),
        { interrupt: true },
      );
    }
    this.scheduleRelisten();
  }

  /** Move to the next speech speed and let the visitor hear it. */
  cycleSpeed() {
    this.settings.speed = (this.settings.speed + 1) % SPEEDS.length;
    this.save();
    this.say(this.t(`This is the ${SPEEDS[this.settings.speed].label.toLowerCase()} speed.`, "Así suena esta velocidad."), { interrupt: true });
  }

  /**
   * Pick the English or the Spanish wording for the current voice language.
   *
   * @param {string} english
   * @param {string} spanish
   * @returns {string}
   */
  t(english, spanish) {
    return this.settings.lang.startsWith("es") ? spanish : english;
  }

  // ---------------------------------------------------------------- voice mode

  /**
   * Put a button first on the page, so a keyboard or screen reader user reaches it
   * before anything else. It is visible only while it has focus, like a skip link.
   */
  addEntryButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "voice-entry";
    button.addEventListener("click", () => this.toggleVoiceMode());
    this.elements.entry = button;
    document.body.prepend(button);
    this.refreshControls();
  }

  /** Turn voice mode (reading aloud and hands-free) on or off. */
  toggleVoiceMode() {
    if (this.settings.readAloud && this.settings.handsFree) {
      this.setHandsFree(false);
      this.setReadAloud(false);
      this.elements.entry?.focus();
      return;
    }
    this.settings.readAloud = true;
    this.settings.handsFree = this.canListen;
    this.save();
    this.welcome();
  }

  /**
   * Explain voice mode and where the conversation is, then start listening.
   */
  welcome() {
    const last = [...this.elements.messages.querySelectorAll(".ns-msg.bot")].filter((node) => VoiceLayer.isReply(node) && !node.querySelector(".ns-widget")).pop();
    const parts = [
      this.t(
        `Voice mode is on. I will read everything ${this.siteName} says, and listen after each answer. Say what you need in your own words. When I read a list, say the number you want. Say repeat to hear something again, and stop listening to end. Escape stops me talking. Confirmations that book or order something are never answered by voice: press Tab to reach their buttons.`,
        `Modo voz activado. Voy a leer todo lo que diga ${this.siteName} y escuchar después de cada respuesta. Decí lo que necesitás con tus palabras. Cuando lea una lista, decí el número que querés. Decí repetir para volver a escuchar, y basta para terminar. Escape me hace callar. Las confirmaciones de reservas o pedidos nunca se responden por voz: con Tab llegás a sus botones.`,
      ),
    ];
    if (last) {
      parts.push(this.t("The assistant last said:", "Lo último que dijo el asistente:"), sentence(speakableText(last)));
    }
    this.elements.input.focus();
    this.say(parts.join(" "), { interrupt: true });
    // Read a question that is already waiting, such as a choice list.
    this.readPendingQuestion();
    this.scheduleRelisten();
  }

  // ---------------------------------------------------------------- listening

  /**
   * Listen for one message. Short pauses do not end it; a longer one does. A command or
   * an answer to the question on screen is acted on; anything else is sent to the chat.
   */
  listen() {
    if (!this.canListen || this.recognition || this.dialogOpen) {
      return;
    }
    clearTimeout(this.relistenTimer);
    // The assistant's voice would otherwise be heard and written down.
    this.stopSpeaking();
    const { input } = this.elements;
    const recognition = new this.Recognition();
    recognition.lang = this.settings.lang;
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;
    const before = input.value.trim();
    let finalText = "";
    let interimText = "";
    let pauseTimer = null;
    const heard = () => [finalText, interimText].join(" ").replace(/\s+/g, " ").trim();
    recognition.onresult = (event) => {
      interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) {
          finalText = `${finalText} ${result[0].transcript}`;
        } else {
          interimText = `${interimText} ${result[0].transcript}`;
        }
      }
      input.value = [before, heard()].filter(Boolean).join(" ");
      // A longer pause ends the message; each new word restarts the wait.
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => recognition.stop(), END_OF_MESSAGE_PAUSE_MS);
    };
    recognition.onerror = (event) => {
      // "no-speech" and "aborted" are normal ends; others are worth telling.
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.setHandsFree(false);
        this.announce(this.t("The microphone is blocked. Allow it in your browser's address bar, or type your message.", "El micrófono está bloqueado. Permitilo en la barra de direcciones del navegador, o escribí tu mensaje."));
      } else if (event.error === "network") {
        this.announce(this.t("Voice typing needs an internet connection. You can type your message instead.", "El dictado necesita conexión a internet. Podés escribir tu mensaje."));
      }
    };
    recognition.onend = () => {
      clearTimeout(pauseTimer);
      this.recognition = null;
      this.setListening(false);
      const said = heard();
      if (said) {
        input.value = before;
        this.handleSpeech(said, before);
      } else {
        // Nothing was said: listen again later if hands-free is on.
        this.scheduleRelisten(4000);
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

  /**
   * Act on what was said: a command, an answer to the question on screen, or a message.
   *
   * @param {string} said - What the recognizer heard.
   * @param {string} before - What was already typed in the chat box.
   */
  handleSpeech(said, before) {
    const normalized = normalizeSpeech(said);
    if (saysOneOf(normalized, STOP_WORDS)) {
      this.setHandsFree(false, true);
      return;
    }
    if (saysOneOf(normalized, REPEAT_WORDS)) {
      this.say(this.lastSpoken || this.t("There is nothing to repeat yet.", "Todavía no hay nada para repetir."), { interrupt: true });
      this.scheduleRelisten();
      return;
    }
    if (this.pendingConsent() && /\b(always|siempre)\b/.test(normalized)) {
      // "Always allow" is a lasting permission: it takes a press, not a word.
      this.say(this.t('Voice can allow this site only once. To always allow it, press Tab to reach "Always allow". Or say "allow".', 'Por voz solo se permite una vez. Para permitirlo siempre, con Tab llegás a "Always allow". O decí "permitir".'), { interrupt: true });
      return;
    }
    if (this.answerQuestion(normalized)) {
      return;
    }
    const { input, send } = this.elements;
    input.value = [before, said].filter(Boolean).join(" ");
    input.focus();
    if (!send.disabled) {
      send.click();
    }
  }

  /**
   * Answer the question waiting on screen, if what was said answers it.
   *
   * @param {string} said - Normalized speech.
   * @returns {boolean} True when it was an answer.
   */
  answerQuestion(said) {
    const card = this.pendingConsent();
    if (card) {
      const buttons = [...card.querySelectorAll(".ns-consent-actions button")];
      const allow = buttons.find((button) => /^allow$/i.test(button.textContent.trim()) || /allow once/i.test(button.textContent));
      const decline = buttons.find((button) => /decline|deny/i.test(button.textContent));
      if (allow && saysOneOf(said, ALLOW_WORDS)) {
        this.say(this.t("Allowed, this once.", "Permitido, por esta vez."), { interrupt: true });
        allow.click();
        return true;
      }
      if (decline && saysOneOf(said, DECLINE_WORDS)) {
        this.say(this.t("Declined.", "Rechazado."), { interrupt: true });
        decline.click();
        return true;
      }
    }
    const choices = this.pendingChoices();
    if (choices.length) {
      const titles = choices.map((button) => button.querySelector(".ns-w-ctitle")?.textContent || button.textContent);
      const index = matchChoice(said, titles);
      if (index >= 0) {
        this.say(this.t(`You chose: ${titles[index]}.`, `Elegiste: ${titles[index]}.`), { interrupt: true });
        choices[index].click();
        return true;
      }
    }
    return false;
  }

  /** Stop dictation early; what was heard so far is still used. */
  stopListening() {
    clearTimeout(this.relistenTimer);
    this.recognition?.stop();
  }

  /**
   * Show whether the microphone is on.
   *
   * @param {boolean} listening
   */
  setListening(listening) {
    const button = this.elements.listen;
    if (!button) {
      return;
    }
    button.classList.toggle("listening", listening);
    button.setAttribute("aria-pressed", String(listening));
    button.querySelector(".voice-label").textContent = listening ? this.t("Listening… tap to stop", "Escuchando… tocá para terminar") : "Speak";
  }

  /**
   * In hands-free mode, open the microphone again once the assistant has finished its
   * turn and its voice has gone quiet, unless a confirmation dialog is open.
   *
   * @param {number} [delay] - Milliseconds to wait first.
   */
  scheduleRelisten(delay = 500) {
    clearTimeout(this.relistenTimer);
    if (!this.settings.handsFree) {
      return;
    }
    this.relistenTimer = setTimeout(() => {
      if (!this.settings.handsFree || this.recognition) {
        return;
      }
      if (this.turnActive || this.pendingSpeech > 0 || this.synth?.speaking || this.dialogOpen) {
        // Not yet: check again shortly.
        this.scheduleRelisten(700);
        return;
      }
      this.listen();
    }, delay);
  }

  // ---------------------------------------------------------------- reading

  /**
   * Read each new reply, choice list and consent card once it is drawn. The runtime first
   * adds an element, then fills it in the same task, so it is read on the next frame.
   *
   * @param {HTMLElement} messages - #ns-msgs.
   */
  watchMessages(messages) {
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) {
            continue;
          }
          if (VoiceLayer.isReply(node) && !node.querySelector(".ns-widget")) {
            requestAnimationFrame(() => this.settings.readAloud && this.say(sentence(speakableText(node))));
          } else if (node.classList.contains("ns-consent")) {
            requestAnimationFrame(() => this.readConsentCard(node));
          }
          const widgets = node.classList.contains("ns-widget") ? [node] : [...node.querySelectorAll(".ns-widget")];
          for (const widget of widgets) {
            requestAnimationFrame(() => this.readWidget(widget));
          }
        }
      }
    }).observe(messages, { childList: true, subtree: true });
  }

  /** Listen again after each turn, once the turn's last words have been read. */
  watchTurns() {
    const bar = this.elements.inputBar;
    if (!bar) {
      return;
    }
    new MutationObserver(() => {
      if (!this.turnActive) {
        this.scheduleRelisten(800);
      } else {
        // The visitor's message was sent: stop a microphone that is still open.
        clearTimeout(this.relistenTimer);
      }
    }).observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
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
            this.stopListening();
            requestAnimationFrame(() => this.readPageDialog(node));
          }
        }
      }
      // A dialog closed: hands-free may listen again.
      if (!this.dialogOpen) {
        this.scheduleRelisten(800);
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
    const ask = choices.length ? ` ${this.t("Press Tab to reach the buttons:", "Con Tab llegás a los botones:")} ${choices.join(", ")}.` : "";
    this.say(`${sentence(speakableText(dialog))}${ask}`, { interrupt: true });
  }

  /**
   * Tell whether an added chat node is a reply worth reading: a bot bubble that is not a
   * progress line or a consent card (cards are read on their own).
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
   * two choices. The visitor answers with a button, never by voice.
   *
   * @param {{dialog?: HTMLDialogElement, content: {title: string, sentence: string, details: object, confirm: string, decline: string}}} detail
   */
  readDialog(detail) {
    if (detail?.dialog) {
      // Keep the page-dialog watcher from reading it a second time.
      detail.dialog.dataset.voiceRead = "true";
    }
    this.stopListening();
    if (!this.settings.readAloud || !detail?.content) {
      return;
    }
    const { title, sentence: plain, details, confirm, decline } = detail.content;
    const facts = Object.entries(details || {}).map(([label, value]) => `${label}: ${value}.`);
    const how = this.t(
      `This needs your own press, not your voice. Press Tab to reach "${confirm}" to go ahead, or "${decline}".`,
      `Esto se confirma con una tecla, no con la voz. Con Tab llegás a "${confirm}" para seguir, o a "${decline}".`,
    );
    this.say([sentence(title), sentence(plain), ...facts, how].join(" "), { interrupt: true });
  }

  /**
   * Read a consent card: which site the assistant wants to contact and how to answer.
   *
   * @param {HTMLElement} card
   */
  readConsentCard(card) {
    if (!this.settings.readAloud || !card.isConnected || card.dataset.voiceRead) {
      return;
    }
    card.dataset.voiceRead = "true";
    const how = this.canListen
      ? this.t('Say "allow" to let it ask, this once, or "decline". You can also press the buttons.', 'Decí "permitir" para dejarlo consultar, por esta vez, o "rechazar". También podés tocar los botones.')
      : this.t("Press Tab to reach Allow, Always allow or Decline.", "Con Tab llegás a Allow, Always allow o Decline.");
    this.say(`${sentence(speakableText(card))} ${how}`, { interrupt: true });
  }

  /**
   * Read a chat form or choice list: its title, its description and each option with
   * its number, so the visitor can answer by saying the number.
   *
   * @param {HTMLElement} widget
   */
  readWidget(widget) {
    if (!this.settings.readAloud || !widget.isConnected || widget.dataset.voiceRead) {
      return;
    }
    widget.dataset.voiceRead = "true";
    const title = widget.querySelector(".ns-w-head")?.textContent || "";
    const description = widget.querySelector(".ns-w-desc")?.textContent || "";
    const choices = [...widget.querySelectorAll(".ns-w-choice")];
    const parts = [sentence(title), sentence(description)];
    if (choices.length) {
      choices.forEach((choice, index) => {
        const name = choice.querySelector(".ns-w-ctitle")?.textContent || "";
        const extra = [choice.querySelector(".ns-w-csub")?.textContent, choice.querySelector(".ns-w-cmeta")?.textContent].filter(Boolean).join(", ");
        parts.push(sentence(`${this.t("Option", "Opción")} ${index + 1}: ${name}${extra ? `, ${extra}` : ""}`));
      });
      parts.push(this.canListen ? this.t("Say the number you want.", "Decí el número que querés.") : this.t("Press Tab to reach the options.", "Con Tab llegás a las opciones."));
    } else {
      // A form: name its fields; the visitor fills it in with the keyboard or by typing.
      const fields = [...widget.querySelectorAll(".ns-w-label")].map((label) => label.textContent.replace(/\s*\*$/, ""));
      if (fields.length) {
        parts.push(this.t(`It asks for: ${fields.join(", ")}. Press Tab to fill it in.`, `Pide: ${fields.join(", ")}. Con Tab lo completás.`));
      }
    }
    this.say(parts.filter(Boolean).join(" "));
  }

  /** Read the newest unanswered question again, if there is one. */
  readPendingQuestion() {
    const card = this.pendingConsent();
    if (card) {
      delete card.dataset.voiceRead;
      this.readConsentCard(card);
      return;
    }
    const widget = this.pendingChoices()[0]?.closest(".ns-widget");
    if (widget) {
      delete widget.dataset.voiceRead;
      this.readWidget(widget);
    }
  }

  /**
   * The newest consent card that still waits for an answer.
   *
   * @returns {HTMLElement | null}
   */
  pendingConsent() {
    const cards = [...this.elements.messages.querySelectorAll(".ns-consent")];
    const card = cards.pop();
    return card && card.querySelector(".ns-consent-actions button:not(:disabled)") ? card : null;
  }

  /**
   * The options of the newest choice list that can still be chosen.
   *
   * @returns {HTMLButtonElement[]}
   */
  pendingChoices() {
    const widgets = [...this.elements.messages.querySelectorAll(".ns-widget")].filter((widget) => widget.querySelector(".ns-w-choice"));
    const widget = widgets.pop();
    return widget ? [...widget.querySelectorAll(".ns-w-choice:not(:disabled)")] : [];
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
      this.stopSpeaking();
    }
    this.lastSpoken = text;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.settings.lang;
    utterance.rate = SPEEDS[this.settings.speed].rate;
    this.pendingSpeech += 1;
    const done = () => {
      this.pendingSpeech = Math.max(0, this.pendingSpeech - 1);
      if (this.pendingSpeech === 0) {
        this.scheduleRelisten(400);
      }
    };
    utterance.onend = done;
    utterance.onerror = done;
    this.synth.speak(utterance);
  }

  /** Stop talking now and drop what was queued. */
  stopSpeaking() {
    this.pendingSpeech = 0;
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
