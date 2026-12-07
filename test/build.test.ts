// Checks the built site, after `npm run build`: every address the Worker and the family promise is a file, every page
// of every section is there, and no link inside the site leads nowhere.
//
// Run with `node --test test/build.test.ts`.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { describe, it } from "node:test";

import { address, DIST as dist, loadSections, readingOrder, servedFile as served, SITE } from "../src/.vitepress/sections.ts";
import { FAMILY_PROMPT } from "../src/.vitepress/theme/family-prompt.ts";
import { KEPT_ON_OLD_HOST } from "../worker/hosts.ts";

assert.ok(existsSync(dist), "build the site first: npm run build");
const sections = await loadSections();

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith(".html") ? [path] : [];
  });
}

/** The address of a built page, as the site links to it. */
function pageAddress(file: string): string {
  const path = `/${relative(dist, file).replaceAll("\\", "/")}`;
  return path.endsWith("/index.html") ? path.slice(0, -"index.html".length) : path.replace(/\.html$/, "");
}

describe("the files the site promises", () => {
  for (const file of ["/", "/compatibility", "/404.html", "/sitemap.xml", "/favicon.svg", "/llms.txt", "/llms-full.txt"]) {
    it(`serves ${file}`, () => assert.ok(served(file), `${file} is not built`));
  }

  for (const [path, file] of Object.entries(KEPT_ON_OLD_HOST)) {
    it(`has ${file}, which the old domain serves at ${path}`, () => assert.ok(served(file)));
  }

  it("names in the family prompt only addresses the site serves", () => {
    for (const [, path] of FAMILY_PROMPT.matchAll(/https:\/\/verifiableformats\.org(\/[^\s)]*[^\s).,])/g)) {
      if (path === "/mcp") continue;
      assert.ok(served(path), `the family prompt names ${path}, and the site does not serve it`);
    }
  });
});

for (const section of sections) {
  describe(`the ${section.short} section`, () => {
    for (const schema of section.schemas) {
      it(`serves ${basename(schema)} where its $id says`, () => {
        const { $id } = JSON.parse(readFileSync(join(section.dir, schema), "utf8"));
        const path = new URL($id).pathname;
        assert.equal(path, `/schema/${basename(schema)}`, `the $id ${$id} is not under /schema/`);
        assert.ok(served(path), `${path} is not built`);
      });
    }

    it("has a page for every link of its tabs and sidebars", () => {
      for (const link of [...section.nav, ...readingOrder(section)]) {
        assert.ok(served(address(section, link.link)), `${address(section, link.link)} is not built`);
      }
    });

    it("has its llms.txt and llms-full.txt, with every page of its sidebars", () => {
      const index = readFileSync(join(dist, section.name, "llms.txt"), "utf8");
      const full = readFileSync(join(dist, section.name, "llms-full.txt"), "utf8");
      for (const page of readingOrder(section)) {
        const url = `${SITE}${address(section, page.link)}`;
        assert.ok(index.includes(`(${url})`), `llms.txt does not list ${url}`);
        assert.ok(full.includes(`<!-- ${url} -->`), `llms-full.txt does not hold ${url}`);
      }
      assert.doesNotMatch(full, /\]\(\.{1,2}\//, "llms-full.txt keeps a relative link, which a model cannot follow");
    });
  });
}

describe("every built page", () => {
  const pages = htmlFiles(dist).filter((file) => !file.endsWith("404.html"));

  it("links only to addresses the site serves", () => {
    const broken = new Set<string>();
    for (const file of pages) {
      const html = readFileSync(file, "utf8");
      const base = new URL(pageAddress(file), SITE);
      for (const [, link] of html.matchAll(/<a [^>]*href="([^"]+)"/g)) {
        if (/^(mailto:|#|[a-z]+:\/\/(?!verifiableformats\.org))/.test(link)) continue;
        const { pathname, hostname } = new URL(link.replaceAll("&amp;", "&"), base);
        if (hostname !== "verifiableformats.org" || pathname === "/mcp") continue;
        if (!served(pathname)) broken.add(`${pageAddress(file)} -> ${link}`);
      }
    }
    assert.deepEqual([...broken], []);
  });

  it("shows no empty code span, so references such as {{id}} stay as written", () => {
    const empty = pages.filter((file) => readFileSync(file, "utf8").includes("<code></code>"));
    assert.deepEqual(empty.map(pageAddress), []);
  });
});
