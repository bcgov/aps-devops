import { strict as assert } from "node:assert";
import { catalogueConfig, redirectLegacyHost } from "./catalogue.ts";
import { handleAbout } from "../handler/about.ts";
import { handleHelp } from "../handler/help.ts";

Deno.test("legacy catalogue redirects to HTTPS and preserves paths and queries", () => {
  for (
    const path of [
      "/",
      "/subsystems/a%2Fb?env=test&env=prod",
      "//other.example/help",
    ]
  ) {
    const response = redirectLegacyHost(
      new URL("http://sdx.gov.bc.ca:8000" + path),
    );
    assert.equal(response?.status, 308);
    assert.equal(
      response.headers.get("location"),
      "https://p2p.api.gov.bc.ca" + path,
    );
  }
  for (
    const host of [
      "p2p.api.gov.bc.ca",
      "localhost:5500",
      "sdx.gov.bc.ca.example",
    ]
  ) {
    assert.equal(redirectLegacyHost(new URL("https://" + host)), null);
  }
});

Deno.test("deployment copy uses P2P while preserving custom headings", () => {
  const config = {
    site: {
      title: "SDX Catalogue",
      description:
        "Directory of services in the BC Government Secure Data Exchange",
      subtitle:
        "Discover and connect with BC Government secure data exchange services",
    },
    bannerTitle: "Secure Data Exchange",
    support_url: "",
  };
  const updated = catalogueConfig(config);
  assert.equal(updated.bannerTitle, "Peer-to-Peer (P2P)");
  assert.match(updated.site.description, /P2P/);
  assert.match(updated.site.subtitle, /P2P/);
  assert.equal(
    catalogueConfig({ ...config, bannerTitle: "SDX (Playground)" }).bannerTitle,
    "P2P (Playground)",
  );
  const custom = {
    ...updated,
    bannerTitle: "Example",
    site: { ...updated.site, description: "Custom directory" },
  };
  assert.deepEqual(catalogueConfig(custom), custom);
});

Deno.test("About and Help retain SDX Catalogue and link to P2P in content and footer", async () => {
  for (const handler of [handleAbout, handleHelp]) {
    const html = await handler(null).text();
    assert.match(html, /SDX Catalogue/);
    assert.match(html, /P2P documentation/);
    const docs =
      "https://developer.gov.bc.ca/docs/default/component/peer-to-peer-techdocs/";
    assert.equal(html.split('href="' + docs + '"').length - 1, 2);
    assert.ok(html.includes("&quot;docsUrl&quot;:&quot;" + docs));
  }
});
