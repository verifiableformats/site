// Writes the files language models read, after `vitepress build src`:
//
// - /<section>/llms.txt and /<section>/llms-full.txt: one section's index and every one of its pages in full.
// - /llms.txt and /llms-full.txt: the same for the whole family, section after section.
//
// Pages come in the reading order of each section's sidebars.
//
// Run with `node scripts/llms.mjs`.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { address, loadSections, pageFile, readingOrder, SITE, SRC } from "../src/.vitepress/sections.ts";

const dist = join(SRC, ".vitepress", "dist");
if (!existsSync(dist)) throw new Error("Build the site first: npm run build");

const sections = await loadSections();
const family = {
  index: [
    "# Verifiable Formats",
    "",
    "> Open file formats for work that can be proven, so that any agent and any program can make it and check it.",
  ],
  full: [],
};

for (const section of sections) {
  const index = [`# ${section.title}`, "", `> ${section.description}`];
  const full = [];
  let group = "";
  for (const page of readingOrder(section)) {
    const file = pageFile(section, page.link);
    if (!existsSync(file)) throw new Error(`${section.name}: the sidebar names ${page.link || "its first page"}, and it has no page`);
    if (page.group !== group) {
      group = page.group;
      index.push("", `## ${group}`, "");
    }
    const url = `${SITE}${address(section, page.link)}`;
    index.push(`- [${page.text}](${url})`);
    const text = readFileSync(file, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim();
    full.push(`<!-- ${url} -->\n\n${absolute(text, url)}`);
  }
  writeFileSync(join(dist, section.name, "llms.txt"), `${index.join("\n")}\n`);
  writeFileSync(join(dist, section.name, "llms-full.txt"), `${full.join("\n\n")}\n`);

  family.index.push("", `## ${section.short}: ${section.title}`, "", section.description, "");
  family.index.push(...index.filter((line) => line.startsWith("- ")));
  family.full.push(...full);
}

/** A page's relative links, made full addresses, since a model reads the page away from where it stands. */
function absolute(text, url) {
  return text.replace(/(\]\(|href=")(\.{1,2}\/[^)"\s]*)/g, (_, before, link) => `${before}${new URL(link, url)}`);
}

writeFileSync(join(dist, "llms.txt"), `${family.index.join("\n")}\n`);
writeFileSync(join(dist, "llms-full.txt"), `${family.full.join("\n\n")}\n`);
console.log(`llms.txt for the family and ${sections.map((section) => section.name).join(", ")}`);
