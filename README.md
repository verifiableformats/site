# verifiableformats.org

The site of the Verifiable Formats family, and the one Cloudflare Worker that serves it on both of the family's
domains.

- **verifiableformats.org** is the family site: a home page, the versions that work together, one section per format
  (`/vpf/` today) and the family's MCP server at `/mcp`.
- **verifiableplanformat.org**, the first home of VPF, keeps answering, forever, the addresses that plans and MCP
  clients have written down: `/schema/vpf-1.1.schema.json` (the schema's `$id`), `/mcp`, `/llms.txt` and
  `/llms-full.txt`. Every other address moves, with a 301, to the same path under `/vpf/` on the new domain.

The text of each format lives in the format's own repository. This repository only builds the pages, from the commit
of each format that [`sections.json`](sections.json) pins.

## Layout

| Path | What it is |
| --- | --- |
| `src/index.md`, `src/compatibility.md` | The family's own pages. |
| `src/.vitepress/config.mts` | The site: family navigation, one search, sitemap, and each section's tabs and sidebars. |
| `src/.vitepress/sections.ts` | Reads the sections: the contract below, and where each address is built. |
| `src/.vitepress/theme/` | The family look and the family's components. |
| `scripts/sections.mjs` | Fetches each section at its pinned commit into `src/<name>/` (not committed). |
| `scripts/llms.mjs` | Writes `llms.txt` and `llms-full.txt` for the family and for each section. |
| `scripts/smoke.mjs` | Checks a live address: the workers.dev preview or the real domains. |
| `scripts/drift.mjs` | Finds sections that moved past their pinned commit and README links the site would not answer. |
| `worker/` | The Worker: which host serves what, and `/mcp`. |
| `test/` | Tests of the Worker, the built site and the compatibility table. |
| `sections.json` | Each section: its name, repository and commit. |
| `compatibility.json` | The versions that work together, newest set first. |

## The section contract

A format becomes a section of the site by keeping, in its own repository:

- **`docs/`**: its pages in Markdown, served under `/<name>/`. Links between pages, and code snippets
  (`<<< ../../examples/plan.json`), are relative to the page, so they work on this site and in the format's own
  preview.
- **`docs/section.mts`**: a default export with `name`, `title`, `short`, `description` (the first line of its
  `llms.txt`), `repository` (`owner/name`), `schemas` (files served at `/schema/<file name>`), `nav` (its tabs) and
  `sidebar` (its sidebars by path, in reading order). Every link in it is relative to the section: `""` is its first
  page. The type is `SectionManifest` in [`src/.vitepress/sections.ts`](src/.vitepress/sections.ts).
- **`docs/components/index.ts`**, when its pages use components: a default export `(app) => void` that registers
  them. Component names are shared by the whole site; a name registered twice stops the build.
- **`docs/public/`**, when it has static files: they are served under `/<name>/`.

A schema's `$id` must be its address on this site: `https://verifiableformats.org/schema/<file name>` (VPF 1.1 keeps
its first address, which the old domain serves forever).

Changing the contract changes every format: it is agreed across the family first.

## Develop

Node 24 (or 22.18 and later) and npm.

```sh
npm ci
npm run dev                          # the site, with every section at its pinned commit
SECTION_VPF=../vpf npm run dev       # the same, with VPF from a local checkout
npm run typecheck
npm run build && npm test            # build, then test the Worker and the built site
npm run test:compatibility           # needs the network, Python 3 and Cargo
npm run preview                      # the Worker and the built site on http://localhost:8787
npm run smoke -- http://localhost:8787
```

To show a new version of a format, change its commit in `sections.json` in a pull request. To list a new set of
versions, add it first in `compatibility.json`; `test/compatibility.test.ts` must prove it before it is merged.

## Publish

Cloudflare builds and publishes the Worker from this repository: every branch gets a preview on workers.dev, and
`main` is the production Worker. The build command is `npm run build`. The custom domains are listed in `wrangler.jsonc`;
a domain joins the list when it moves to this Worker. After every publication, run `npm run smoke` against the addresses that changed.

## License

Code under the [Apache License 2.0](LICENSE). The text of the pages is also under
[CC BY 4.0](LICENSE-DOCS).
