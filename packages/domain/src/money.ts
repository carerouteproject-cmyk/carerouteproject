/**
 * Money helpers. Amounts are stored and passed as integer cents, and shown to the
 * model as the page shows them ("$24.50"), never as raw cents alone.
 */

/** An amount in both forms: what the visitor reads and what a later call passes back. */
export interface Amount {
  /** Integer cents, the form an action takes back (for example as `expectedFeeCents`). */
  cents: number;
  /** Display form, such as "$24.50". */
  label: string;
}

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/**
 * Describe an amount of cents in both forms.
 *
 * @param cents - Integer cents.
 */
export function describeAmount(cents: number): Amount {
  return { cents, label: USD.format(cents / 100) };
}
