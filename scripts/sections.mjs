// Fetches every section listed in sections.json at its pinned commit into src/<name>/, and copies the section's
// public files to src/public/<name>/. The site is built from what this leaves there.
//
// To see a section from a local checkout before it is pinned, name the checkout in SECTION_<NAME>:
//
//   SECTION_VPF=../vpf npm run dev
//
// Run with `node scripts/sections.mjs`.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");

/** Folders of a local checkout that never belong to a section. */
const SKIPPED = new Set(["node_modules", ".git", "dist", "cache", "target", ".wrangler"]);

if (process.argv[1] === fileURLToPath(import.meta.url)) fetchSections();

function fetchSections() {
  const { sections } = JSON.parse(readFileSync(join(root, "sections.json"), "utf8"));
  for (const section of sections) fetchSection(section);
}

function fetchSection(section) {
  check(section);
  const dir = join(src, section.name);
  rmSync(dir, { recursive: true, force: true });
  const local = process.env[`SECTION_${section.name.toUpperCase().replaceAll("-", "_")}`];
  if (local) {
    const from = resolve(local);
    cpSync(from, dir, {
      recursive: true,
      filter: (path) => !relative(from, path).split(sep).some((part) => SKIPPED.has(part)),
    });
    console.log(`${section.name}: from ${from}`);
  } else {
    fetchCommit(section, dir);
    console.log(`${section.name}: ${section.repository} at ${section.commit}`);
  }
  if (!existsSync(join(dir, "docs", "section.mts"))) {
    throw new Error(`${section.name}: docs/section.mts is missing, so the section does not follow the contract`);
  }

  const publicDir = join(src, "public", section.name);
  rmSync(publicDir, { recursive: true, force: true });
  if (existsSync(join(dir, "docs", "public"))) cpSync(join(dir, "docs", "public"), publicDir, { recursive: true });
}

function check({ name, repository, commit }) {
  if (!/^[a-z][a-z0-9-]*$/.test(name ?? "")) throw new Error(`sections.json: "${name}" is not a section name`);
  if (["public", "schema", "mcp", "compatibility", "assets"].includes(name)) throw new Error(`sections.json: "${name}" is taken by the site`);
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? "")) throw new Error(`${name}: "${repository}" is not owner/name`);
  if (!/^[0-9a-f]{40}$/.test(commit ?? "")) throw new Error(`${name}: the commit must be a full 40-character hash`);
}

/** Puts the files of a repository at one commit in dir, without its history. */
export function fetchCommit({ repository, commit }, dir) {
  mkdirSync(dir, { recursive: true });
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  git("init", "--quiet");
  git("fetch", "--quiet", "--depth", "1", `https://github.com/${repository}.git`, commit);
  git("-c", "advice.detachedHead=false", "checkout", "--quiet", "FETCH_HEAD");
  rmSync(join(dir, ".git"), { recursive: true, force: true });
}
