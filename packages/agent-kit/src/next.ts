/**
 * HTTP headers every CareRoute site sends for its agent files.
 *
 * Follows "Static hosting" in the agentify-website skill's bundle_and_hosting.md and the
 * conformance checks M2 (manifest.cors) and N2 (network.cors):
 * - the public agent files carry `Access-Control-Allow-Origin: *`, so other agent sites
 *   and the judges' checker can read them from another origin;
 * - the runtime's sandbox worker gets a locked-down Content-Security-Policy;
 * - nothing under /bridge/ blocks framing, because calling sites load
 *   bridge/action-bridge.html in a hidden frame.
 *
 * Business API routes deliberately get no CORS header: only this site's own pages, its
 * bridge frame and its booking window (all on this origin) call them.
 */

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
 * Build the header rules for a site's agent files.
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
    ...publicAgentFiles.map((source) => ({ source, headers: ALLOW_ANY_ORIGIN })),
    {
      source: "/runtime/sandbox-worker.js",
      headers: [{ key: "Content-Security-Policy", value: SANDBOX_WORKER_CSP }],
    },
  ];
}
