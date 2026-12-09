# Component profile: Portal / provisioner

| Attribute | Value |
| --- | --- |
| Canonical inventory name | Portal / provisioner-api |
| Aliases | Portal / provisioner; Provisioner API |
| Repository / source | `bcgov/api-services-portal`, `provisioner-api/` |
| Runtime | TypeScript on Node.js; Fastify HTTP service; TypeBox validation; OpenAPI 3.1 |
| Reviewed | 14 October 2026; local checkout, not a production-state assessment |

## Purpose and boundary

The provisioner translates SDX connection requests and reusable patterns into policy-checked resources, then dispatches them to the services that own those resources. It supports partner access-request workflows, gateway configuration queries, and runtime-group certificate operations. It reports provisioning results and activity back to the platform.

It is a control-plane coordinator. Portal/SDX APIs own business records and approval workflows; GWA publishes gateway resources; Kong executes request-time security. The provisioner does not proxy normal consumer-to-provider traffic. Persistence is delegated to upstream services rather than treated as a provisioner-owned database.

## Key capabilities

| Capability | What it does | Main implementation area |
| --- | --- | --- |
| Partner access requests | Receives integration access requests, resolves subsystem/service metadata, validates requests and exposes allowed-service information. | `routes/integrationAccess.ts`; `services/integration-access-service.ts` |
| Connection resource lifecycle | Handles preview, apply, diff and delete; produces resource results and provisioning status. Preview returns generated resources without dispatch. | `controllers/connections-controller.ts`; `routes/connections.ts` |
| Pattern evaluation | Builds provider-specific resource sets from connection inputs, service metadata and gateway patterns. | `services/patterns-evaluator.ts`; `services/gateway-patterns/` |
| Policy evaluation | Evaluates configuration against Cedar policy before generating/dispatching managed resources. Policy-specific behavior belongs here rather than in adopter configuration. | `services/policy-service.ts`; `services/policies/` |
| Resource dispatch | Routes APS directory, SDX subsystem/specification, GWA gateway and CSS allowed-service resources to the appropriate provider. | `services/resource-dispatcher.ts`; provider services |
| Gateway inspection | Retrieves namespace/gateway configuration and associated resource information. | `controllers/gateway-controller.ts`; `services/gateway-admin-service.ts` |
| Runtime-group operations | Requests edge CSR generation and environment-specific certificate-signing tokens; derives certificate identity from owned runtime-group metadata. | `services/sdx-operator-service.ts`; `services/ca-token-service.ts` |
| Status and activity | Reports provisioning progress/failure and activity through the feed client so the platform can reflect the result. | `services/connection-status-service.ts`; `services/activity-service.ts` |
| API contracts and diagnostics | Publishes generated API documentation, validates payloads and emits structured service logs/errors. | `app.ts`; `schemas/`; `plugins/error-handler.ts` |

## Dependencies

Dependencies are services, configuration or libraries the provisioner consumes. A service may also be a caller of the provisioner in a different flow.

| Dependency | Why it is needed | Relationship / impact considerations |
| --- | --- | --- |
| Portal / portal: APS and SDX APIs | Read directory/catalogue, subsystem, connection and runtime-group records; perform supported resource operations. | Authoritative business data and API contracts; unavailable or inconsistent data can prevent provisioning. |
| Portal / feeder | Submit activity and provisioning-status updates; support directory/feed operations. | Separate reporting/ingestion dependency; assess whether a failure occurs before or after external resources have changed. |
| Gateway Administration API (GWA) | Inspect and publish gateway services, consumers, keys and other gateway resources. | Environment-specific endpoint/identity configuration and publication semantics. |
| CSS | Deliver allowed-service provisioning snapshots. | Optional integration configuration; the documented unconfigured path skips CSS dispatch with a warning. |
| SDX operator / edge management endpoint | Generate runtime-group CSRs. | Uses runtime-group metadata and environment configuration to select the target. |
| Certificate authority token service (step-ca) | Obtain one-time certificate-signing tokens. | Selects the configured CA for the requested environment; subject/SANs derive from runtime-group data. |
| OAuth/OIDC authorization services and signing keys | Authenticate supported outbound service clients. | Token endpoints, client identity and protected signing-key configuration; never include key material in profiles. |
| Deployment/environment configuration | Select provider endpoints and environment-specific behavior. | Mounted configuration and environment variables must agree with deployed service contracts. |
| Cedar WASM and bundled patterns/policies | Evaluate policy and build resources. | Local code/library dependency, not a separately deployed policy server in the inspected implementation. |

## Dependents

Dependents are callers or workflows that rely on the provisioner. Distinguish direct API consumers from indirect beneficiaries.

| Dependent | How it relies on the provisioner | Relationship |
| --- | --- | --- |
| Portal / portal services and workflows | Invoke pattern/connection processing, gateway queries and runtime-group CSR/certificate-token operations through `ProvisionerService`. | Direct caller |
| CSS / partner integration workflows | Discover integration access information, submit access requests and receive provisioned allowed-service snapshots. | Partner API workflow; deployment routing/authentication must be checked separately |
| Operators and maintenance tooling | Preview, apply, compare, delete or reconcile managed configuration and inspect failures. | Operational caller/workflow |
| SDX providers, consumers and Access Managers | Depend on approved connections becoming correctly provisioned and status being visible through platform APIs/UI. | Indirect users; not necessarily direct provisioner API callers |
| Kong data-plane configuration | Depends on generated resources reaching GWA correctly before runtime enforcement can work. | Indirect configuration dependent; request traffic does not pass through the provisioner |

## Interfaces and operational considerations

- The inspected `app.ts` registers application routes under `/v1`, including connections, patterns, integrations, gateways and runtime groups, and serves reference documentation under `/docs`. External ingress prefixes may differ. The README contains older endpoint examples; verify exact paths in route registration and deployment configuration.
- Provisioning spans multiple remote systems. Treat per-resource failures and partial publication explicitly; do not assume a distributed transaction or automatic rollback.
- Approval, caller authorization, policy validation and runtime enforcement are separate boundaries. Do not infer complete inbound authentication enforcement merely from an OpenAPI security declaration.
- For solution proposals, assess API compatibility, policy/pattern changes, configuration, partial-failure behavior, reconciliation of existing resources and downstream plugin readiness.

## Evidence and maintenance

Primary sources from the API Services Portal repository:

- [Service composition](https://github.com/bcgov/api-services-portal/blob/dev/provisioner-api/src/services/index.ts)
- [Application and route registration](https://github.com/bcgov/api-services-portal/blob/dev/provisioner-api/src/app.ts)
- [Connection orchestration](https://github.com/bcgov/api-services-portal/blob/dev/provisioner-api/src/controllers/connections-controller.ts)
- [Portal caller](https://github.com/bcgov/api-services-portal/blob/dev/src/services/provisioner/provisioner-service.ts)
- [Certificate token service](https://github.com/bcgov/api-services-portal/blob/dev/provisioner-api/src/services/ca-token-service.ts)
- [Provisioner README](https://github.com/bcgov/api-services-portal/blob/dev/provisioner-api/README.md)

Refresh this profile when component responsibilities, provider clients, public contracts or deployment boundaries change. Prefer executable wiring and current routes over stale README examples. Ticket proposals and unmerged designs are not evidence that a capability is deployed.
