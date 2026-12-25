/**
 * Every table of every service. drizzle-kit reads this file to generate migrations, and
 * it only sees top-level exports, so each service's tables are re-exported flat.
 */
export * from "./clinic";
export * from "./transport";
export * from "./pharmacy";
export * from "./guard";
