/**
 * HTTP headers every CareRoute site sends: security headers for every page, and the ones
 * its agent files need.
 *
 * Follows "Static hosting" in the agentify-website skill's bundle_and_hosting.md and the
 * conformance checks M2 (manifest.cors) and N2 (network.cors):
 * - the public agent files carry `Access-Control-Allow-Origin: *`, so other agent sites
 *   and the judges' checker can read them from another origin;
 * - the runtime's sandbox worker gets a locked-down Content-Security-Policy;
 * - nothing under a bridge/ folder blocks framing, because calling sites load
 *   bridge/action-bridge.html in a hidden frame. Every other page refuses to be framed by
 *   another site, so no site can cover a booking form and steal a click.
 *
 * Business API routes deliberately get no CORS header: only this site's own pages, its
 * bridge frame and its booking window (all on this origin) call them.
 */

import { existsSync } from "node:fs";

/** One entry of Next.js `headers()`. */
interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

/** Options for {@link agentFileHeaders}. */
export interface AgentHeaderOptions {
  /** The network name, which is also the network file's base name. */
  networkName: string;
  /** The protocol name from the runtime README, used in the .well-known files. */
  protocolName?: string;
}

const ALLOW_ANY_ORIGIN = [{ key: "Access-Control-Allow-Origin", value: "*" }];

/** The sandbox worker runs model-written code, so it may do nothing but compute. */
const SANDBOX_WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

/**
 * The page's Content-Security-Policy.
 *
 * What it stops: scripts and plugins from other sites, a changed base URL, forms sent
 * elsewhere, and images from other sites, which injected text could use to carry data out.
 * What it must allow: requests and frames to any https site, since the visitor chooses the
 * AI provider and which agentic sites to connect. Inline scripts are allowed because
 * Next.js writes them into pages it builds ahead of time, where no nonce is possible.
 *
 * @param framing - Whether other sites may show the page in a frame (bridge pages only).
 */
function pagePolicy(framing: "own-site" | "any-site"): string {
  // Outside Vercel the linked sites run on http://*.localhost, and next dev needs eval
  // and a web socket.
  const local = process.env.VERCEL ? "" : " http://localhost:* http://*.localhost:* ws://localhost:* ws://*.localhost:*";
  const devEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${devEval}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https:${local}`,
    `frame-src 'self' https:${local}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(framing === "own-site" ? ["frame-ancestors 'self'"] : []),
  ].join("; ");
}

/** Every path except the bridge folders, which other sites load in a hidden frame. */
const NOT_A_BRIDGE = "/((?!bridge/|passport/bridge/).*)";

/** The security headers of every response. Later rules replace a header of the same name. */
function securityHeaders(): HeaderRule[] {
  return [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: pagePolicy("any-site") },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // The voice layer uses the microphone; nothing uses the rest.
        { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=()" },
      ],
    },
    {
      source: NOT_A_BRIDGE,
      headers: [
        { key: "Content-Security-Policy", value: pagePolicy("own-site") },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ],
    },
  ];
}

/**
 * Build the header rules for a site: its security headers, then its agent files'.
 *
 * @param options - The network name and, optionally, the protocol name.
 * @returns Rules to return from `headers()` in next.config.ts.
 */
export function agentFileHeaders({ networkName, protocolName = "nsdeploy" }: AgentHeaderOptions): HeaderRule[] {
  const publicAgentFiles = [
    "/agent-manifest.json",
    `/${networkName}.network.json`,
    "/links.json",
    "/agent-mcp.json",
    `/.well-known/${protocolName}.json`,
    `/.well-known/${protocolName}-agent.json`,
  ];
  return [
    ...securityHeaders(),
    ...publicAgentFiles.map((source) => ({ source, headers: ALLOW_ANY_ORIGIN })),
    {
      source: "/runtime/sandbox-worker.js",
      headers: [{ key: "Content-Security-Policy", value: SANDBOX_WORKER_CSP }],
    },
  ];
}

/**
 * On a build that pays for its visitors' model, serve the manifest that says so in place
 * of the committed one. scripts/sync-runtime.mjs writes it when FUNDED_MODEL_KEY is set.
 *
 * @returns Rules to return from `rewrites()` in next.config.ts.
 */
export function fundedManifestRewrites() {
  const funded = existsSync("public/agent-manifest.funded.json");
  return {
    beforeFiles: funded ? [{ source: "/agent-manifest.json", destination: "/agent-manifest.funded.json" }] : [],
    afterFiles: [],
    fallback: [],
  };
}
