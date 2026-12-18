/**
 * Reference codes for bookings, rides and pickups.
 *
 * A code is what an agent may pass back to the visitor. It never carries personal data.
 * The alphabet leaves out look-alike characters (0/O, 1/I/L) so a code is easy to read
 * aloud and to type, which matters for the voice interface.
 */

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Create a random reference code such as "CL-7KQ2M9".
 *
 * @param prefix - A short service prefix, such as "CL" for the clinic.
 * @param length - How many random characters to add.
 */
export function createReferenceCode(prefix: string, length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let body = "";
  for (const byte of bytes) {
    body += ALPHABET[byte % ALPHABET.length];
  }
  return `${prefix}-${body}`;
}
