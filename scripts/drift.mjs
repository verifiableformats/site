// Finds where the family has drifted apart, after `npm run build`:
//
// - a section whose default branch moved past the commit the site shows;
// - a link to the family's sites, in the README of any family repository, that the built site would not answer.
//
// Prints what it finds as Markdown and exits with 1 when anything drifted, so the weekly workflow can open an issue.
//
// Run with `node scripts/drift.mjs`.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { DIST, servedFile, SRC } from "../src/.vitepress/sections.ts";
import { pathOnSite } from "../worker/hosts.ts";

/** Every repository of the family and the README it shows. */
const REPOSITORIES = [
  ["verifiableformats/.github", "profile/README.md"],
  ["verifiableformats/vpf", "README.md"],
  ["verifiableformats/vpf-rust", "README.md"],
  ["verifiableformats/vpf-typescript", "README.md"],
  ["verifiableformats/vpf-python", "README.md"],
  ["verifiableformats/vpf-runner", "README.md"],
  ["verifiableformats/mcp-server", "README.md"],
  ["verifiableformats/vbf", "README.md"],
  ["verifiableformats/verifier", "README.md"],
];

if (!servedFile("/")) throw new Error(`Build the site first: npm run build (nothing in ${DIST})`);
const { sections } = JSON.parse(readFileSync(join(SRC, "..", "sections.json"), "utf8"));
const found = [];

for (const { name, repository, commit } of sections) {
  const head = execFileSync("git", ["ls-remote", `https://github.com/${repository}.git`, "HEAD"], { encoding: "utf8" })
    .split("\t")[0];
  if (head && head !== commit) {
    found.push(`- **${name}**: \`${repository}\` is at ${head.slice(0, 8)}, the site shows ${commit.slice(0, 8)}.`);
  }
}

for (const [repository, file] of REPOSITORIES) {
  const answer = await fetch(`https://raw.githubusercontent.com/${repository}/HEAD/${file}`);
  if (answer.status === 404) continue; // An empty repository has no README yet.
  if (!answer.ok) throw new Error(`${repository}/${file}: GitHub answered ${answer.status}`);
  const text = await answer.text();
  for (const [link] of text.matchAll(/https:\/\/(?:www\.)?(?:verifiableformats|verifiableplanformat)\.org[^\s)>"'`\]]*/g)) {
    const path = pathOnSite(new URL(link.replace(/[.,;:]+$/, "")));
    if (path !== undefined && !servedFile(path)) found.push(`- **${repository}** \`${file}\` links to ${link}, which the site does not answer.`);
  }
}

if (found.length === 0) {
  console.log("No drift.");
} else {
  console.log(`The family drifted in ${found.length} places:\n\n${found.join("\n")}`);
  process.exitCode = 1;
}
