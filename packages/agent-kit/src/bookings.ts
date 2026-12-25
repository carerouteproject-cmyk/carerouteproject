/**
 * What a site says about one booking to whoever holds its code: when it is now, signed.
 *
 * Protocol careroute-bookings/v1. A site publishes /.well-known/careroute-bookings.json
 * with its public key and two addresses: `status`, a public read that takes a booking code
 * and answers with the booking's current time and a signed receipt, and `change`, the
 * site's own page where the visitor can move the booking. Any business can add it.
 *
 * The code gives access: it is random, only the visitor gets it, and the answer holds
 * times and nothing personal. The receipt is a JWS (ES256), so anyone can check later that
 * this site wrote it and that nobody changed a character.
 */
import { createPrivateKey, createPublicKey, sign, type KeyObject } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

/** The protocol's name, in the published file and in every receipt. */
export const BOOKINGS_PROTOCOL = "careroute-bookings/v1";

/** The demo city's time zone (SERVICE_TIME_ZONE in @careroute/domain): the visitor reads times in it. */
const SERVICE_TIME_ZONE = "America/New_York";

/** The kinds of booking CareRoute can plan around. */
export type BookingKind = "appointment" | "ride" | "delivery" | "pickup";

/** A booking's public facts: no name, phone or address. */
export interface BookingFacts {
  code: string;
  kind: BookingKind;
  /** When the visitor must be there or be ready: the start, the pickup, the window's start. */
  startsAt: Date;
  /** When it is over: the end, the arrival, the window's end. */
  endsAt: Date;
}

/** Input of a status read. */
export const bookingStatusSchema = z.object({ code: z.string().regex(/^[A-Z]{2}-[A-Z0-9]{6}$/, "not a booking code") });

/** Any site may read these: they answer only to someone who has the code. */
const PUBLIC_HEADERS = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };

/** The site's signing key, or null when none is configured: receipts are then unsigned. */
function signingKey(): KeyObject | null {
  const jwk = process.env.RECEIPT_PRIVATE_JWK;
  if (!jwk) {
    return null;
  }
  try {
    return createPrivateKey({ key: JSON.parse(jwk), format: "jwk" });
  } catch {
    console.error("RECEIPT_PRIVATE_JWK is not a private key in JWK form, so receipts are not signed.");
    return null;
  }
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Sign a booking's facts.
 *
 * @param issuer - The site's origin.
 * @param facts - The booking.
 * @returns A compact JWS, or null without a key.
 */
export function signReceipt(issuer: string, facts: BookingFacts): string | null {
  const key = signingKey();
  if (!key) {
    return null;
  }
  const { code, kind, startsAt, endsAt } = facts;
  const body = `${encode({ alg: "ES256", typ: "JWT" })}.${encode({
    iss: issuer,
    iat: Math.floor(Date.now() / 1000),
    protocol: BOOKINGS_PROTOCOL,
    code,
    kind,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  })}`;
  return `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

/** This site's own origin, as the visitor's browser sees it. */
function originOf(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return `${protocol}://${host}`;
}

/**
 * Answer GET /.well-known/careroute-bookings.json.
 */
export function bookingsDescription(): NextResponse {
  const key = signingKey();
  return NextResponse.json(
    {
      protocol: BOOKINGS_PROTOCOL,
      status: "/api/bookings/status",
      change: "/change",
      publicKey: key ? createPublicKey(key).export({ format: "jwk" }) : null,
    },
    { headers: PUBLIC_HEADERS },
  );
}

/**
 * Answer a status read.
 *
 * @param request - The incoming request.
 * @param facts - The booking, or null when no booking has the code.
 */
export function bookingStatus(request: Request, facts: BookingFacts | null): NextResponse {
  if (!facts) {
    return NextResponse.json({ ok: false, reason: "No booking has that code.", field: "code" }, { headers: PUBLIC_HEADERS });
  }
  return NextResponse.json(
    {
      ok: true,
      booking: { code: facts.code, kind: facts.kind, startsAt: facts.startsAt.toISOString(), endsAt: facts.endsAt.toISOString(), timeZone: SERVICE_TIME_ZONE },
      receipt: signReceipt(originOf(request), facts),
    },
    { headers: PUBLIC_HEADERS },
  );
}
