// The sections of the site, read from what scripts/sections.mjs fetched: each one's docs/section.mts, with its links
// turned into addresses on the site.

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** A link as a section writes it, relative to its own folder: "" is its first page. */
export interface SectionLink {
  text: string;
  link: string;
}

export interface SectionGroup {
  text: string;
  items: SectionLink[];
}

/** What a section's docs/section.mts exports by default. */
export interface SectionManifest {
  /** The folder of the section on the site, as in sections.json. */
  name: string;
  title: string;
  short: string;
  /** One sentence: the first line of the section's llms.txt. */
  description: string;
  /** owner/name on GitHub. */
  repository: string;
  /** Files, relative to the repository, served at /schema/<file name>. */
  schemas: string[];
  /** Tabs of the section; match is a regular expression for the paths under the section that mark a tab current. */
  nav: (SectionLink & { match?: string })[];
  /** Sidebars by path under the section, in reading order: llms-full.txt follows it. */
  sidebar: Record<string, SectionGroup[]>;
}

export interface Section extends SectionManifest {
  /** The folder the section was fetched into. */
  dir: string;
}

export const SITE = "https://verifiableformats.org";
export const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The sections, in the order of sections.json. */
export async function loadSections(): Promise<Section[]> {
  const listed: { name: string }[] = JSON.parse(readFileSync(join(SRC, "..", "sections.json"), "utf8")).sections;
  const sections: Section[] = [];
  for (const { name } of listed) {
    const dir = join(SRC, name);
    const manifest: SectionManifest = (await import(pathToFileURL(join(dir, "docs", "section.mts")).href)).default;
    if (manifest.name !== name) {
      throw new Error(`${name}/docs/section.mts names the section "${manifest.name}", and sections.json "${name}"`);
    }
    for (const link of [...manifest.nav, ...Object.values(manifest.sidebar).flatMap((groups) => groups.flatMap((g) => g.items))]) {
      if (link.link.startsWith("/") || /^[a-z]+:/.test(link.link)) {
        throw new Error(`${name}: "${link.link}" must be relative to the section`);
      }
    }
    sections.push({ ...manifest, dir });
  }
  return sections;
}

/** The address on the site of a section's link. */
export function address(section: { name: string }, link: string): string {
  return `/${section.name}/${link}`;
}

/** The Markdown file a section's link is built from. */
export function pageFile(section: Section, link: string): string {
  const path = link === "" || link.endsWith("/") ? `${link}index` : link;
  return join(section.dir, "docs", `${path}.md`);
}

/** Every page of a section's sidebars, once, in reading order. */
export function readingOrder(section: Section): (SectionLink & { group: string })[] {
  const seen = new Set<string>();
  const pages: (SectionLink & { group: string })[] = [];
  for (const groups of Object.values(section.sidebar)) {
    for (const group of groups) {
      for (const item of group.items) {
        if (seen.has(item.link)) continue;
        seen.add(item.link);
        pages.push({ ...item, group: group.text });
      }
    }
  }
  return pages;
}

export const DIST = join(SRC, ".vitepress", "dist");

/** The built file an address on the new domain is served from, as Cloudflare finds it, or undefined. */
export function servedFile(path: string): string | undefined {
  const clean = decodeURIComponent(path.split(/[?#]/)[0]);
  const candidates = clean.endsWith("/")
    ? [join(DIST, clean, "index.html")]
    : [join(DIST, clean), join(DIST, `${clean}.html`), join(DIST, clean, "index.html")];
  return candidates.find((file) => existsSync(file) && statSync(file).isFile());
}
