import React from "react";
import {
  attachOperationTags,
  fetchSubsystemDetail,
  getSubsystemKeysets,
  loadServices,
} from "../data.ts";
import { config } from "../lib/config.ts";
import { SubsystemDetailPage } from "../pages/SubsystemDetailPage.tsx";
import { getClientDetail, SdxApiError } from "../lib/connections.ts";
import type { SessionUser } from "../lib/auth.ts";
import { htmlResponse, notFound, requireAuth } from "./http.ts";

export async function handleSubsystemDetail(
  url: URL,
  user: SessionUser | null,
): Promise<Response> {
  const path = url.pathname;
  const clientId = decodeURIComponent(
    path.slice("/subsystems/".length),
  );
  const subsystem = await fetchSubsystemDetail(
    clientId,
    "includeAccess=true&includeServices=true",
  );
  if (!subsystem || subsystem.clientId !== clientId) return notFound();
  const [subsystemKeys, subsystemServices] = await Promise.all([
    getSubsystemKeysets(clientId),
    (async () => {
      // Older Portal deployments omit the expansion, including on dev.
      const services = subsystem.services ?? (await loadServices()).filter(
        (service) => service.subsystem.clientId === clientId,
      );
      await attachOperationTags(services);
      return services;
    })(),
  ]);
  return htmlResponse(
    React.createElement(SubsystemDetailPage, {
      subsystem,
      services: subsystemServices,
      subsystemKeys,
      config,
      currentPath: path,
      user,
    }),
  );
}

export async function handleSubsystemApi(
  req: Request,
  url: URL,
  user: SessionUser | null,
): Promise<Response> {
  const path = url.pathname;
  const gate = requireAuth(req, user);
  if (gate) return gate;
  const clientId = decodeURIComponent(
    path.slice("/api/subsystems/".length),
  );
  const subsystem = await fetchSubsystemDetail(clientId, "");
  if (!subsystem || subsystem.clientId !== clientId) return notFound();
  try {
    const detail = await getClientDetail(
      subsystem.organization.name,
      subsystem.name,
      { accessToken: user!.accessToken },
    );
    return Response.json(
      { ...subsystem, ...detail },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    const status = e instanceof SdxApiError ? e.status : 502;
    return new Response((e as Error).message, {
      status,
      headers: { "content-type": "text/plain" },
    });
  }
}
