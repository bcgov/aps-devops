import { strict as assert } from "node:assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Nav } from "../components/Nav.tsx";
import { AppChrome } from "../client/AppChrome.tsx";
import { HomePage } from "../pages/HomePage.tsx";
import { catalogueConfig } from "./catalogue.ts";
import { handleAbout } from "../handler/about.ts";
import { handleHelp } from "../handler/help.ts";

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
  assert.equal(updated.site.title, "P2P Catalogue");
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

Deno.test("About and Help use P2P branding and link to the documentation", async () => {
  for (const handler of [handleAbout, handleHelp]) {
    const html = await handler(null).text();
    assert.match(html, /About the P2P Catalogue/);
    assert.match(html, /BC P2P Catalogue<\/title>/);
    assert.doesNotMatch(html, /\bSDX\b|Secure\s+Data\s+Exchange/);
    assert.match(html, /P2P documentation/);
    const docs =
      "https://developer.gov.bc.ca/docs/default/component/peer-to-peer-techdocs/";
    assert.equal(html.split('href="' + docs + '"').length - 1, 2);
    assert.ok(html.includes("&quot;docsUrl&quot;:&quot;" + docs));
  }
});

Deno.test("Home uses P2P branding for custom deployment copy and the About link", () => {
  const config = catalogueConfig({
    site: {
      title: "SDX",
      description: "Explore Secure Data Exchange",
      subtitle: "Browse SDX services",
    },
    bannerTitle: "API Programme Services SDX/P2P (Development Only)",
    support_url: "",
  });
  assert.equal(
    config.bannerTitle,
    "API Programme Services P2P",
  );
  assert.equal(config.bannerMessage, "For internal development only.");
  const html = renderToStaticMarkup(React.createElement(HomePage, {
    config,
    currentPath: "/",
    subsystems: [],
    organizations: [],
    services: [],
  }));
  assert.match(html, /Explore Peer-to-Peer/);
  assert.match(html, /Browse P2P services/);
  assert.match(html, /About the P2P Catalogue/);
  assert.doesNotMatch(html, /\bSDX\b|Secure\s+Data\s+Exchange/);
});

Deno.test("optional notice appears between header and navigation before and after client mount", () => {
  const base = {
    site: { title: "P2P", description: "", subtitle: "" },
    support_url: "",
  };
  for (const message of [undefined, "   ", "  Test environment  "]) {
    const { bannerMessage } = catalogueConfig({
      ...base,
      bannerMessage: message,
    });
    const server = renderToStaticMarkup(React.createElement(Nav, {
      currentPath: "/",
      bannerMessage,
    }));
    const props = JSON.parse(
      server.match(/data-bcds-props="([^"]+)"/)![1].replaceAll("&quot;", '"'),
    );
    const client = renderToStaticMarkup(React.createElement(AppChrome, props));
    for (const html of [server, client]) {
      if (message?.trim()) {
        assert.ok(
          html.includes(
            '</header><div class="sdx-banner-message">Test environment</div><nav',
          ),
        );
      } else {
        assert.ok(html.includes("</header><nav"));
      }
    }
  }
});
