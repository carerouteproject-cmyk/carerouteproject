/**
 * Next.js configuration for the CareRoute coordinator.
 *
 * CareRoute keeps no server-side data: the care profile, the errand plan and the list of
 * connected services live in the visitor's browser. Next.js serves the pages and the
 * agent files, with the shared agent headers (CORS on public agent files, the sandbox
 * worker's CSP).
 */
import { existsSync } from "node:fs";
import type { NextConfig } from "next";
import { agentFileHeaders } from "@careroute/agent-kit/next";

const nextConfig: NextConfig = {
  // Do not tell visitors which framework and version runs here.
  poweredByHeader: false,
  // Workspace packages are published as TypeScript source.
  transpilePackages: ["@careroute/agent-kit", "@careroute/db", "@careroute/domain"],
  // CareRoute used to have a separate panel at /app; old links land on the single page.
  async redirects() {
    return [{ source: "/app", destination: "/", permanent: true }];
  },
  // On a build that pays for the model, the manifest that says so takes the place of the
  // committed one (scripts/sync-runtime.mjs writes it when FUNDED_MODEL_KEY is set).
  async rewrites() {
    const funded = existsSync("public/agent-manifest.funded.json");
    return { beforeFiles: funded ? [{ source: "/agent-manifest.json", destination: "/agent-manifest.funded.json" }] : [], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      ...agentFileHeaders({ networkName: "careroute_coordinator" }),
      // The voice kit is shared with the community: any agentic site may import it from
      // here (a cross-origin module needs CORS). It is static and reads nothing.
      { source: "/a11y/:file*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      // The care passport (public/passport/) is a second agent network the Riverbend sites
      // call: other sites must read its agent files. Its answers still need the visitor's
      // yes in CareRoute's own window.
      { source: "/passport/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },
};

export default nextConfig;
