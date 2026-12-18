/**
 * The rides service's route helpers, from the shared agent kit.
 */
import "server-only";
import { createRouteHelpers } from "@careroute/agent-kit/http";

export const { json, parseBody, parseQuery, guarded } = createRouteHelpers({ serviceName: "Riverbend Rides" });
