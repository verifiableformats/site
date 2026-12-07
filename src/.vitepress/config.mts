// The family site: its own pages in src/, and one section per format, fetched into src/<name>/ by scripts/sections.mjs.
// A section's pages are its docs/ folder, served under /<name>/, with the tabs and sidebars of its docs/section.mts.

import { copyFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { defineConfig, type DefaultTheme, type PageData } from "vitepress";

import { address, loadSections, SITE } from "./sections.ts";

const sections = await loadSections();
const github = "https://github.com/verifiableformats";

const nav: DefaultTheme.NavItem[] = [
  ...sections.map((section) => ({
    text: section.short,
    activeMatch: `^/${section.name}/`,
    items: section.nav.map(({ text, link }) => ({ text, link: address(section, link) })),
  })),
  { text: "Compatibility", link: "/compatibility", activeMatch: "^/compatibility" },
];

const sidebar: DefaultTheme.SidebarMulti = Object.fromEntries(
  sections.flatMap((section) =>
    Object.entries(section.sidebar).map(([path, groups]) => [
      address(section, path),
      groups.map((group) => ({
        text: group.text,
        items: group.items.map((item) => ({ text: item.text, link: address(section, item.link) })),
      })),
    ]),
  ),
);

export default defineConfig({
  lang: "en",
  title: "Verifiable Formats",
  titleTemplate: ":title · Verifiable Formats",
  description: "Open file formats for work that can be proven: a plan, what is built, and the check that proves it.",
  cleanUrls: true,
  appearance: false,
  lastUpdated: false,
  sitemap: { hostname: SITE },
  rewrites: Object.fromEntries(sections.map(({ name }) => [`${name}/docs/:page*`, `${name}/:page*`])),
  srcExclude: sections.flatMap(({ name }) => [
    `${name}/*.md`,
    `${name}/!(docs)/**`,
    `${name}/docs/.vitepress/**`,
    `${name}/docs/components/**`,
    `${name}/docs/public/**`,
  ]),
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
    ["meta", { name: "color-scheme", content: "light" }],
    ["meta", { property: "og:site_name", content: "Verifiable Formats" }],
    ["link", { rel: "preconnect", href: "https://fonts.googleapis.com" }],
    ["link", { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" }],
    [
      "link",
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap",
      },
    ],
  ],
  markdown: {
    config(md) {
      // Plans and builds write references as {{id}}. In inline code they are shown as written, not read by Vue.
      const render = md.renderer.rules.code_inline!;
      md.renderer.rules.code_inline = (...args) => render(...args).replace("<code", "<code v-pre");
    },
  },
  themeConfig: {
    siteTitle: "Verifiable Formats",
    nav,
    sidebar,
    socialLinks: [{ icon: "github", link: github, ariaLabel: "Verifiable Formats on GitHub" }],
    search: { provider: "local", options: { detailedView: true } },
    editLink: {
      // VitePress sends this function to the browser as text, so it carries its own map of sections to repositories.
      pattern: new Function(
        "{ filePath }",
        `const repositories = ${JSON.stringify(Object.fromEntries(sections.map((s) => [s.name, s.repository])))};
        const name = filePath.split("/")[0];
        if (repositories[name] && filePath.startsWith(name + "/docs/")) {
          return "https://github.com/" + repositories[name] + "/edit/main/" + filePath.slice(name.length + 1);
        }
        return "${github}/site/edit/main/src/" + filePath;`,
      ) as (payload: PageData) => string,
      text: "Edit this page on GitHub",
    },
    outline: { level: [2, 3], label: "On this page" },
    docFooter: { prev: "Previous", next: "Next" },
    footer: {
      message: "Code, schemas and examples under the Apache License 2.0. Guide text also under CC BY 4.0.",
    },
  },
  buildEnd(config) {
    mkdirSync(join(config.outDir, "schema"), { recursive: true });
    for (const section of sections) {
      for (const schema of section.schemas) {
        copyFileSync(join(section.dir, schema), join(config.outDir, "schema", basename(schema)));
      }
    }
  },
});
