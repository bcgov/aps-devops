import { renderToStaticMarkup } from "react-dom/server";
import { config } from "../lib/config.ts";
import { connectionTraffic, runQuery } from "../lib/metrics.ts";
import { MetricsPage } from "./MetricsPage.tsx";

Deno.test("ISA traffic matches the exact client and service for 30 daily counts", async () => {
  const originalFetch = globalThis.fetch;
  let params = new URLSearchParams();
  globalThis.fetch = (url) => {
    params = new URL(String(url)).searchParams;
    return Promise.resolve(
      Response.json({ status: "success", data: { result: [] } }),
    );
  };
  try {
    const traffic = await connectionTraffic("MIN.CLIENT.APP", "APSDEV.API.v1");
    if (
      params.get("query") !==
        'sum(increase(p2p_runtime_requests_total{client="MIN.CLIENT.APP",service="APSDEV.API.v1"}[1d]))'
    ) {
      throw new Error("Unexpected ISA query");
    }
    if (
      params.get("step") !== "86400" || traffic.dailyTimestamps.length !== 30
    ) {
      throw new Error("Expected 30 daily samples");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("Metrics shows both sources and counts shared services once", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url) => {
    const query = new URL(String(url)).searchParams.get("query")!;
    const runtime = query.includes("p2p_runtime_requests_total");
    if (!runtime && !query.includes("konglog_service_consumer_counter")) {
      throw new Error("Unexpected metrics query");
    }
    const services = runtime ? ["shared", "runtime-only"] : ["shared"];
    const result = services.map((service) => ({
      metric: { service, status: "200" },
      values: [[100, "1"]],
    }));
    return Promise.resolve(
      Response.json({ status: "success", data: { result } }),
    );
  };
  try {
    const html = renderToStaticMarkup(
      <MetricsPage
        config={config}
        currentPath="/metrics"
        konglogData={await runQuery("konglog_service_code", "24h")}
        runtimeData={await runQuery("p2p_runtime_service_code", "24h")}
      />,
    );
    if (
      !html.includes('id="chart-konglog"') ||
      !html.includes('id="chart-runtime"')
    ) {
      throw new Error("Missing metrics panel");
    }
    for (const source of ["Kong", "P2P"]) {
      if (!html.includes(`${source} Request Rate by Service and Status</h2>`)) {
        throw new Error(`Missing service and status grouping for ${source}`);
      }
    }
    if (
      !/id="stat-services"[^>]*>2</.test(html) ||
      !/id="stat-points"[^>]*>3</.test(html)
    ) {
      throw new Error("Expected two distinct services and three points");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
