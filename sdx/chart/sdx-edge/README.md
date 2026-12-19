
## Multiple instances in one namespace (APS-5235)

The defaults preserve existing releases. For an additional instance, give both
edge releases a unique suffix and keep the logical edge ID explicit:

```yaml
# Release share0-bct (use pzgw-bct with edgeId: pzgw for the second edge)
instanceSuffix: bct
edgeId: share0
environment: bct
route:
  host: share0.bct.apsdev.servers.sdx
```

Use the same `instanceSuffix` for all edges sharing a control plane and CA.
`share0-bct` owns shared resources; set `shared.rbac`, `shared.ca_secret`,
`shared.fluentbit.enabled` and `shared.prometheus.enabled` to false on `pzgw-bct`,
as for the existing pzgw/share0 pair. Repeat with `bc` for the second instance.

Explicitly override `sdx_control_url_by_env`, `client_ca_url_by_env`,
`sdx_aggregator_url_by_env` and `prom_remote_write.url_by_env` for the logical
environment: the built-in BCT/BC endpoints belong to production. Infrastructure
supplies these development overrides. The suffix isolates shared names, pod
selectors, certificate jobs, CA secrets and collectors. `edgeId` preserves
`SDX_EDGE_ID` and the GWA runtime-group label independently of the Helm release.

Point each control plane's HTTP log plugin to its own
`sdx-log-aggregator-<suffix>:24224`. Bootstrap each instance with its own CA and
cluster/edge certificates. Do not rename an existing live release or reuse its
CA secrets as part of an additive deployment.

Run `python3 sdx/chart/sdx-edge/ci/instances.py` from the repository root to check
coexistence of the legacy stack plus both new instances (Helm and PyYAML needed).

For edge-terminated public PZGW routes, set `publicHttpIngress: true`. This adds
port 8000 only to that edge's ingress policy, restricted to namespaces labelled
`network.openshift.io/policy-group=ingress`. Other edges retain TLS-only ingress.

`tls.additional_ca` appends private upstream server roots to the existing public
CA bundle. The bundle checksum restarts Kong, Fluent Bit and Prometheus when
this input changes. Receiver-side client trust must separately include each
instance's root CA.

Suffixed instances create certificate service accounts and roles per edge,
including when `shared.rbac` is false. Renewal can only get/patch that edge's
existing client/server secrets and restart its own deployment (plus its owned
Fluent Bit collector). It cannot create or delete secrets; bootstrap must have
created the live secrets first. Bootstrap/promotion can get/patch only the
edge's live/staged secrets and, for the shared-resource owner, its instance CA
secret. They cannot delete secrets or modify other instances' existing resources.
Bootstrap retains a separate namespace-wide secret **create** permission because
Kubernetes RBAC cannot constrain create by `resourceNames`. This is not a hard
security boundary between tenants in the namespace. Empty-suffix legacy RBAC
and renewal behavior are unchanged.
