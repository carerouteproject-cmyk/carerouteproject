// The "about you" question after CareRoute's greeting.
//
// A visitor whose profile is empty can fill in "About me" right away, in the panel's own
// drawer, or leave it for later. Either way the chat stays open: sending a message simply
// puts the question away. "Maybe later" is remembered, so nobody is asked twice; the
// About me button is always there.
//
// The card uses the runtime's choice-list classes, so it looks like the assistant's other
// questions and voice mode reads it and accepts "one" or "two".

/** Remembers in this browser that the visitor chose "Maybe later". */
const LATER_KEY = "careroute.about-you.v1";

/** The event ProfileCard.tsx sends when the visitor saves the form. */
const SAVED_EVENT = "careroute:profile-saved";

/** What CareRoute says after each answer. */
const REPLIES = {
  filling: "Great. Fill in what you like and press Save. You can also just tell me here.",
  saved: "Thank you, I'll plan with that in mind. What do you need today?",
  later: "No problem. You can do it anytime from the About me button. What do you need today?",
};

/** Asks the question once and follows the visitor's answer. */
export class AboutYou {
  /**
   * @param {HTMLElement} root - #agent-app, with the chat already in it.
   * @param {import("./careroute-page.js").CarePage} page - The page object.
   */
  constructor(root, page) {
    this.messages = root.querySelector("#ns-msgs");
    this.input = root.querySelector("#ns-input");
    this.page = page;
    this.card = null;
  }

  /** Show the question, unless the profile has something, the visitor said "later" or they are already talking. */
  ask() {
    if (!this.messages || !this.isEmpty() || AboutYou.saidLater() || this.messages.querySelector(".ns-msg.user")) {
      return;
    }
    this.card = AboutYou.buildCard({
      "fill-in": () => this.fillIn(),
      later: () => this.later(),
    });
    this.messages.append(this.card);
    // A phone's chat is short: start at the question, not at the greeting.
    this.messages.scrollTop += this.card.getBoundingClientRect().top - this.messages.getBoundingClientRect().top - 12;
    // The visitor started talking, or filled in the profile another way: no need to ask.
    new MutationObserver((_, observer) => {
      if (!this.card) {
        observer.disconnect();
      } else if (this.messages.querySelector(".ns-msg.user")) {
        this.putAway();
      }
    }).observe(this.messages, { childList: true });
    this.page.subscribe(() => !this.isEmpty() && this.putAway());
  }

  /** Whether the visitor has told nothing about themselves yet. */
  isEmpty() {
    const { zone, language, needs } = this.page.getSnapshot().profile;
    return !zone && !language && !needs.length;
  }

  /** Open "About me" with the keyboard on its first field, and wait for Save. */
  fillIn() {
    this.putAway();
    this.say(REPLIES.filling);
    const button = document.querySelector("#open-about-me");
    if (button?.getAttribute("aria-expanded") === "false") {
      button.click();
    }
    // The drawer draws the form, and moves the focus to itself, on the next frames.
    setTimeout(() => document.querySelector("#profile-zone")?.focus(), 120);
    window.addEventListener(
      SAVED_EVENT,
      () => {
        if (button?.getAttribute("aria-expanded") === "true") {
          button.click();
        }
        this.say(this.isEmpty() ? REPLIES.later : REPLIES.saved);
        this.input?.focus();
      },
      { once: true },
    );
  }

  /** Leave it for another day. */
  later() {
    this.putAway();
    try {
      localStorage.setItem(LATER_KEY, "later");
    } catch {
      // It is asked again on the next visit.
    }
    this.say(REPLIES.later);
    this.input?.focus();
  }

  /** Remove the question. */
  putAway() {
    this.card?.remove();
    this.card = null;
  }

  /**
   * Add one of CareRoute's own lines to the chat. Voice mode reads it like any reply.
   *
   * @param {string} text
   */
  say(text) {
    const bubble = document.createElement("div");
    bubble.className = "ns-msg bot";
    bubble.textContent = text;
    this.messages.append(bubble);
    this.messages.scrollTop = this.messages.scrollHeight;
  }

  /** @returns {boolean} True when the visitor chose "Maybe later" in this browser. */
  static saidLater() {
    try {
      return localStorage.getItem(LATER_KEY) !== null;
    } catch {
      return false;
    }
  }

  /**
   * Build the question with its two answers.
   *
   * @param {{"fill-in": () => void, later: () => void}} answers - What each answer does.
   * @returns {HTMLElement}
   */
  static buildCard(answers) {
    const card = document.createElement("div");
    card.className = "ns-widget about-you";
    card.setAttribute("role", "group");
    card.setAttribute("aria-labelledby", "about-you-title");
    // Fixed text only: nothing here comes from the visitor or a site.
    card.innerHTML = `
      <div class="ns-w-head" id="about-you-title">First, tell me a little about you?</div>
      <div class="ns-w-desc">Your area, your language and what helps you, such as a wheelchair. It stays in this browser.</div>
      <div class="ns-w-choices">
        <button type="button" class="ns-w-choice" data-answer="fill-in"><span class="ns-w-ctitle">Fill in About me</span></button>
        <button type="button" class="ns-w-choice" data-answer="later"><span class="ns-w-ctitle">Maybe later</span></button>
      </div>`;
    for (const button of card.querySelectorAll("button")) {
      button.addEventListener("click", answers[button.dataset.answer]);
    }
    return card;
  }
}
