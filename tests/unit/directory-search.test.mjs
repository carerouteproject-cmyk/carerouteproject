/** Tests of the search in Cognizant's public list of agentic websites. */
import { describe, expect, it } from "vitest";
import { parseList, rank } from "../../apps/careroute/public/js/directory-search.js";

const LIST = `# Agentic Websites
| URL | Name | Description | DevPost Team | Agent URL |
|---|---|---|---|---|
|https://recalls.example/|Recall Desk| Checks medicine recalls. See [the notes](https://x.example).| - | [Link](https://recalls.example/a.network.json) |
| https://vans.example/ |Van Desk|Rides for wheelchair users.|Team|[Link](https://vans.example/b.network.json)|
|javascript:alert(1)|Bad|Medicine|x|y|
|http://plain.example/|Not secure|Medicine|x|y|`;

describe("the public list", () => {
  it("reads the https rows and drops the links' markup", () => {
    const sites = parseList(LIST);
    expect(sites.map((site) => site.name)).toEqual(["Recall Desk", "Van Desk"]);
    expect(sites[0].description).toBe("Checks medicine recalls. See the notes.");
  });

  it("finds sites by what they do, and nothing for small words", () => {
    const sites = parseList(LIST);
    expect(rank(sites, "a wheelchair ride")[0].name).toBe("Van Desk");
    expect(rank(sites, "vans")[0].name).toBe("Van Desk");
    expect(rank(sites, "the and of")).toEqual([]);
  });
});
