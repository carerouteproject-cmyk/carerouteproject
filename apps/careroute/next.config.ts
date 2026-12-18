/**
 * Next.js configuration for the CareRoute coordinator.
 *
 * CareRoute keeps no server-side data: the care profile, the errand plan and the list of
 * connected services live in the visitor's browser. Next.js serves the pages and the
 * agent files, with the shared agent headers (CORS on public agent files, the sandbox
 * worker's CSP).
 */
import type { NextConfig } from "next";
import { agentFileHeaders } from "@careroute/agent-kit/next";

const nextConfig: NextConfig = {
  // Workspace packages are published as TypeScript source.
  transpilePackages: ["@careroute/agent-kit"],
  async headers() {
    return agentFileHeaders({ networkName: "careroute_coordinator" });
  },
};

export default nextConfig;
