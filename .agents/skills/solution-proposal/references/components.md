# Component list

Use this as the starting inventory for SDX solution proposals. Confirm ownership and scope against the relevant repositories and current project documentation. Extend it when a ticket affects another component; it is not an exhaustive architecture catalog.

| System / component                             | Responsibility and impact to assess                                                                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Portal / provisioner-api                       | Integration/access APIs, request validation, policy and Cedar evaluation, canonical gateway resource generation, provisioning and reconciliation.     |
| Portal / feeder                                | Synchronization and ingestion of gateway/platform state; compatibility of changed resource fields and refresh behavior.                               |
| Portal / portal                                | Portal application services, persisted entities and association validation, catalog views, user workflows and approval UI.                            |
| Kong / jwt-keycloak                            | JWT verification, consumer identity matching and authenticated consumer context.                                                                      |
| Kong / token-exchange                          | Token exchange, verified scopes, audiences and provider privacy-zone scope handling.                                                                  |
| Kong / other plugins and gateway configuration | Route/service settings, ACLs, managed headers and other affected runtime behavior. Name the specific plugin where known.                              |
| Infrastructure / component pipeline           | Shared SDX access-point image used by CP and edges, paired chart publication, component release dependencies and artifact validation (`aps-devops/sdx/image`, `.github/workflows`). |
| Infrastructure / SDX control-plane chart | APS-5052 wrapper at `aps-devops/sdx/chart/sdx-kong-cp`; pins the image digest and Kong version. Implemented on the feature branch and verified by local Helm rendering. Deployment is pending. |
| SDX Catalogue UI | Public service discovery, signed-in member workflows, connection-request links, and trust views (`aps-devops/sdx/brochure-ui`). |
| Infrastructure / deployment configuration      | Terraform, Helm, images and environment configuration needed to deploy and operate affected services.                                                 |
| P2P Emulator | Development-only subject and Edge Runtime token generation, independent signing keys/JWKS, reusable profiles, browser authorization and test request headers (`aps-devops/sdx/p2p-emu`). |
| Keycloak                                       | OAuth clients, realms, issuers, client scopes, exchange permissions and identity mapping.                                                             |
| CSS                                            | External integration/client and access-request contracts, callbacks and client lifecycle. Distinguish APS-side compatibility from actual CSS changes. |
| Gateway Administration API (GWA)               | Gateway resource publication and control-plane interfaces, when affected.                                                                             |
| Documentation                                  | Operator or adopter guidance affected by changes to contracts, configuration or workflows.                                                            |

Portal is a system containing three components: **provisioner-api, feeder, portal**. Do not collapse them into a single "Portal" impact row. Keep conceptual concerns such as policy, identity or reconciliation within the owning component unless the project identifies them as separately deployed components.

## Component profiles

Read the applicable profile when assessing component impacts:

- [Portal / provisioner-api (Portal / provisioner)](portal-provisioner.md): responsibilities, capabilities, dependencies, dependents and source references.

## Inventory maintenance

Reviewed 22 October 2026 against local `api-services-portal/feeds`, `aps-devops/sdx/image/Dockerfile`, `api-serv-infra/terraform/modules/sdx/kong-cp.tf`, and live APS-5052. The image serves both CP and edges; the CP wrapper is a planned component. Reconcile confirmed additions and boundary changes into this shared list during proposal research, preserving identities and marking uncertainty. This is not a deployment assessment or a full review of all entries.

Reviewed 5 November 2026 for APS-5095 against `aps-devops/sdx/p2p-emu/{main.ts,auth.js,server/app.ts}`, `.github/workflows/p2p-emu.yaml`, `api-serv-infra/terraform/workspaces/gold/app-sdx-p2p-emu.tf`, and `artifacts/gwa-platform/dev/sdx-p2p-emu.yaml`. P2P Emulator is verified as implemented; deployment configuration exists, but live deployment and PCR onboarding are not asserted.

Reviewed 27 November 2026 for APS-5130 against `aps-devops/sdx/brochure-ui/{main.ts,chart.yaml}` and `api-serv-infra/terraform/workspaces/gold/app-sdx-brochure.tf`. The UI reads the Portal catalogue. The Gold Terraform workspace owns the managed test replica count.

Reviewed 27 November 2026 for APS-5052 against the live ticket, the feature branch’s `sdx/chart/sdx-kong-cp` and paired publication workflow, and `api-serv-infra/terraform/modules/sdx/kong-cp.tf`. The existing Terraform release is the deployment configuration owner.

Reviewed 8 December 2026 for APS-5204. Kong / other plugins and gateway configuration includes `trust-sign` for request and response edge-token signing (`kong-oss-plugins/plugins/trust-sign/src/handler.lua`). Portal / provisioner-api generates its runtime-group keyset configuration (`api-services-portal/provisioner-api/src/services/gateway-patterns/utils.ts`). SDX Catalogue UI owns the connection Customize dialog (`aps-devops/sdx/brochure-ui/pages/ConnectionsPage.tsx`). The P2P Emulator serves separate origin discovery and JWKS routes (`aps-devops/sdx/p2p-emu/server/app.ts`). Issuer propagation and SDX keyset discovery are proposed changes.

APS-5204 follow-up, 8 December 2026. Kong / other plugins and gateway configuration includes `trust-registry`, which serves per-keyset public JWKS. Portal / provisioner-api provisions the registry routes for runtime groups. Verified against `kong-oss-plugins/plugins/trust-registry/src/handler.lua` and `api-services-portal/provisioner-api/src/services/gateway-patterns/sdx-runtime-group.ts`. Runtime-group and environment issuer discovery is planned.
