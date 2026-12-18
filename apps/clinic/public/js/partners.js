// The partner sites allowed to make writes on this site through its bridge, as exact
// origins with the port. Never "*" for a write.
//
// Local development uses separate *.localhost host names, so each site keeps its own
// saved AI key (see "Two linked sites" in the skill's linking.md).
// Before deploying, add each production origin, such as "https://careroute.vercel.app".

export const WRITE_CALLERS = [
  "http://careroute.localhost:3000",
];

/** Reads that return only what the public page shows may be shared with every site. */
export const EVERY_SITE = ["*"];
