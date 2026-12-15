import assert from "node:assert/strict";
import { handleOrganizationDetail } from "./organization-detail.ts";
import { handleSubsystemDetail } from "./subsystem-detail.ts";
import { CatalogUnavailableError } from "../data.ts";

const member = { memberClass: "MIN", memberId: "ABC" };
const org = { name: "org", title: "Example", member };
const sub = { name: "API", clientId: "MIN.ABC.API", organization: org, member };
const orgUrl = new URL("http://localhost/organizations/org");
const subUrl = new URL("http://localhost/subsystems/MIN.ABC.API");

async function withCatalogue(
  reply: (url: URL) => Response,
  run: (calls: URL[]) => Promise<void>,
) {
  const original = globalThis.fetch;
  const calls: URL[] = [];
  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    calls.push(url);
    if (url.pathname.endsWith("/jwks.json")) {
      return Promise.resolve(Response.json({ keys: [] }));
    }
    return Promise.resolve(reply(url));
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("organization reads fresh cards, activity and keys without catalogue lists", async () => {
  let count = 0;
  await withCatalogue((url) => {
    if (url.pathname.endsWith("/activity")) {
      assert.equal(url.searchParams.get("organization"), "org");
      return Response.json([]);
    }
    assert.ok(url.pathname.endsWith("/organizations/org"));
    assert.equal(url.searchParams.get("includeSubsystems"), "true");
    return Response.json({
      ...org,
      subsystems: [{
        name: sub.name,
        clientId: sub.clientId,
        description: "Provider description",
        serviceCount: count++,
      }],
    });
  }, async (calls) => {
    for (const label of ["Client only", "1 service", "2 services"]) {
      const html = await (await handleOrganizationDetail(orgUrl, null)).text();
      assert.ok(html.includes(label));
      assert.ok(html.includes("Provider description"));
      assert.ok(html.includes('href="/subsystems/MIN.ABC.API"'));
    }
    assert.equal(calls.length, 9);
    assert.equal(
      calls.filter((u) => u.pathname.endsWith("/jwks.json")).length,
      3,
    );
  });
});

Deno.test("subsystem uses expanded services, including empty lists, and skips AsyncAPI specs", async () => {
  const service = {
    name: "EVENTS",
    version: "1",
    title: "Event stream",
    specVersion: "asyncapi=3",
    operations: [{
      operationId: "send",
      method: "publish",
      path: "/events",
      scopes: [],
    }],
  };
  for (const services of [[], [service]]) {
    await withCatalogue((url) => {
      assert.ok(url.pathname.endsWith("/subsystems/MIN.ABC.API"));
      assert.equal(url.searchParams.get("includeServices"), "true");
      return Response.json({ ...sub, services });
    }, async (calls) => {
      const html = await (await handleSubsystemDetail(subUrl, null)).text();
      assert.ok(
        html.includes(
          services.length ? service.title : "No services registered",
        ),
      );
      assert.equal(calls.length, 2);
    });
  }
});

Deno.test("missing details stop before related requests and outages stay distinct", async () => {
  await withCatalogue(
    () => Response.json({ message: "Organization not found" }, { status: 422 }),
    async (calls) => {
      assert.equal((await handleOrganizationDetail(orgUrl, null)).status, 404);
      assert.equal(
        (await handleSubsystemDetail(new URL("/subsystems/bad", subUrl), null))
          .status,
        404,
      );
      assert.equal(calls.length, 1);
    },
  );
  await withCatalogue(
    () => new Response(null, { status: 500 }),
    async (calls) => {
      await assert.rejects(
        handleSubsystemDetail(subUrl, null),
        CatalogUnavailableError,
      );
      assert.equal(calls.length, 1);
    },
  );
});
