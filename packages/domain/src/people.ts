/**
 * Rules for the personal details a visitor types on a site's own form.
 *
 * These details are typed only on each site's own page (or its own booking window),
 * never through an agent, so they never reach a partner site or a model request.
 */
import { refuse, type Refusal } from "./result";

/** Longest name a form accepts. */
export const NAME_MAX_LENGTH = 80;

/** Longest phone number a form accepts, including spaces and symbols. */
export const PHONE_MAX_LENGTH = 24;

/**
 * Normalize and check a person's full name.
 *
 * @param raw - The name as typed.
 * @param person - Who the name belongs to, for the message, such as "patient" or "passenger".
 * @returns The trimmed name, or a refusal.
 */
export function checkFullName(raw: string, person = "patient"): { ok: true; value: string } | Refusal {
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length === 0) {
    return refuse(`Please enter the ${person}'s full name.`, "fullName");
  }
  if (value.length > NAME_MAX_LENGTH) {
    return refuse(`The name can have at most ${NAME_MAX_LENGTH} characters.`, "fullName");
  }
  return { ok: true, value };
}

/**
 * Normalize and check a phone number.
 *
 * Accepts digits with spaces, dashes, dots, parentheses and a leading "+".
 *
 * @param raw - The phone number as typed.
 * @returns The trimmed number, or a refusal.
 */
export function checkPhone(raw: string): { ok: true; value: string } | Refusal {
  const value = raw.trim();
  if (value.length > PHONE_MAX_LENGTH) {
    return refuse(`The phone number can have at most ${PHONE_MAX_LENGTH} characters.`, "phone");
  }
  if (!/^\+?[\d\s().-]+$/.test(value)) {
    return refuse("The phone number can only have digits, spaces, dashes, dots, parentheses and a leading +.", "phone");
  }
  const digits = value.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return refuse("The phone number needs between 7 and 15 digits.", "phone");
  }
  return { ok: true, value };
}
