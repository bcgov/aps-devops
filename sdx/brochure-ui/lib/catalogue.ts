import type { SiteConfig } from "../types.ts";

// Deployed site configs may still use the former service name.
function displayName(text: string): string {
  return text?.replace(/\bSDX(?:\/P2P)?\b/g, "P2P")
    .replace(/\bSecure Data Exchange\b/gi, "Peer-to-Peer");
}

export function catalogueConfig(config: SiteConfig): SiteConfig {
  const { site } = config;
  // Support existing development configs until they set bannerMessage directly.
  const bannerTitle = config.bannerTitle?.replace(
    /\s*\(Development Only\)\s*$/i,
    "",
  );
  const legacyNotice = bannerTitle !== config.bannerTitle
    ? "For internal development only."
    : undefined;
  return {
    ...config,
    bannerTitle: bannerTitle === "Secure Data Exchange"
      ? "Peer-to-Peer (P2P)"
      : bannerTitle && displayName(bannerTitle),
    bannerMessage: (config.bannerMessage ?? legacyNotice)?.trim() || undefined,
    site: {
      ...site,
      title: displayName(site.title),
      description: site.description ===
          "Directory of services in the BC Government Secure Data Exchange"
        ? "BC Government Peer-to-Peer (P2P) service directory"
        : displayName(site.description),
      subtitle: site.subtitle ===
          "Discover and connect with BC Government secure data exchange services"
        ? "Discover and connect with BC Government P2P services"
        : displayName(site.subtitle),
    },
  };
}
