/**
 * The shape every site operation returns.
 *
 * The Cognizant runtime reports a thrown error to the agent as outcome "unknown"
 * ("it may have happened, do not retry"). So business rules never throw to refuse
 * input: they return `{ ok: false, reason, field }` and change nothing.
 */

/** A refusal: nothing changed, and `reason` tells the visitor why. */
export interface Refusal {
  ok: false;
  /** One plain sentence the agent can read back to the visitor. */
  reason: string;
  /** The input field that caused the refusal, when there is one. */
  field?: string;
}

/** A success, carrying the operation's data. */
export type Success<T> = { ok: true } & T;

/** Either a success with data or a refusal. */
export type Result<T> = Success<T> | Refusal;

/**
 * Build a refusal.
 *
 * @param reason - One plain sentence for the visitor.
 * @param field - The offending input field, if any.
 */
export function refuse(reason: string, field?: string): Refusal {
  return field === undefined ? { ok: false, reason } : { ok: false, reason, field };
}

/**
 * Build a success.
 *
 * @param data - The data the operation returns.
 */
export function succeed<T extends object>(data: T): Success<T> {
  return { ok: true, ...data };
}

/** Narrow a result to a refusal. */
export function isRefusal<T>(result: Result<T>): result is Refusal {
  return result.ok === false;
}
