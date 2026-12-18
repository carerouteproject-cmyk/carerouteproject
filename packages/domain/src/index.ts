/**
 * Public entry point of @careroute/domain: the pure rules every site shares.
 * Service-specific rules live in their own entry points (./clinic, ./transport, ./pharmacy).
 */
export * from "./result";
export * from "./dates";
export * from "./money";
export * from "./codes";
export * from "./people";
export * from "./city";
