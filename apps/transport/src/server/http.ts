/**
 * The rides service's route helpers, from the shared agent kit.
 */
import "server-only";
import { createRouteHelpers } from "@careroute/agent-kit/http";
import { countInWindow } from "@careroute/db";

export const { json, parseBody, parseQuery, guarded } = createRouteHelpers({
  serviceName: "Riverbend Rides",
  countWrite: (address, seconds) => countInWindow("rides-writes", address, seconds),
});
