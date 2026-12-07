// Checks the site where it runs: the workers.dev preview, or the real domains after they move to this Worker.
//
//   node scripts/smoke.mjs https://verifiableformats.<account>.workers.dev
//   node scripts/smoke.mjs https://verifiableformats.org https://verifiableplanformat.org
//
// The old domain is told apart by its name: there the permanent addresses must answer and every other address must
// move to the VPF section of the new domain. Exits with 1 when anything is wrong.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const OLD_HOST = "verifiableplanformat.org";
const failures = [];
const origins = process.argv.slice(2);
if (origins.length === 0) {
  console.error("Name at least one address, such as https://verifiableformats.org");
  process.exit(2);
}

async function expect(origin, path, test) {
  const answer = await fetch(`${origin}${path}`, { redirect: "manual" });
  const problem = await test(answer);
  if (problem) failures.push(`${origin}${path}: ${problem}`);
  else console.log(`ok ${origin}${path}`);
}

const ok = (answer) => (answer.status === 200 ? undefined : `answered ${answer.status}`);
const openSchema = async (answer) =>
  ok(answer) ??
  (typeof (await answer.json()).$id === "string" ? undefined : "is not a schema") ??
  (answer.headers.get("access-control-allow-origin") === "*" ? undefined : "is not open to every page");
const movedTo = (target) => (answer) =>
  answer.status === 301 && answer.headers.get("location") === target
    ? undefined
    : `answered ${answer.status} to ${answer.headers.get("location")}, not 301 to ${target}`;

async function mcp(origin) {
  try {
    const client = new Client({ name: "site-smoke", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`)));
    const { tools } = await client.listTools();
    await client.close();
    if (!tools.some((tool) => tool.name === "vpf_check")) failures.push(`${origin}/mcp: has no vpf_check`);
    else console.log(`ok ${origin}/mcp (${tools.length} tools)`);
  } catch (error) {
    failures.push(`${origin}/mcp: ${error.message}`);
  }
}

for (const origin of origins) {
  if (new URL(origin).hostname === OLD_HOST) {
    await expect(origin, "/schema/vpf-1.1.schema.json", openSchema);
    await expect(origin, "/llms.txt", ok);
    await expect(origin, "/llms-full.txt", ok);
    await expect(origin, "/", movedTo("https://verifiableformats.org/vpf/"));
    await expect(origin, "/docs/learn/steps", movedTo("https://verifiableformats.org/vpf/docs/learn/steps"));
    await expect(origin, "/examples/hiring?view=1", movedTo("https://verifiableformats.org/vpf/examples/hiring?view=1"));
  } else {
    for (const path of ["/", "/compatibility", "/vpf/", "/vpf/specification/v1/", "/llms.txt", "/vpf/llms-full.txt"]) {
      await expect(origin, path, ok);
    }
    await expect(origin, "/schema/vpf-1.1.schema.json", openSchema);
    await expect(origin, "/no-such-page", (answer) => (answer.status === 404 ? undefined : `answered ${answer.status}`));
  }
  await mcp(origin);
}

if (failures.length) {
  console.error(`\n${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nall good");
