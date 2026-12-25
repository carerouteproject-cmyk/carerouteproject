// The self-check of the /spec page: the seven points of "MVP Interoperability Checks" (§6
// of the Open Agentic Web spec), run in the visitor's browser with the same runtime
// functions the assistant uses, on CareRoute's own published files.
//
// The checks that need no other site run at once. The one that loads the clinic's network
// waits for the visitor's click, which is the approval the spec asks for.

import { SITE_URLS } from "./site-urls.js";

const SITE = new URL("../", import.meta.url).href;
const runtime = (file) => import(new URL(`runtime/${file}`, SITE).href);

/** Read one of CareRoute's published files, as another site would. */
async function published(file) {
  const response = await fetch(new URL(file, SITE), { cache: "no-store" });
  if (!response.ok) throw new Error(`${file} answered ${response.status}.`);
  return response.json();
}

/** CareRoute's manifest and network, compiled by the runtime. */
async function careroute() {
  const { AgentNetwork } = await runtime("kernel.js");
  const manifest = await published("agent-manifest.json");
  const entry = manifest.networks[0];
  return { manifest, network: new AgentNetwork(await published(entry.hocon), entry.name) };
}

const must = (condition, reason) => {
  if (!condition) throw new Error(reason);
};

/**
 * @typedef {object} Check
 * @property {string} id
 * @property {string} title - The spec's point, in short.
 * @property {boolean} [asks] - True when it contacts another site, so it waits for a click.
 * @property {() => Promise<string>} run - Returns what it saw; throws when it does not hold.
 */

/** @type {Check[]} */
export const CHECKS = [
  {
    id: "network",
    title: "A network of two agents and a manifest, on an ordinary web host",
    async run() {
      const { validateNetwork } = await runtime("kernel.js");
      const { network } = await careroute();
      const agents = network.config.tools.filter((tool) => tool.instructions).map((tool) => tool.name);
      must(agents.length >= 2, `Only ${agents.length} agent.`);
      must(validateNetwork(network).errors.length === 0, "The runtime finds errors in the network.");
      return `${agents.join(" and ")}, with no validation errors.`;
    },
  },
  {
    id: "router",
    title: "A published default model, and the visitor's own key",
    async run() {
      const { selectTopRouter } = await runtime("engine.js");
      const { manifest, network } = await careroute();
      const byDefault = selectTopRouter(manifest, "", "");
      const withKey = selectTopRouter(manifest, "", "a-key");
      must(byDefault.baseUrl && withKey.baseUrl, "The manifest names no router.");
      must(!withKey.publisherFunded, "A visitor's key would go to the router the site pays for.");
      return `${network.config.llm_config.model_name} by default${byDefault.publisherFunded ? ", paid for by this site" : ""}. With a key: ${new URL(withKey.baseUrl).host}.`;
    },
  },
  {
    id: "grounded",
    title: "Calls an internal agent and a registered site action",
    async run() {
      const { manifest, network } = await careroute();
      const front = network.getAgentSpec(network.findFrontMan());
      const inner = front.tools.filter((name) => typeof name === "string" && network.getAgentSpec(name)?.instructions);
      const actions = front.tools.filter((name) => name.startsWith?.("website_"));
      must(inner.length, "The front agent has no internal agent.");
      must(actions.every((name) => manifest.actions.agentTools.includes(name.slice(8))), "An action is not registered.");
      return `Internal agent: ${inner.join(", ")}. Site actions: ${actions.length}.`;
    },
  },
  {
    id: "peer",
    title: "After approval, loads a named network from a second origin and compiles it here",
    asks: true,
    async run() {
      const { AgentNetwork, validateNetwork } = await runtime("kernel.js");
      const { origin, network: url } = SITE_URLS.clinic;
      must(origin !== location.origin, "The clinic is on this origin.");
      const manifest = await (await fetch(`${origin}/agent-manifest.json`, { credentials: "omit" })).json();
      const entry = manifest.networks.find(({ name }) => url.endsWith(`/${name}`));
      must(entry, "The exact network is not published.");
      const network = new AgentNetwork(await (await fetch(new URL(entry.hocon, `${origin}/`), { credentials: "omit" })).json(), entry.name);
      must(validateNetwork(network).errors.length === 0, "The clinic's network has errors.");
      return `${entry.name} from ${new URL(origin).host}, ready to run in this browser.`;
    },
  },
  {
    id: "key",
    title: "The second site never gets the visitor's key and cannot change the model",
    async run() {
      const { selectPeerRouter } = await runtime("engine.js");
      const mine = { baseUrl: "https://my-provider.example/v1", mock: false, publisherFunded: false };
      // What the runtime runs a partner's network on: the caller's router, whatever the partner asks.
      const theirs = selectPeerRouter(mine, { llm_router: { base_url: "https://partner-model.example/v1" } });
      must(theirs.baseUrl === mine.baseUrl, "The partner's router was used.");
      return "A partner's network runs on the visitor's own choice, in this browser. The key goes only to that provider.";
    },
  },
  {
    id: "private",
    title: "Private context stays here unless a field is named",
    async run() {
      const { allowedDownstreamSly, filterSlyData } = await runtime("kernel.js");
      const { network } = await careroute();
      const secret = { zone: "Lakeshore", needs: "wheelchair" };
      for (const agent of network.config.tools) {
        must(Object.keys(filterSlyData(secret, allowedDownstreamSly(agent))).length === 0, `${agent.name} would send private context.`);
      }
      return "Every agent was offered a made-up profile to pass on. None of it left.";
    },
  },
  {
    id: "stops",
    title: "Stops an invalid network, a loop, too many calls and a denied site",
    async run() {
      const [{ AgentNetwork, validateNetwork }, { manifestAllowsPeer }, { consumeAgentBudget, remoteIsInChain }, { RemoteRegistry }] = await Promise.all(
        ["kernel.js", "engine.js", "runner.js", "remote.js"].map(runtime),
      );
      const broken = new AgentNetwork({ tools: [{ name: "a", function: { description: "x" }, instructions: "x", tools: ["nobody"] }] }, "broken");
      must(validateNetwork(broken).errors.length > 0, "A broken network was accepted.");
      const partner = `${SITE_URLS.clinic.network}`;
      must(remoteIsInChain(partner, SITE, [RemoteRegistry.peerOf(partner, SITE).key]), "A loop was not seen.");
      const spent = { deadline: Date.now() + 60_000, agentCalls: 3, maxAgentCalls: 3 };
      const limit = consumeAgentBudget(spent);
      must(limit, "A call over the limit was allowed.");
      const { manifest } = await careroute();
      const denied = manifest.peer_policy.deny_origins[0];
      must(denied && !manifestAllowsPeer(denied, manifest), "The denied site was allowed.");
      return `Each was refused. Calls: “${limit}”. Denied: ${new URL(denied).host}.`;
    },
  },
];
