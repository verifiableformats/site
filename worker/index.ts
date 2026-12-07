// One Worker for both domains of the Verifiable Formats family.
//
// - verifiableformats.org (and any preview host) is the family site: /mcp is the MCP server, everything else is the
//   built files.
// - verifiableplanformat.org, the first home of VPF, serves as they are, forever, the addresses that plans and MCP
//   clients keep: the schema of VPF 1.1 (its $id), /mcp, /llms.txt and /llms-full.txt. Every other address moves
//   for good to the same path under /vpf/ on the new domain.
// - www. of either domain moves to the bare domain.

import { handle as handleMcp } from "@verifiableplanformat/mcp-server/http";

import { HOST, KEPT_ON_OLD_HOST, OLD_HOST } from "./hosts.ts";

interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.hostname === `www.${HOST}` || url.hostname === `www.${OLD_HOST}`) {
      return moved(`https://${url.hostname.slice(4)}${url.pathname}${url.search}`);
    }
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") return handleMcp(request);

    if (url.hostname === OLD_HOST) {
      const kept = KEPT_ON_OLD_HOST[url.pathname];
      if (kept === undefined) return moved(`https://${HOST}/vpf${url.pathname}${url.search}`);
      return serve(env, new Request(new URL(kept, url), request));
    }
    return serve(env, request);
  },
} satisfies ExportedHandler<Env>;

/** A built file. Schemas are open to every page, so validators in a browser can read them. */
async function serve(env: Env, request: Request): Promise<Response> {
  const response = await env.ASSETS.fetch(request);
  if (!new URL(request.url).pathname.startsWith("/schema/")) return response;
  const open = new Response(response.body, response);
  open.headers.set("Access-Control-Allow-Origin", "*");
  return open;
}

function moved(location: string): Response {
  return new Response(null, { status: 301, headers: { Location: location } });
}
