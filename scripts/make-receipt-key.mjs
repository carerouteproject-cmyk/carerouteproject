#!/usr/bin/env node
// Prints a new private key for signing booking receipts (RECEIPT_PRIVATE_JWK), as one line
// of JSON. Each partner site needs its own. For local work:
//   node scripts/make-receipt-key.mjs --local
// adds one to each partner site's git-ignored .env.local that has none.

import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import path from "node:path";
import { ROOT } from "./agent-sites.mjs";

/** A new P-256 private key in JWK form, on one line. */
export function newReceiptKey() {
  return JSON.stringify(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }));
}

if (process.argv[1] && path.basename(process.argv[1]) === "make-receipt-key.mjs") {
  if (process.argv.includes("--local")) {
    for (const app of ["clinic", "transport", "pharmacy"]) {
      const file = path.join(ROOT, "apps", app, ".env.local");
      if (!existsSync(file) || !readFileSync(file, "utf8").includes("RECEIPT_PRIVATE_JWK=")) {
        appendFileSync(file, `\nRECEIPT_PRIVATE_JWK='${newReceiptKey()}'\n`);
        console.log(`added a receipt key to apps/${app}/.env.local`);
      }
    }
  } else {
    console.log(newReceiptKey());
  }
}
