/**
 * Next.js configuration for the rides site.
 *
 * The agent headers (CORS on the public agent files, the sandbox worker's CSP, and no
 * frame blocking on bridge/) come from the shared agent kit, so every CareRoute site
 * serves its agent files the same way.
 */
import type { NextConfig } from "next";
import { agentFileHeaders, fundedManifestRewrites } from "@careroute/agent-kit/next";

const nextConfig: NextConfig = {
  // Do not tell visitors which framework and version runs here.
  poweredByHeader: false,
  // Workspace packages are published as TypeScript source.
  transpilePackages: ["@careroute/agent-kit", "@careroute/db", "@careroute/domain"],
  rewrites: async () => fundedManifestRewrites(),
  async headers() {
    return [
      ...agentFileHeaders({ networkName: "riverbend_rides" }),
      // The hostile test service (public/security-test/), a security demo CareRoute can
      // connect as "Other service": other sites must be able to read its agent files.
      { source: "/security-test/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },
};

export default nextConfig;
