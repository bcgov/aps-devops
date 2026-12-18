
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
