import React from "react";
import {
  countBy,
  getOrgKeysets,
  loadActivity,
  loadOrganizationDetail,
  loadPublicBodyDetails,
  loadServices,
  loadSubsystems,
  ORGANIZATION_ACTIVITY_PAGE_SIZE,
} from "../data.ts";
import { config } from "../lib/config.ts";
import { OrgDetailPage } from "../pages/OrgDetailPage.tsx";
import type { SessionUser } from "../lib/auth.ts";
import { htmlResponse, notFound } from "./http.ts";

export async function handleOrganizationDetail(
  url: URL,
  user: SessionUser | null,
): Promise<Response> {
  const path = url.pathname;
  const orgName = decodeURIComponent(
    path.slice("/organizations/".length),
  );
  const org = await loadOrganizationDetail(orgName);
  if (!org || org.name !== orgName) return notFound();
  const [cards, orgKeys, activityResult, bodyResult] = await Promise.all([
    org.subsystems ?? loadLegacyCards(orgName),
    getOrgKeysets(org.member.memberClass, org.member.memberId),
    loadActivity(ORGANIZATION_ACTIVITY_PAGE_SIZE, 0, org.name)
      .then((activity) => ({ activity, activityError: null }))
      .catch((e: Error) => ({
        activity: [],
        activityError: `Activity feed unavailable: ${e.message}`,
      })),
    org.publicBodyId
      ? loadPublicBodyDetails(org.publicBodyId)
        .then(({ body, type }) => ({
          publicBody: body,
          publicBodyType: type,
          publicBodyError: null,
        }))
        .catch((e: Error) => ({
          publicBody: null,
          publicBodyType: null,
          publicBodyError: `Public body lookup failed: ${e.message}`,
        }))
      : null,
  ]);

  return htmlResponse(
    React.createElement(OrgDetailPage, {
      org,
      subsystems: cards,
      serviceCounts: Object.fromEntries(
        cards.map((card) => [card.clientId, card.serviceCount]),
      ),
      ...bodyResult,
      ...activityResult,
      activityPageSize: ORGANIZATION_ACTIVITY_PAGE_SIZE,
      orgKeys,
      config,
      currentPath: path,
      user,
    }),
  );
}

// Compatibility for Portal versions without includeSubsystems.
async function loadLegacyCards(orgName: string) {
  const subsystems = (await loadSubsystems()).filter((s) =>
    s.organization.name === orgName
  );
  if (!subsystems.length) return [];
  const counts = countBy(
    await loadServices(),
    (service) => service.subsystem.clientId,
  );
  return subsystems.map((s) => ({
    ...s,
    serviceCount: counts[s.clientId] ?? 0,
  }));
}
