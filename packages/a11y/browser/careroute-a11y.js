// CareRoute accessibility layer: voice input and output for the Cognizant runtime's chat.
//
// It is copied into each app's public/a11y/ folder by scripts/sync-runtime.mjs. Any page
// that runs Cognizant's agent runtime can use it, CareRoute's or anyone else's:
//   <script type="module">
//     import { attachVoice } from "https://careroute-tau.vercel.app/a11y/careroute-a11y.js";
//     attachVoice({ entry: true, siteName: "My site" });
//   </script>
// attachVoice() can run before or after the runtime boots: it waits until the chat
// (#ns-input, #ns-msgs, #ns-send) exists, then adds voice controls to its input bar:
//   - "Speak": dictate a message. It keeps listening through short pauses and sends what
//     was heard after a longer one, so the visitor sees it in the chat as well;
//   - "Read aloud": read replies, choice lists, consent cards and confirmation dialogs;
//   - "Hands-free": after each reply is read, the microphone opens again by itself;
//   - the voice itself (the most natural one the browser has is picked first) and its speed.
//
// Voice mode (reading aloud plus hands-free) is turned on and off by:
//   - any element with a data-voice-toggle attribute, which the page puts first in its
//     navigation so a keyboard or screen reader user meets it first;
//   - with { entry: true } and no such element, a skip-link style button first in <body>;
//   - with { entry: true }, Alt+V anywhere on the page.
// Browsers do not let a page talk before the visitor presses a key or clicks, so one of
// these is how a blind visitor starts; screen readers read the rest of the page already.
//
// What the visitor can say while a question is on screen:
//   - a choice list: its number ("two", "option 2") or the option's words;
//   - a consent card: "allow" / "yes" (allow once) or "decline" / "no";
//   - anytime: "repeat" (say the last thing again) and "stop listening".
//
// Rules it keeps:
//   - Written chat always works. Each control is shown only where the browser supports it.
//   - The visitor chooses by voice, but confirms with a key. When a booking, order or
//     cancellation dialog opens, it is read in full, the microphone stays off, and focus
//     moves to the confirm button: Enter confirms, Escape cancels. A misheard word can
//     pick the wrong option, which the dialog then reads back, but it can never book.
//   - A consent card only lets the assistant ask a site a question, so voice may answer
//     it, once; "Always allow" is a lasting permission and takes a press.
//   - Nothing leaves the page here: no request of our own. The browser's own speech
//     service may process the dictated audio (Chrome sends it to Google), which the
//     button's tooltip says.

/** localStorage key of the visitor's voice settings. */
const STORAGE_KEY = "careroute.voice.v1";

/** CSS class of runtime bubbles that only show progress, not replies. */
const STATUS_CLASS = "ns-turn-status";

/** How long a pause ends a dictated message, in milliseconds. */
const END_OF_MESSAGE_PAUSE_MS = 2200;

/** Speech speeds, as SpeechSynthesisUtterance.rate values, in the order the button cycles. */
const SPEEDS = [
  { rate: 0.8, label: "Slow" },
  { rate: 0.95, label: "Normal" },
  { rate: 1.15, label: "Fast" },
];

/** Spoken numbers, for choosing an option by voice. "to", "too" and "for" are what the
 * recognizer often writes for a lone "two" or "four". */
const NUMBER_WORDS = {
  one: 1, first: 1, won: 1,
  two: 2, second: 2, to: 2, too: 2,
  three: 3, third: 3,
  four: 4, fourth: 4, for: 4,
  five: 5, fifth: 5,
  six: 6, sixth: 6,
  seven: 7, seventh: 7,
  eight: 8, eighth: 8,
  nine: 9, ninth: 9,
};

/** Words that answer a consent card. "Always" is left out on purpose. */
const ALLOW_WORDS = ["allow", "yes", "ok", "okay", "sure", "go ahead", "allow it"];
const DECLINE_WORDS = ["decline", "no", "don't", "do not", "no thanks", "deny"];

/** Words of the commands that work anytime. */
const REPEAT_WORDS = ["repeat", "say that again", "again", "repeat that"];
const STOP_WORDS = ["stop listening", "stop", "voice off", "turn off voice"];
const OPTIONS_WORDS = ["options", "the options", "repeat the options", "read the options", "what are the options", "what are my options", "say the options again", "choices", "repeat the choices"];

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
 * @returns {{readAloud: boolean, handsFree: boolean, speed: number, voice: string}}
 */
function readSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    saved = {};
  }
  const speed = Number.isInteger(saved.speed) && SPEEDS[saved.speed] ? saved.speed : 1;
  const voice = typeof saved.voice === "string" ? saved.voice : "";
  return { readAloud: saved.readAloud === true, handsFree: saved.handsFree === true, speed, voice };
}

/**
 * Score how natural a speech voice sounds, from what its name says. Browsers ship both
 * neural voices (Edge's "Natural" Microsoft voices, Chrome's online Google voices, Apple's
 * enhanced ones) and older, robotic ones; the robotic one is often the default.
 *
 * @param {SpeechSynthesisVoice} voice
 * @returns {number} Higher is more natural.
 */
export function voiceScore(voice) {
  const name = voice.name;
  let score = 0;
  if (/natural|neural/i.test(name)) score += 100;
  if (/premium|enhanced/i.test(name)) score += 80;
  if (/^Google/i.test(name)) score += 60;
  if (/online/i.test(name)) score += 30;
  if (/^(Samantha|Ava|Allison|Susan|Zoe|Evan|Nathan)\b/i.test(name)) score += 50;
  // The old desktop voices Windows and Chrome fall back to.
  if (/\b(David|Zira|Mark|Hazel|George)\b/.test(name) && !/natural|online/i.test(name)) score -= 40;
  if (voice.lang === "en-US") score += 10;
  if (!voice.localService) score += 5;
  return score;
}

/** The two voices the visitor chooses between. */
export const VOICE_KINDS = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
];

/** Voice names that tell a voice's gender. Browsers do not say it any other way. */
const FEMALE_NAMES = /\b(female|woman|aria|jenny|ava|emma|michelle|ana|samantha|allison|susan|zoe|zira|hazel|libby|sonia|natasha|karen|moira|tessa|victoria|nicky)\b|^Google US English$/i;
const MALE_NAMES = /\b(male|man|guy|andrew|brian|christopher|eric|roger|steffan|davis|tony|jason|evan|nathan|tom|alex|daniel|aaron|fred|david|mark|george|ryan|thomas|liam)\b/i;

/**
 * Tell a voice's gender from its name.
 *
 * @param {SpeechSynthesisVoice} voice
 * @returns {"female" | "male" | null}
 */
export function voiceKind(voice) {
  // "Female" is tested first: "Google UK English Female" also contains "male".
  if (FEMALE_NAMES.test(voice.name)) return "female";
  if (MALE_NAMES.test(voice.name)) return "male";
  return null;
}

/**
 * The most natural voice of one gender: US English first, then other English. The old
 * robotic voices are used only when the browser has nothing better of that gender.
 *
 * @param {SpeechSynthesisVoice[]} voices - English voices.
 * @param {"female" | "male"} kind
 * @returns {SpeechSynthesisVoice | null}
 */
export function bestVoice(voices, kind) {
  const ofKind = voices.filter((voice) => voiceKind(voice) === kind);
  const rank = (voice) => voiceScore(voice) + (voiceScore(voice) > 0 && voice.lang === "en-US" ? 1000 : 0);
  return ofKind.sort((a, b) => rank(b) - rank(a))[0] || null;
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
    return said === wanted || said === `${wanted} please`;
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
  // "two", "option two", "number 2", "the second one".
  const filler = new Set(["option", "number", "the", "one", "choose", "pick", "please", "i'll", "take"]);
  const rest = words.filter((word) => !filler.has(word));
  if (rest.length === 1) {
    const number = /^\d+$/.test(rest[0]) ? Number(rest[0]) : NUMBER_WORDS[rest[0]];
    if (number >= 1 && number <= titles.length) {
      return number - 1;
    }
  }
  // A lone "one" was dropped as filler above: it still means the first option.
  if (!rest.length && words.includes("one")) {
    return titles.length ? 0 : -1;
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
  const trimmed = (text || "").trim();
  return !trimmed || /[.?!:]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * A web address as a name worth hearing: "riverbend-clinic.vercel.app" is read as
 * "riverbend clinic", not letter by letter with its dots.
 *
 * @param {string} origin - A host or URL.
 * @returns {string}
 */
export function spokenSite(origin) {
  const host = origin.replace(/^[a-z]+:\/\//i, "").split(/[/:]/)[0].replace(/^www\./i, "");
  return host.split(".")[0].replace(/[-_]+/g, " ").trim() || host;
}

/**
 * Voice input and output on top of the runtime's chat.
 */
export class VoiceLayer {
  /**
   * @param {object} [options]
   * @param {string} [options.lang] - BCP 47 language of speech; defaults to US English.
   * @param {boolean} [options.entry] - Add Alt+V, and an entry button when the page has
   *   no [data-voice-toggle] of its own.
   * @param {string} [options.siteName] - The site's name, for the entry button and welcome.
   */
  constructor(options = {}) {
    this.options = options;
    this.lang = options.lang || "en-US";
    this.siteName = options.siteName || "this site";
    this.settings = readSettings();
    this.synth = window.speechSynthesis || null;
    this.Recognition = recognitionClass();
    /** @type {SpeechRecognition | null} The running recognition, while listening. */
    this.recognition = null;
    this.attached = false;
    /** Windows this page opened: only they may ask to be read aloud. */
    this.windows = new WeakSet();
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

  /**
   * True while voice mode is on. Reading aloud is what makes it voice mode; hands-free
   * listening joins it where the microphone works, and a blocked microphone does not
   * turn voice mode off.
   */
  get voiceMode() {
    return this.settings.readAloud;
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
   * Listen for voice-mode toggles and Alt+V. These work before the chat exists, so a
   * visitor who presses them early is not ignored: voice mode starts once it is ready.
   */
  listenForToggles() {
    // One listener for every [data-voice-toggle], including ones a framework re-renders.
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("[data-voice-toggle]")) {
        this.toggleVoiceMode();
      }
    });
    if (!this.options.entry) {
      return;
    }
    // The first Tab of a visit always lands on the voice-mode button. Browsers otherwise
    // start from the last place clicked or the address's #fragment, which can be halfway
    // down the page, past the button a blind visitor needs first. A question that waits for
    // an answer (a dialog, or "Delete this chat?") keeps the keyboard.
    let firstTab = true;
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Tab" || !firstTab) {
          return;
        }
        firstTab = false;
        const typing = document.activeElement?.matches?.("input, textarea, select, [contenteditable='true'], dialog *, .chat-ask *");
        const toggle = document.querySelector("[data-voice-toggle]");
        if (!event.shiftKey && !typing && toggle && document.activeElement !== toggle) {
          event.preventDefault();
          toggle.focus();
        }
      },
      true,
    );
    // Capture on window, so a chat box or widget that stops the key event cannot hide it.
    // event.code names the physical key, whatever the keyboard layout or Alt's own output.
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === "KeyV") {
          event.preventDefault();
          event.stopPropagation();
          this.toggleVoiceMode();
        }
      },
      true,
    );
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
    // The page's own controls, such as the list of chats, ask to be read as they are used.
    window.addEventListener("careroute:say", (event) => {
      if (this.settings.readAloud) this.say(sentence(event.detail.text), { interrupt: true });
    });
    this.rememberWindows();
    // A service's booking window cannot speak by itself (it has had no key press yet),
    // so it asks this page to read it: see partner-window.js, protocol careroute-voice/v1.
    window.addEventListener("message", (event) => this.readFromWindow(event));
    // Escape stops the voice; the runtime's and the dialog's own Escape still work.
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.stopSpeaking();
      }
    });
    if (this.wantedVoiceMode) {
      // The visitor asked for voice mode before the chat was ready.
      this.wantedVoiceMode = false;
      this.toggleVoiceMode();
    }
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
    if (this.canSpeak) {
      this.elements.stop = VoiceLayer.button("⏹", "Stop", "Stop talking and listening now. Escape does the same.");
      this.elements.stop.addEventListener("click", () => this.stopAll());
      this.elements.repeat = VoiceLayer.button("↻", "Repeat", "Hear the options or the last answer again.");
      this.elements.repeat.addEventListener("click", () => this.repeat());
      group.append(this.elements.stop, this.elements.repeat);
      group.append(this.voiceSelect());
      this.elements.speed = VoiceLayer.button("⏩", "", "Change how fast the voice speaks.");
      this.elements.speed.addEventListener("click", () => this.cycleSpeed());
      group.append(this.elements.speed);
    }
    if (group.childElementCount) {
      send.before(group);
    }
    if (this.options.entry && !document.querySelector("[data-voice-toggle]")) {
      this.addEntryButton();
    }
    this.refreshControls();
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
    // A site can draw its own icon for each button.
    button.dataset.icon = icon;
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
    // The page's own voice-mode buttons only change state; their words are the page's.
    document.querySelectorAll("[data-voice-toggle]").forEach((toggle) => toggle.setAttribute("aria-pressed", String(this.voiceMode)));
    if (this.elements.entry) {
      this.elements.entry.textContent = this.voiceMode
        ? "Voice mode is on. Press Enter or Alt+V to turn it off."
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
      this.stopListening();
      this.stopSpeaking();
    }
    this.save();
    if (on && tell) {
      this.say("Reading aloud is on. Press Escape to stop me talking.", { interrupt: true });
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
      this.say(on ? "Hands-free is on. After each answer I will listen again. Say stop listening to end it." : "Hands-free is off.", { interrupt: true });
    }
    this.scheduleRelisten();
  }

  /**
   * The English voices this browser has, the most natural first.
   *
   * @returns {SpeechSynthesisVoice[]}
   */
  englishVoices() {
    return (this.synth?.getVoices() || [])
      .filter((voice) => /^en/i.test(voice.lang))
      .sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
  }

  /**
   * The voice to speak with: the most natural one of the gender the visitor chose
   * (female unless they chose male), or the most natural English voice of any kind.
   *
   * @returns {SpeechSynthesisVoice | null}
   */
  currentVoice() {
    const voices = this.englishVoices();
    const kind = this.settings.voice === "male" ? "male" : "female";
    return bestVoice(voices, kind) || voices[0] || null;
  }

  /**
   * The voice picker: Female or Male, each the most natural voice of that gender the
   * browser has. Browsers load their voices late, so the picker shows once they arrive,
   * and only when both genders are there.
   *
   * @returns {HTMLLabelElement}
   */
  voiceSelect() {
    const label = document.createElement("label");
    label.className = "voice-picker";
    const text = document.createElement("span");
    text.className = "voice-label";
    text.textContent = "Voice";
    const select = document.createElement("select");
    select.title = "Choose a female or a male voice to read aloud.";
    for (const kind of VOICE_KINDS) {
      const option = document.createElement("option");
      option.value = kind.value;
      option.textContent = kind.label;
      select.append(option);
    }
    const fill = () => {
      const voices = this.englishVoices();
      select.value = this.settings.voice === "male" ? "male" : "female";
      label.hidden = !(bestVoice(voices, "female") && bestVoice(voices, "male"));
    };
    fill();
    this.synth.addEventListener?.("voiceschanged", fill);
    select.addEventListener("change", () => {
      this.settings.voice = select.value;
      this.save();
      this.say("This is how I sound now.", { interrupt: true });
    });
    label.append(text, select);
    return label;
  }

  /** Move to the next speech speed and let the visitor hear it. */
  cycleSpeed() {
    this.settings.speed = (this.settings.speed + 1) % SPEEDS.length;
    this.save();
    this.say(`This is the ${SPEEDS[this.settings.speed].label.toLowerCase()} speed.`, { interrupt: true });
  }

  // ---------------------------------------------------------------- voice mode

  /**
   * A skip-link style button first in <body>, for pages without a [data-voice-toggle] of
   * their own. It is visible only while it has focus.
   */
  addEntryButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "voice-entry";
    button.setAttribute("data-voice-toggle", "");
    this.elements.entry = button;
    document.body.prepend(button);
  }

  /** Turn voice mode (reading aloud and hands-free) on or off. */
  toggleVoiceMode() {
    if (!this.attached) {
      // The chat is still loading: start voice mode as soon as it is there.
      this.wantedVoiceMode = !this.wantedVoiceMode;
      return;
    }
    if (this.voiceMode) {
      this.setHandsFree(false);
      this.setReadAloud(false);
      this.say("Voice mode is off.", { interrupt: true });
      VoiceLayer.toast("Voice mode is off. Press Alt+V or the Voice mode button to turn it on.");
      return;
    }
    this.settings.readAloud = true;
    this.settings.handsFree = this.canListen;
    this.save();
    VoiceLayer.toast("Voice mode is on: the assistant reads aloud and listens after each answer. Alt+V turns it off.");
    this.welcome();
  }

  /**
   * Show a short notice on screen, announced to screen readers too, so a sighted helper
   * also sees that voice mode changed.
   *
   * @param {string} message
   */
  static toast(message) {
    let toast = document.querySelector(".voice-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "voice-toast";
      toast.setAttribute("role", "status");
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(VoiceLayer.toastTimer);
    VoiceLayer.toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 5000);
  }

  /**
   * Explain voice mode and where the conversation is, then start listening.
   */
  welcome() {
    const last = [...this.elements.messages.querySelectorAll(".ns-msg.bot")]
      .filter((node) => VoiceLayer.isReply(node) && !node.querySelector(".ns-widget"))
      .pop();
    const parts = [
      `Voice mode is on. I will read everything ${this.siteName} says, and listen after each answer. Say what you need in your own words. When I read a list, say the number you want. Say repeat to hear something again, and stop listening to end. Escape stops me talking. Before anything is booked or ordered, I read it back and you press Enter to confirm, or Escape to cancel.`,
    ];
    if (last) {
      parts.push("The assistant last said:", sentence(speakableText(last)));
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
    this.held = false;
    if (!this.canListen || this.recognition || this.dialogOpen) {
      return;
    }
    clearTimeout(this.relistenTimer);
    // The assistant's voice would otherwise be heard and written down.
    this.stopSpeaking();
    const { input } = this.elements;
    const recognition = new this.Recognition();
    recognition.lang = this.lang;
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;
    const before = input.value.trim();
    // One entry per phrase the recognizer reports, kept by its index.
    const phrases = [];
    let pauseTimer = null;
    const heard = () => phrases.map((phrase) => phrase.text).join(" ").replace(/\s+/g, " ").trim();
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0].transcript.trim();
        const phrase = phrases[index] || (phrases[index] = { text: "", live: "" });
        if (result.isFinal) {
          phrase.text = VoiceLayer.keepWhatWasSaid(text, phrase.live);
        } else {
          phrase.live = text;
          phrase.text = text;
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
        this.announce("The microphone is blocked. Allow it in your browser's address bar, or type your message.");
      } else if (event.error === "network") {
        this.announce("Voice typing needs an internet connection. You can type your message instead.");
      }
    };
    recognition.onend = () => {
      clearTimeout(pauseTimer);
      this.recognition = null;
      this.setListening(false);
      // After Stop, what was being dictated is dropped, and nothing reopens the microphone.
      const said = this.held ? "" : heard();
      if (this.held) {
        input.value = before;
        return;
      }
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
    if (saysOneOf(normalized, REPEAT_WORDS) || saysOneOf(normalized, OPTIONS_WORDS)) {
      this.repeat();
      return;
    }
    if (this.pendingConsent() && /\balways\b/.test(normalized)) {
      // "Always allow" is a lasting permission: it takes a press, not a word.
      this.say('Voice can allow this site only once. To always allow it, press Tab to reach "Always allow". Or say "allow".', { interrupt: true });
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
        this.say("Allowed, this once.", { interrupt: true });
        allow.click();
        return true;
      }
      if (decline && saysOneOf(said, DECLINE_WORDS)) {
        this.say("Declined.", { interrupt: true });
        decline.click();
        return true;
      }
    }
    const choices = this.pendingChoices();
    if (choices.length) {
      const titles = choices.map((button) => button.querySelector(".ns-w-ctitle")?.textContent || button.textContent);
      const index = matchChoice(said, titles);
      if (index >= 0) {
        this.say(`You chose: ${titles[index]}.`, { interrupt: true });
        choices[index].click();
        return true;
      }
    }
    return false;
  }

  /**
   * Choose between the recognizer's final wording of a phrase and what it showed live.
   * Its final pass sometimes "tidies" a phrase and drops words, numbers most often
   * ("Monday at 10 with Dr. Sato" becoming "Monday with Dr. Sato"). When the final text
   * lost a number or a good part of the words heard live, keep the live text.
   *
   * @param {string} final - The final transcript.
   * @param {string} live - The last interim transcript of the same phrase.
   * @returns {string}
   */
  static keepWhatWasSaid(final, live) {
    if (!live) {
      return final;
    }
    const numbers = (text) => (text.match(/\d+/g) || []).length;
    const words = (text) => text.split(/\s+/).filter(Boolean).length;
    if (numbers(final) < numbers(live) || words(final) < words(live) * 0.8) {
      return live;
    }
    return final;
  }

  /**
   * Say again what is waiting for an answer (a list of options or a consent card), or,
   * when nothing is, the last thing said.
   */
  repeat() {
    if (this.pendingConsent() || this.pendingChoices().length) {
      this.stopSpeaking();
      this.readPendingQuestion(true);
    } else {
      this.say(this.lastSpoken || "There is nothing to repeat yet.", { interrupt: true });
    }
    this.scheduleRelisten();
  }

  /** Stop talking and listening now. Hands-free listens again after the next reply. */
  stopAll() {
    // Hold hands-free until the next reply, a Speak press or a change of voice mode.
    this.held = true;
    this.stopSpeaking();
    clearTimeout(this.relistenTimer);
    // Drop what was being dictated instead of sending it.
    if (this.recognition) {
      this.recognition.onresult = null;
      this.recognition.abort?.();
      this.recognition.stop();
    }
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
    button.querySelector(".voice-label").textContent = listening ? "Listening… tap to stop" : "Speak";
  }

  /**
   * In hands-free mode, open the microphone again once the assistant has finished its
   * turn and its voice has gone quiet, unless a confirmation dialog is open.
   *
   * @param {number} [delay] - Milliseconds to wait first.
   */
  scheduleRelisten(delay = 500) {
    clearTimeout(this.relistenTimer);
    if (!this.settings.handsFree || this.held) {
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
          // A conversation that came back from the last visit is not read again.
          if (!(node instanceof HTMLElement) || node.closest("[data-restored]")) {
            continue;
          }
          if (VoiceLayer.isReply(node) && !node.querySelector(".ns-widget")) {
            requestAnimationFrame(() => {
              this.held = false;
              if (this.settings.readAloud) this.say(sentence(speakableText(node)));
            });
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
    const buttons = [...dialog.querySelectorAll("button")].filter((button) => button.textContent.trim());
    const confirm = buttons[0];
    const how = confirm
      ? ` Press Enter for "${confirm.textContent.trim()}", or Escape to cancel.`
      : "";
    this.say(`${sentence(speakableText(dialog))}${how}`, { interrupt: true, onDone: () => this.focusConfirm(dialog, confirm) });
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
   * Read a confirmation dialog in full: the question, the plain sentence, the details and
   * how to answer. Then, in voice mode, focus its confirm button, so one Enter confirms.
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
    const { title, sentence: plain, details, confirm } = detail.content;
    const facts = Object.entries(details || {}).map(([label, value]) => `${label}: ${value}.`);
    const how = `To confirm, press Enter on "${confirm}". To cancel, press Escape.`;
    const confirmButton = [...(detail.dialog?.querySelectorAll("button") || [])].find((button) => button.textContent.trim() === confirm);
    this.say([sentence(title), sentence(plain), ...facts, how].join(" "), {
      interrupt: true,
      onDone: () => this.focusConfirm(detail.dialog, confirmButton),
    });
  }

  /** Remember the windows this page opens: only they may ask to be read aloud. */
  rememberWindows() {
    const open = window.open.bind(window);
    window.open = (...args) => {
      const opened = open(...args);
      if (opened) {
        this.windows.add(opened);
      }
      return opened;
    };
  }

  /**
   * Read aloud what a service's booking window asks, while reading aloud is on. Frames
   * inside this page are ignored (only a separate window can hold this page as its
   * opener and post here), only plain text is read, at most 1200 characters, and it
   * never answers anything: the visitor confirms in that window.
   *
   * @param {MessageEvent} event
   */
  readFromWindow(event) {
    const data = event.data;
    if (data?.protocol !== "careroute-voice/v1" || data.type !== "say" || typeof data.text !== "string") {
      return;
    }
    // Only windows this page opened. Any other window could make the trusted voice say
    // something false: the page that opened this one, or a frame inside it.
    if (!this.windows.has(event.source) || !/^https:\/\/|^http:\/\/localhost[:/]/.test(event.origin)) {
      return;
    }
    // While the window is open the microphone stays off: the visitor is typing there.
    this.stopListening();
    if (this.settings.readAloud) {
      this.say(data.text.slice(0, 1200), { interrupt: Boolean(data.interrupt) });
    }
  }

  /**
   * After a dialog was read in full, move focus to its confirm button, so Enter confirms.
   * Only in voice mode: a sighted visitor using the mouse keeps the dialog's own focus,
   * which starts on the heading so a stray Enter confirms nothing.
   *
   * @param {HTMLDialogElement | undefined} dialog
   * @param {HTMLButtonElement | undefined} button
   */
  focusConfirm(dialog, button) {
    if (this.voiceMode && dialog?.open && button?.isConnected) {
      button.focus();
    }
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
    this.held = false;
    // Read the question, the site by name and the request; the token estimate and the raw
    // web address are for the screen, not for listening.
    const title = speakableText(card.querySelector(".ns-consent-title") || card);
    const origin = (card.querySelector(".ns-consent-sub")?.textContent || "").split("·")[0].trim();
    const request = card.querySelector(".ns-consent-req")?.textContent.replace(/[“”"]/g, "").trim();
    const parts = [sentence(title)];
    if (origin) {
      parts.push(`The site is ${spokenSite(origin)}.`);
    }
    if (request) {
      parts.push(`It will ask: ${sentence(request)}`);
    }
    parts.push(
      this.canListen
        ? 'Say "allow" to let it ask, this once, or "decline". Or use the arrow keys and Enter.'
        : "Use the arrow keys to choose Allow, Always allow or Decline, and press Enter.",
    );
    this.say(parts.join(" "), { interrupt: true });
    this.focusGroup([...card.querySelectorAll(".ns-consent-actions button")]);
  }

  /**
   * In voice mode, put the keyboard on a group of answers (a list of options or a
   * consent card's buttons): focus goes to the first one, the arrow keys move between
   * them, and each is read when the keyboard reaches it. Tab still leaves the group, so
   * the visitor can always go back to the chat box and type instead.
   *
   * @param {HTMLButtonElement[]} buttons
   */
  focusGroup(buttons) {
    const live = buttons.filter((button) => !button.disabled);
    // Someone who is writing a message keeps the keyboard; Tab still reaches the card.
    const { input } = this.elements;
    const writing = document.activeElement === input && input.value.trim() !== "";
    if (!this.voiceMode || !live.length || writing) {
      return;
    }
    live.forEach((button, index) => {
      if (button.dataset.voiceGroup) {
        return;
      }
      button.dataset.voiceGroup = "true";
      button.addEventListener("keydown", (event) => {
        const steps = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        let next = null;
        if (event.key in steps) {
          next = live[(index + steps[event.key] + live.length) % live.length];
        } else if (event.key === "Home") {
          next = live[0];
        } else if (event.key === "End") {
          next = live[live.length - 1];
        }
        if (next) {
          event.preventDefault();
          next.focus();
        }
      });
      button.addEventListener("focus", () => {
        if (this.quietFocus || !this.voiceMode || button.disabled) {
          return;
        }
        const name = speakableText(button) || button.textContent.trim();
        this.say(`${live.length > 1 ? `${index + 1} of ${live.length}: ` : ""}${sentence(name)}`, { interrupt: true });
      });
    });
    // The first focus is silent: the list itself is being read out.
    this.quietFocus = true;
    live[0].focus();
    this.quietFocus = false;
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
        parts.push(sentence(`Option ${index + 1}: ${name}${extra ? `, ${extra}` : ""}`));
      });
      parts.push(this.canListen ? "Say the number you want, or use the arrow keys and Enter." : "Use the arrow keys to move between them, and Enter to choose.");
    } else {
      // A form: name its fields; the visitor fills it in with the keyboard or by typing.
      const fields = [...widget.querySelectorAll(".ns-w-label")].map((label) => label.textContent.replace(/\s*\*$/, ""));
      if (fields.length) {
        parts.push(`It asks for: ${fields.join(", ")}. Press Tab to fill it in.`);
      }
    }
    this.held = false;
    this.say(parts.filter(Boolean).join(" "));
    if (choices.length) {
      this.focusGroup(choices);
    }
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
   * @param {{interrupt?: boolean, onDone?: () => void}} [options]
   */
  say(text, options = {}) {
    if (!this.canSpeak || !text) {
      options.onDone?.();
      return;
    }
    if (options.interrupt) {
      this.stopSpeaking();
    }
    this.lastSpoken = text;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.lang;
    utterance.rate = SPEEDS[this.settings.speed].rate;
    const voice = this.currentVoice();
    if (voice) {
      utterance.voice = voice;
    }
    this.pendingSpeech += 1;
    let finished = false;
    const done = () => {
      if (finished) {
        return;
      }
      finished = true;
      this.pendingSpeech = Math.max(0, this.pendingSpeech - 1);
      options.onDone?.();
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
  layer.listenForToggles();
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
