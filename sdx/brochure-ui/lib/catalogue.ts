import type { SiteConfig } from "../types.ts";

export function redirectLegacyHost(url: URL): Response | null {
  if (url.hostname !== "sdx.gov.bc.ca") return null;
  const target = new URL("https://p2p.api.gov.bc.ca");
  target.pathname = url.pathname;
  target.search = url.search;
  return Response.redirect(target, 308);
}

// Existing deployments supply their own banner and hero copy. Keep custom
// text intact while the deployment configs move to the new service name.
export function catalogueConfig(config: SiteConfig): SiteConfig {
  const banners = new Map([
    ["Secure Data Exchange", "Peer-to-Peer (P2P)"],
    ["SDX (Playground)", "P2P (Playground)"],
    [
      "API Programme Services SDX/P2P (Development Only)",
      "API Programme Services P2P (Development Only)",
    ],
  ]);
  const { site, bannerTitle } = config;
  return {
    ...config,
    bannerTitle: banners.get(bannerTitle ?? "") ?? bannerTitle,
    site: {
      ...site,
      description: site.description ===
          "Directory of services in the BC Government Secure Data Exchange"
        ? "BC Government Peer-to-Peer (P2P) service directory"
        : site.description,
      subtitle: site.subtitle ===
          "Discover and connect with BC Government secure data exchange services"
        ? "Discover and connect with BC Government P2P services"
        : site.subtitle,
    },
  };
}
