// Proves every set of compatibility.json, the table the site shows: each package is fetched from its registry at the
// version listed, and every conformance case of the format, at the commit the set names, passes through it. A library
// that has no command of its own is proven through the packages that depend on it.
//
// Needs the network, npm, Python 3 and Cargo. Run with `node --test test/compatibility.test.ts`.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import semver from "semver";

import { fetchCommit } from "../scripts/sections.mjs";

interface Package {
  piece: string;
  registry: "crates.io" | "npm" | "PyPI";
  name: string;
  version: string;
}
interface Format {
  section: string;
  name: string;
  version: string;
  commit: string;
}
interface Case {
  plan: string;
  valid: boolean;
  reasons?: string[];
}

const root = join(import.meta.dirname, "..");
const { sets } = JSON.parse(readFileSync(join(root, "compatibility.json"), "utf8")) as {
  sets: { formats: Format[]; packages: Package[] }[];
};
const { sections } = JSON.parse(readFileSync(join(root, "sections.json"), "utf8")) as {
  sections: { name: string; repository: string }[];
};
const site = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const work = mkdtempSync(join(tmpdir(), "compatibility-"));
after(() => rmSync(work, { recursive: true, force: true }));
const run = (command: string, args: string[], cwd = work) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });

/** The reasons each case's plan was refused for, as one SDK reports them, by file name. */
type Found = Map<string, Set<string>>;

/** How each package is proven: by checking every case, or by depending on a package of the set that was. */
const PROOFS: Record<string, (pkg: Package, cases: string[], set: Package[]) => Promise<Found | void>> = {
  "@verifiableplanformat/vpf": async ({ name, version }, files) => {
    const dir = npmInstall(name, version);
    const { check } = await import(pathToFileURL(join(dir, "node_modules", name, "dist", "index.js")).href);
    return new Map(files.map((file) => [file, reasons(check(readFileSync(file, "utf8")).problems)]));
  },
  "@verifiableplanformat/mcp-server": async ({ name, version }, files) => {
    const dir = npmInstall(name, version);
    const { handle } = await import(pathToFileURL(join(dir, "node_modules", name, "dist", "http.js")).href);
    const transport = new StreamableHTTPClientTransport(new URL("https://example.org/mcp"), {
      fetch: (input, init) => handle(new Request(input, init)),
    });
    const client = new Client({ name: "compatibility-test", version: "1.0.0" });
    await client.connect(transport);
    const found: Found = new Map();
    for (const file of files) {
      const answer = await client.callTool({ name: "vpf_check", arguments: { plan: readFileSync(file, "utf8") } });
      found.set(file, reasons((answer.structuredContent as { problems: { reason: string }[] }).problems));
    }
    await client.close();
    return found;
  },
  verifiableplanformat: async ({ name, version }, files) => {
    const venv = join(work, `${name}-${version}`);
    run("python3", ["-m", "venv", venv]);
    run(join(venv, "bin", "pip"), ["install", "--quiet", "--disable-pip-version-check", `${name}==${version}`]);
    const list = join(work, "files.json");
    writeFileSync(list, JSON.stringify(files));
    const script = `import json, sys, vpf
print(json.dumps({f: [p.reason for p in vpf.check(open(f).read()).problems] for f in json.load(open(sys.argv[1]))}))`;
    const answer: Record<string, string[]> = JSON.parse(run(join(venv, "bin", "python"), ["-c", script, list]));
    return new Map(Object.entries(answer).map(([file, found]) => [file, new Set(found)]));
  },
  "vpf-cli": async ({ name, version }, files) => {
    const dir = join(work, `${name}-${version}`);
    run("cargo", ["install", "--quiet", "--locked", "--root", dir, "--version", version, name]);
    let out: string;
    try {
      out = run(join(dir, "bin", "vpf"), ["check", "--json", ...files]);
    } catch (error) {
      out = (error as { stdout: string }).stdout; // A refused plan makes the command fail; its report is still printed.
    }
    const reports = JSON.parse(out) as { file: string; problems: { reason: string }[] }[];
    return new Map(reports.map((report) => [report.file, reasons(report.problems)]));
  },
  vpf: async (pkg, _files, set) => dependedOn(pkg, set, ["vpf-cli", "vpf-runner"]),
  "vpf-runner": async (pkg, _files, set) => dependsOnSet(pkg, set),
};

function reasons(problems: { reason: string }[]): Set<string> {
  return new Set(problems.map((problem) => problem.reason));
}

function npmInstall(name: string, version: string): string {
  const dir = join(work, `${name.replace(/\W/g, "-")}-${version}`);
  mkdirSync(dir, { recursive: true });
  run("npm", ["init", "-y"], dir);
  run("npm", ["install", "--silent", "--no-audit", "--no-fund", `${name}@${version}`], dir);
  return dir;
}

async function crateDependencies(name: string, version: string): Promise<{ crate_id: string; req: string; kind: string }[]> {
  const answer = await fetch(`https://crates.io/api/v1/crates/${name}/${version}/dependencies`, {
    headers: { "User-Agent": "verifiableformats-site-compatibility-test" },
  });
  assert.equal(answer.status, 200, `crates.io has no ${name} ${version}`);
  return ((await answer.json()) as { dependencies: { crate_id: string; req: string; kind: string }[] }).dependencies;
}

/** A crate of the set whose dependencies on other crates of the set accept the versions listed. */
async function dependsOnSet({ name, version }: Package, set: Package[]): Promise<void> {
  const crates = new Map(set.filter((p) => p.registry === "crates.io").map((p) => [p.name, p.version]));
  const deps = (await crateDependencies(name, version)).filter((dep) => dep.kind === "normal" && crates.has(dep.crate_id));
  assert.ok(deps.length > 0, `${name} ${version} depends on no crate of the set, so nothing proves it`);
  for (const dep of deps) {
    assert.ok(semver.satisfies(crates.get(dep.crate_id)!, dep.req), `${name} ${version} wants ${dep.crate_id} ${dep.req}`);
  }
}

/** A library of the set, proven because the commands of the set that check every case depend on this version. */
async function dependedOn({ name, version }: Package, set: Package[], users: string[]): Promise<void> {
  const present = set.filter((p) => users.includes(p.name));
  assert.ok(present.length > 0, `nothing in the set depends on ${name}, so nothing proves it`);
  for (const user of present) {
    const dep = (await crateDependencies(user.name, user.version)).find((d) => d.crate_id === name && d.kind === "normal");
    assert.ok(dep, `${user.name} ${user.version} does not depend on ${name}`);
    assert.ok(semver.satisfies(version, dep.req), `${user.name} ${user.version} wants ${name} ${dep.req}, not ${version}`);
  }
}

it("the site's /mcp serves the MCP server of the newest set", () => {
  const listed = sets[0].packages.find((p) => p.name === "@verifiableplanformat/mcp-server");
  assert.ok(listed, "the newest set lists no MCP server");
  assert.equal(site.dependencies["@verifiableplanformat/mcp-server"], listed.version);
});

for (const [index, set] of sets.entries()) {
  for (const format of set.formats) {
    describe(`${format.name} ${format.version} with set ${index + 1}`, async () => {
      const section = sections.find((s) => s.name === format.section);
      assert.ok(section, `sections.json has no section ${format.section}`);
      const dir = join(work, `${format.section}-${format.commit}`);
      fetchCommit({ repository: section.repository, commit: format.commit }, dir);
      const { cases } = JSON.parse(readFileSync(join(dir, "conformance", "cases.json"), "utf8")) as { cases: Case[] };
      const files = cases.map((c) => join(dir, "conformance", "plans", c.plan));

      for (const pkg of set.packages) {
        it(`${pkg.piece}: ${pkg.name} ${pkg.version}`, async () => {
          const prove = PROOFS[pkg.name];
          assert.ok(prove, `no way to prove ${pkg.name} is known`);
          const found = await prove(pkg, files, set.packages);
          if (!found) return;
          const wrong = cases.flatMap((c, i) => {
            const got = found.get(files[i]) ?? new Set(["(not checked)"]);
            const missing = c.valid ? [...got] : (c.reasons ?? []).filter((reason) => !got.has(reason));
            return missing.length ? [`${c.plan}: ${c.valid ? "valid, refused for" : "should be refused for"} ${missing.join(", ")}`] : [];
          });
          assert.deepEqual(wrong, [], `${wrong.length} of ${cases.length} cases`);
        });
      }
    });
  }
}
