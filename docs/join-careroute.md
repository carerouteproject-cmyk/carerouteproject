# Let your bookings work with CareRoute

Any [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) site can fill a role
in CareRoute with no change: visitors connect it under **Services**. Two public addresses
let CareRoute do more with a booking made on your site:

- show **Verified**, because it checked your signature;
- notice that **you moved the booking**, and offer to move the visitor's ride or delivery;
- open **your own page** to move a booking, where the visitor confirms it.

It is a small protocol, `careroute-bookings/v1`. Any other agentic site may use it too.

## 1. Describe it

`GET /.well-known/careroute-bookings.json`, with `Access-Control-Allow-Origin: *`:

```json
{
  "protocol": "careroute-bookings/v1",
  "status": "/api/bookings/status",
  "change": "/change",
  "publicKey": { "kty": "EC", "crv": "P-256", "x": "…", "y": "…" }
}
```

`status` and `change` must be on your own origin. `publicKey` checks your receipts; without
one, everything works except the Verified mark.

## 2. Say when a booking is

`GET <status>?input={"code":"CL-7KQ2M9"}`, with `Access-Control-Allow-Origin: *`:

```json
{
  "ok": true,
  "booking": {
    "code": "CL-7KQ2M9",
    "kind": "appointment",
    "startsAt": "2026-12-29T19:00:00.000Z",
    "endsAt": "2026-12-29T19:30:00.000Z",
    "timeZone": "America/New_York"
  },
  "receipt": "<JWS>"
}
```

- `kind` is `appointment`, `ride`, `delivery` or `pickup`.
- The code is what gives access, so make it random, and never answer with a name, a phone or
  an address.
- `receipt` is a compact JWS, `ES256`, whose claims are `iss` (your origin), `iat`,
  `protocol`, `code`, `kind`, `startsAt` and `endsAt`, equal to the booking's.
- For an unknown code answer `{"ok": false, "reason": "…"}`.

## 3. Let the visitor move it

CareRoute opens `<change>#code=…` in a window, with the time that now fits: `date`, `time`
and `timeMeans` (`arrive-by` or `pickup`) for a ride, `date` and `deliveryWindow` for a
delivery. It is in the fragment, so your server's logs never see it. Show the booking as it
is and as it would be, and move it only when the visitor confirms.

## Code to start from

Everything is Apache-2.0:

| What | Where |
| --- | --- |
| Signing, description and status answers | `packages/agent-kit/src/bookings.ts` |
| The page that moves a booking | `packages/agent-kit/src/change-booking.tsx` |
| A new signing key | `node scripts/make-receipt-key.mjs` |
| The check CareRoute runs on a receipt | `apps/careroute/public/js/errand-watch.js` (`isGenuine`) |
| A whole site that does all of it | `apps/clinic` |
| Voice for any site on the runtime | `packages/a11y/browser/careroute-a11y.js` |
