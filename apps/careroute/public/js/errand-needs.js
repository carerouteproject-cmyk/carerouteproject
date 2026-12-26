// What the visitor asked for, so the page itself can say what is still not booked.
//
// The model once answered "Yes, book it" with "Locked in — now the delivery" and never
// booked the wheelchair van. An older visitor would have waited for a van that was not
// coming. So code reads the visitor's own request, keeps the parts it names, and crosses
// each one off only when a service's booking for it is in the plan. The model has no say.
//
// Pure functions, tested in tests/unit/errand-needs.test.mjs.

/** The parts of an errand CareRoute can book, and the words people use for them. */
const PARTS = [
  {
    role: "health_care",
    words: /\b(doctors?|appointments?|clinic|check-?ups?|visit|cardiolog\w*|ophthalmolog\w*|physiotherap\w*|physio|gp|specialist|dentist|(heart|eye) (doctor|specialist))\b/i,
  },
  { role: "transport", words: /\b(rides?|vans?|taxis?|cabs?|transport(ation)?|an? (\w+ ){0,2}car|car to|drivers?|pick me up|lift to)\b/i },
  {
    role: "pharmacy",
    words: /\b(pharmacy|medicines?|medications?|pills?|tablets?|prescriptions?|deliver(ed|y)?|eye drops|blood pressure monitor|monitor|paracetamol|ibuprofen)\b/i,
  },
];

/** Words of a request, not of a question about one. */
const ASKS = /\b(i need|needs?|i want|i'd like|i would like|book|order|get me|arrange|schedule|reserve|find me|please|can you|could you)\b/i;

/** Words that take a part back: "no van", "I don't need the delivery", "skip the ride". */
const TAKES_BACK = /\b(no|not|don't|do not|without|skip|forget|cancel|drop|leave out|instead of)\b/i;

/** Words for something the visitor already has: "I have an appointment on Tuesday". */
const HAS = /\b(already|i have|i've got|i’ve got|there is|there's)\b/i;

/** How long a request is remembered, in milliseconds. */
export const WANT_MS = 12 * 60 * 60_000;

/**
 * An appointment named only to say where a ride goes or when it leaves: "a van to my
 * cardiology appointment" asks for a van, not for an appointment.
 */
const AS_A_PLACE = /\b(to|for|from|after|before|at) (my|the|your|that|this|an?) (?:[\w'’]+ ){0,3}?(appointment|visit|check-?up|doctor|clinic|specialist|dentist)\b/gi;

/** The parts a text names. */
export function partsIn(text) {
  const plain = /\b(rides?|vans?|taxis?|cabs?|transport\w*|pick me up|car)\b/i.test(text) ? text.replace(AS_A_PLACE, " ") : text;
  return PARTS.filter(({ words }) => words.test(plain)).map(({ role }) => role);
}

/**
 * What one message of the visitor asks for, and what it takes back.
 *
 * @param {string} text
 * @returns {{add: string[], drop: string[], own: string[]}} `own`: named as something the
 *   visitor may already have ("my ride"), so it is not new when there is a booking for it.
 */
export function wantsIn(text) {
  const add = new Set();
  const drop = new Set();
  const own = new Set();
  // Whether the message is a request is decided for each sentence; what is taken back, for each clause.
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    const question = /\?\s*$/.test(sentence) && !/\b(can|could|would|will) you\b/i.test(sentence);
    const asks = ASKS.test(sentence) && !question && !/^\s*(is|are|was|did|when|what|which|how|where|who|why|does|do)\b/i.test(sentence);
    for (const clause of sentence.split(/,|;|\bbut\b|\band\b/i)) {
      const parts = partsIn(clause);
      if (TAKES_BACK.test(clause)) {
        parts.forEach((role) => (add.delete(role), drop.add(role)));
      } else if (asks && !HAS.test(clause)) {
        parts.forEach((role) => (drop.delete(role), add.add(role)));
        if (/\b(my|the|our|this|that)\b/i.test(clause)) parts.forEach((role) => own.add(role));
      }
    }
  }
  return { add: [...add], drop: [...drop], own: [...own] };
}

/** Whether a step is a booking a service confirmed that is still to come. */
const isBooked = (step, now) => Boolean((step.status === "booked" || step.status === "ordered") && step.code && (!step.over || step.over > now));

/**
 * The requests to remember after one more message.
 *
 * @param {Array<{role: string, askedAt: number}>} wants
 * @param {string} text - What the visitor said.
 * @param {object[]} plan
 * @param {number} [now]
 */
export function learnWants(wants, text, plan, now = Date.now()) {
  const { add, drop, own } = wantsIn(text);
  const fresh = wants.filter((want) => now - want.askedAt < WANT_MS && !drop.includes(want.role));
  for (const role of add) {
    const open = fresh.some((want) => want.role === role && !satisfied(want, plan, now));
    // Two or more parts at once is a new errand. One alone may be about the booking there is.
    if (open || ((add.length < 2 || own.includes(role)) && plan.some((step) => step.role === role && isBooked(step, now)))) {
      continue;
    }
    const index = fresh.findIndex((want) => want.role === role);
    if (index >= 0) fresh.splice(index, 1);
    fresh.push({ role, askedAt: now });
  }
  return fresh;
}

/** Whether a booking made after the request answers it. */
function satisfied(want, plan, now) {
  return plan.some((step) => step.role === want.role && isBooked(step, now) && (step.savedAt ?? 0) >= want.askedAt);
}

/**
 * The parts the visitor asked for that no service has booked.
 *
 * @param {Array<{role: string, askedAt: number}>} wants
 * @param {object[]} plan
 * @param {number} [now]
 * @returns {string[]} Their roles, in the order of a day: doctor, ride, pharmacy.
 */
export function missingParts(wants, plan, now = Date.now()) {
  const open = wants.filter((want) => now - want.askedAt < WANT_MS && !satisfied(want, plan, now)).map(({ role }) => role);
  return PARTS.map(({ role }) => role).filter((role) => open.includes(role));
}

/**
 * The parts the visitor's words did not ask for, once they asked for something: the model
 * adds a ride to an appointment by itself unless it is told.
 *
 * @param {Array<{role: string}>} wants
 * @param {Array<{role: string}>} plan
 * @returns {string[]} The parts' names, such as "Ride".
 */
export function notAskedFor(wants, plan) {
  const known = new Set([...wants, ...plan].map(({ role }) => role));
  return wants.length ? Object.keys(PART_WORDS).filter((role) => !known.has(role)).map((role) => PART_WORDS[role].name) : [];
}

/** Words that say a part is done: "is booked", "Locked in", "I've arranged". */
const DONE =
  /(^|[.!:✅—–-]\s*)((all|your|the) )?([\w'’]+ ){0,3}(booked|reserved|ordered|locked in|secured|all set)\b|^\W*(confirmed|scheduled|arranged)\b|\b(is|are|was|were|has been|have been|it's|it’s|you're|you’re|now|already)\s+(now |already |been |all )*(booked|reserved|ordered|confirmed|scheduled|arranged|secured|locked in|set|taken care of|sorted|good to go)\b|\b(i've|i’ve|i have|we've|we’ve|i|we)\s+(just |now |already )*(booked|reserved|ordered|scheduled|arranged|secured|locked in|placed)\b/i;

/** Words that say it is still to come, or did not happen: "once it is booked". */
const NOT_YET = /\b(when|once|before|until|if|want|would|will|can|could|should|not|nothing|no|never|yet|still|need|needs|to be)\b|n['’]t\b/i;

/** The sentences of a message. A dash starts a new one: "Locked in — now the delivery". */
const sentencesOf = (text) => text.split(/(?<=[.!?])\s+|\n+|\s+[—–]\s+/).filter(Boolean);

/** Whether one sentence says something is already done. */
export const saysDone = (sentence) => DONE.test(sentence) && !NOT_YET.test(sentence) && !/\?\s*$/.test(sentence);

/**
 * The parts a message calls done.
 *
 * @param {string} text - The assistant's message.
 * @returns {string[]}
 */
export function partsCalledDone(text) {
  return [...new Set(sentencesOf(text).filter(saysDone).flatMap(partsIn))];
}

/**
 * The parts to warn about after a message: asked for, not booked, and left behind. While
 * the assistant is still working on one part, only those it skipped count.
 *
 * @param {string} text - The assistant's message.
 * @param {string[]} missing - The parts asked for that no service has booked.
 * @param {string[]} booked - The parts a service booked.
 * @param {boolean} waiting - Whether a list, a card or a question waits for the visitor.
 * @returns {string[]}
 */
export function leftBehind(text, missing, booked, waiting) {
  const claimed = partsCalledDone(text);
  const order = PARTS.map(({ role }) => role);
  const talkedAbout = partsIn(text).filter((role) => !claimed.includes(role));
  const ongoing = waiting || /\?/.test(text);
  // How far the errand got: a missing part before this was skipped.
  const reached = Math.max(-1, ...[...booked, ...talkedAbout].map((role) => order.indexOf(role)));
  return missing.filter((role) => {
    if (claimed.includes(role)) return true;
    if (talkedAbout.includes(role)) return false;
    // Before the first booking nothing can have been skipped.
    if (!booked.length) return false;
    return ongoing || talkedAbout.length ? order.indexOf(role) < reached : true;
  });
}

/** What a part is called on the page, and the message its button sends. */
export const PART_WORDS = {
  health_care: { name: "Doctor visit", your: "Your doctor's appointment", book: "Find an appointment", ask: "Please find me the doctor's appointment I asked for." },
  transport: { name: "Ride", your: "Your ride", book: "Book the ride", ask: "Please book the ride I asked for." },
  pharmacy: { name: "Pharmacy order", your: "Your pharmacy order", book: "Order from the pharmacy", ask: "Please order what I asked for from the pharmacy." },
};
