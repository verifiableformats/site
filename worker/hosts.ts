// The domains of the site. The Worker module may export only handlers, so these live apart from it.

export const HOST = "verifiableformats.org";
export const OLD_HOST = "verifiableplanformat.org";

/** The old domain's addresses that are served, not moved, and the built file each one is. */
export const KEPT_ON_OLD_HOST: Readonly<Record<string, string>> = {
  "/schema/vpf-1.1.schema.json": "/schema/vpf-1.1.schema.json",
  "/llms.txt": "/vpf/llms.txt",
  "/llms-full.txt": "/vpf/llms-full.txt",
};

/** Where an address of either domain is answered on the new one: its path there, or undefined for /mcp. */
export function pathOnSite(url: URL): string | undefined {
  if (url.pathname === "/mcp" || url.pathname === "/mcp/") return undefined;
  const host = url.hostname.replace(/^www\./, "");
  if (host !== OLD_HOST) return url.pathname;
  return KEPT_ON_OLD_HOST[url.pathname] ?? `/vpf${url.pathname}`;
}
