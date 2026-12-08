// The Worker serves both domains. The new one is the family site; the old one serves forever the few addresses written
// into plans and MCP clients, and moves every other address to the VPF section of the new one.
//
// Run with `node --test test/worker.test.ts`.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { pathOnSite } from "../worker/hosts.ts";
import worker from "../worker/index.ts";

const NEW = "https://verifiableformats.org";
const OLD = "https://verifiableplanformat.org";
const PREVIEW = "https://site.example.workers.dev";

/** The paths the Worker asked the built files for, in order. */
let asked: string[] = [];
const env = {
  ASSETS: {
    fetch: async (request: Request) => {
      asked.push(new URL(request.url).pathname);
      return new Response(`file ${new URL(request.url).pathname}`, { status: 200 });
    },
  },
};
const call = (url: string | URL, init?: RequestInit) => worker.fetch(new Request(url, init), env as never);

beforeEach(() => {
  asked = [];
});

async function connect(origin: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { fetch: call });
  const client = new Client({ name: "site-worker-test", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

describe("the new domain", () => {
  for (const path of ["/", "/vpf/", "/vpf/specification/v1/steps", "/compatibility", "/llms.txt", "/mcpx"]) {
    it(`serves ${path} from the built files`, async () => {
      const answer = await call(`${NEW}${path}`);
      assert.equal(answer.status, 200);
      assert.equal(await answer.text(), `file ${path}`);
      assert.deepEqual(asked, [path]);
    });
  }

  it("lets any page read a schema", async () => {
    const answer = await call(`${NEW}/schema/vpf-1.1.schema.json`);
    assert.equal(await answer.text(), "file /schema/vpf-1.1.schema.json");
    assert.equal(answer.headers.get("access-control-allow-origin"), "*");
  });

  it("does not open other files to every page", async () => {
    const answer = await call(`${NEW}/vpf/`);
    assert.equal(answer.headers.get("access-control-allow-origin"), null);
  });

  it("moves www to the bare domain, path and query kept", async () => {
    const answer = await call("https://www.verifiableformats.org/vpf/editor?plan=1");
    assert.equal(answer.status, 301);
    assert.equal(answer.headers.get("location"), `${NEW}/vpf/editor?plan=1`);
    assert.deepEqual(asked, []);
  });
});

describe("the old domain", () => {
  const permanent: [string, string][] = [
    ["/schema/vpf-1.1.schema.json", "/schema/vpf-1.1.schema.json"],
    ["/llms.txt", "/vpf/llms.txt"],
    ["/llms-full.txt", "/vpf/llms-full.txt"],
  ];
  for (const [path, file] of permanent) {
    it(`serves ${path} as it is, from ${file}`, async () => {
      const answer = await call(`${OLD}${path}`);
      assert.equal(answer.status, 200);
      assert.equal(await answer.text(), `file ${file}`);
      assert.deepEqual(asked, [file]);
      assert.equal(pathOnSite(new URL(`${OLD}${path}`)), file, "pathOnSite agrees");
    });
  }

  it("lets any page read the schema of VPF 1.1", async () => {
    const answer = await call(`${OLD}/schema/vpf-1.1.schema.json`);
    assert.equal(answer.headers.get("access-control-allow-origin"), "*");
  });

  const moved: [string, string][] = [
    ["/", "/vpf/"],
    ["/docs/learn/steps", "/vpf/docs/learn/steps"],
    ["/specification/v1/proofs", "/vpf/specification/v1/proofs"],
    ["/examples/hiring?view=words", "/vpf/examples/hiring?view=words"],
    ["/editor", "/vpf/editor"],
    ["/schema/vpf-1.schema.json", "/vpf/schema/vpf-1.schema.json"],
    ["/sitemap.xml", "/vpf/sitemap.xml"],
    ["/mcpx", "/vpf/mcpx"],
  ];
  for (const [path, target] of moved) {
    it(`moves ${path} to the VPF section`, async () => {
      const answer = await call(`${OLD}${path}`);
      assert.equal(answer.status, 301);
      assert.equal(answer.headers.get("location"), `${NEW}${target}`);
      assert.deepEqual(asked, []);
      assert.equal(pathOnSite(new URL(`${OLD}${path}`)), new URL(target, NEW).pathname, "pathOnSite agrees");
    });
  }

  it("moves www to the bare old domain, so its permanent addresses still answer", async () => {
    const answer = await call("https://www.verifiableplanformat.org/llms.txt");
    assert.equal(answer.status, 301);
    assert.equal(answer.headers.get("location"), `${OLD}/llms.txt`);
  });
});

describe("the preview on workers.dev", () => {
  it("is the new domain", async () => {
    const answer = await call(`${PREVIEW}/vpf/docs/learn/steps`);
    assert.equal(await answer.text(), "file /vpf/docs/learn/steps");
  });

  it("stays on when the Worker has custom domains", () => {
    // Wrangler turns workers.dev off when routes are listed and workers_dev is left out.
    const text = readFileSync(join(import.meta.dirname, "..", "wrangler.jsonc"), "utf8");
    const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, "")) as { workers_dev?: boolean; preview_urls?: boolean };
    assert.equal(config.workers_dev, true);
    assert.equal(config.preview_urls, true);
  });
});

describe("/mcp", () => {
  for (const origin of [NEW, OLD, PREVIEW]) {
    it(`answers an MCP client on ${new URL(origin).hostname}`, async () => {
      const client = await connect(origin);
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((tool) => tool.name).sort(), ["vpf_check", "vpf_examples", "vpf_guide", "vpf_show"]);
      await client.close();
      assert.deepEqual(asked, [], "/mcp never reaches the built files");
    });
  }

  it("answers /mcp/ too", async () => {
    const answer = await call(`${NEW}/mcp/`, { method: "GET" });
    assert.notEqual(answer.status, 301);
    assert.deepEqual(asked, []);
  });
});
