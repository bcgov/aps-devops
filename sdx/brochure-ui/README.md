# SDX Brochure

## AI Prompt

- Look for files in current directory only
- Starting code should be in `main.ts` TypeScript file
- Pages can be organized as separate pages in a pages folder
- Components common across pages can be created under a components folder
- Use the design components from https://www2.gov.bc.ca/gov/content/digital/design-system/components
- Use Deno runtime
- Use `jsr:@std/yaml` for YAML handling
- Serve on port 8000
- Use latest tailwindcss
- Use latest React version

## Requirements

- Create a static website that is structured the same way as https://liityntakatalogi.suomi.fi/en_GB
- on the home page, can you find a nice background image that represents a secure data exchange
- Subsystems will come from https://api-gov-bc-ca.dev.api.gov.bc.ca/ds/api/sdx/v1/catalog/subsystems
- Organizations come from https://api-gov-bc-ca.dev.api.gov.bc.ca/ds/api/sdx/v1/catalog/organizations
- Instructions and Support can just be a link to https://developer.gov.bc.ca/docs/default/component/aps-infra-platform-docs/concepts/secure-data-exchange/
- Add a drill-down Organization detail page that mimics https://liityntakatalogi.suomi.fi/en_GB/organization/arek-oy
- Add a drill-down Subsystem detail page that mimics https://liityntakatalogi.suomi.fi/en_GB/dataset/prodpensionprovider
- Use Services from https://api-gov-bc-ca.dev.api.gov.bc.ca/ds/api/sdx/v1/catalog/services to provide the details about what services are available by a subsystem
- For the API service operations, can you group them by the tags and put the tags in alphabetical order
- for the operations, make sure that the METHOD is spaced so that the path is aligned the same as other rows
- within the tag group of operations, sort the operations by path
- The service description can be markdown - can you add markdown support on the description
- add a "copy to clipboard" for the sdx identifier
- make the "copy to clipboard" a component and include it for the service sdx identifier as well
- can the copy button be made more sutle where there is no "copy" text and it's just the icon within any borders and next to the text
- add an "Activity" page and on it use the pql_service_code.json to render the metric as a time-series graph
- add a selectable "refresh interval" (Off, 10s, 30s)
- after the refresh it resets to off -fix it so that stays on the setting before page refreshes
- for the services detail on the subsystem, there is a `"specVersion": "asyncapi=3.1.0"` property that can have a value of "openapi=xxx" or "asyncapi=xxx". Use this information to show whether it is an OpenAPI or AsyncAPI spec (and what version). And then provide the operations in a way that makes sense in a subscriber/producer model
- Create a new Trust page that gets the data from a JWKS registry (https://sdx.gov.bc.ca/.well-known/jwks.json) and outputs nice information about each JWK record. If the record has an x5c then display each cert in the chain, showing key data and show its validity.
- update the org details page so that the "subsystem" card has an indication of whether it is a  
  "client only" vs has related services.

### Iteration - design system review

Get a deep understanding of the UX design system at https://github.com/bcgov/design-system and at https://www2.gov.bc.ca/gov/content/digital/design-system/components and refactor the components and pages so that they conform to all the standards described in the design system.

It does not look like the design system was reviewed, for example the header is supposed to be background white (https://www2.gov.bc.ca/gov/content/digital/design-system/components/header)... do a better review

Use the following as sources:

- https://github.com/bcgov/design-system for ensuring the requirements for each component are satisfied
- Use the components and storybook described here https://designsystem.gov.bc.ca/react-components/?path=/docs/introduction--docs
- any component that is not in the design system, create as a custom component under "components/custom"
- for components that are in the design system, refactor to use it
- also make sure all the "accessibility" requirements are satisfied for each component

### Verification

- add to the activity log detail a "verification" - which will show various verification statuses (perhaps with a "security shield checkmark/cross")
  - put the display in its own component, and the logic in the lib folder
  - the verification will use the request/response header "X-Edge-Token" and "X-Entity-Sig"
  - "X-Entity-Sig" will use https://sdx.gov.bc.ca/keysets/sdx.org.min.citz/.well-known/jwks.json; the "sdx.org.min.citz" can be derived from the "X-Client-ID" in the case of it being in the request header, and service id if in response header. The Entity-Sig uses the signature of the X-Edge-Token JWT signature segment (3). Show an indication of result.
  - X-Edge-Token can be checked by looking in the token for the jwks_url and using that to validate the token using one of the public keys. Show an indication of result.
- for x-edge-token verification, use the "jwks_uri" instead. For the X-Entity-Sig, map the  
  `client:LAB.MIN.CITZ.SDG-FE` with the format `client:<env>.<memberclass>.<memberid>.<subsystem>`,  
  to `sdx.org.min.citz`, which is "sdx.org.<memberclass_lowercase>.<memberid_lowercase>"
- for X-Entity-Sig validation, check against each key in the jwks
- for the verification, check both request and response for X-Entity-Sig and X-Edge-Token and report  
  on them. Also if the jwk has the x5c, validate the certificate chain and report on "cert chain  
  pass"
- for each X-Entity-Sig verification, show the "O" of the leaf if there is a cert chain

## Running the Application

Build the client bundle first (only needed after changing anything under
`client/`, or once before the first run) — this is what mounts the real
`@bcgov/design-system-react-components` Header/Footer/Subheader in the
browser; see `client/entry.tsx`:

```sh
deno task build:client
```

```sh
deno run --allow-net --allow-read --allow-env --allow-write main.ts
```

### Tests

From this directory, use Deno 2.8.0 to run the same checks as CI:

```sh
deno check --frozen main.ts
deno task test
```

The test task uses the checked-in `fixtures/test-site.yaml` and runs without
network permissions. It does not require a local `config.yaml`.

### Docker

Build the production image:

```sh
docker build -t sdx-brochure-ui .
```

Run it — `config.yaml` is intentionally not baked into the image (it's
environment-specific and gitignored), so mount one over `/app/config.yaml`
at run time:

```sh
docker run --rm -p 5500:5500 \
  -v "$(pwd)/config-dev.yaml:/app/config.yaml:ro" \
  sdx-brochure-ui
```

The app listens on port `5500` by default; override with `-e PORT=xxxx`
(and adjust `-p` to match).

The Common SSO connection request entry point is controlled in `config.yaml`:

```yaml
connections:
  r1RequestUrl: "https://sso-requests.example.gov.bc.ca/"
```

Direct R0 requests remain available through the SDX API for tools such as Restish;
they are not exposed in this UI.

## Catalogue refresh

The brochure UI reads organizations, subsystems, and services from the Portal
HTTP API. Configure the same Redis instance and catalogue key on every replica
of a deployment. The shared Redis hash holds the three lists for up to 60
seconds. Each list is filled on demand. Public-body records and types are cached
in each pod and invalidated along with the shared catalogue. JWKS and keysets
retain their own expiry.

| Variable | Value |
| --- | --- |
| `SDX_CATALOG_REDIS_URL` | Redis primary URL (`redis://` or `rediss://`). Supply it from a Kubernetes Secret. Unset disables Redis and the internal listener. |
| `SDX_CATALOG_REDIS_KEY` | Defaults to `sdx:catalogue:v1`. Give deployments using different Portal APIs distinct keys when they share Redis. The Pub/Sub channel is the key with `:refresh` appended. |
| `SDX_CATALOG_REFRESH_PORT` | Internal HTTP listener port. Defaults to `8001`, matching the checked-in Helm values. |
| `SDX_CATALOG_REFRESH_PERIOD_SECONDS` | Optional whole-second interval for pod-local refresh while Redis is disabled or the subscriber is disconnected. Unset or `0` uses request-time reads during that time. |
| `SDX_API_BASE` | Catalogue HTTP API for the same Portal environment. |

Send `POST /refresh` to the ClusterIP service on port `8001`, for example
`curl -fsS -X POST http://sdx-brochure:8001/refresh` from an authorized pod.
The endpoint returns `204` after Redis deletes the catalogue key and publishes
the invalidation atomically, or `503` if Redis cannot complete the operation.
Each replica subscribes to the channel and drops its local catalogue state on
notification and reconnect. Requests refill the lists from the Portal API as
needed. An API request started before deletion cannot repopulate the deleted
snapshot.

Keep the public Route or ingress on the `http` service port. Where network
policies are managed, permit the calling Portal workload to reach TCP `8001`
and permit the UI pods to reach Redis. The Redis account needs access to the
catalogue key and channel, including permission to evaluate the cache scripts,
delete the key, and publish and subscribe. Portal Activity integration is
tracked separately.

## Deployment

```sh
helm upgrade --install sdx-brochure \
 --set fullnameOverride=sdx-brochure \
 -f chart.yaml -f .values-dev.yaml \
bcgov/generic-api
```

The ISA traffic chart needs a metrics source with at least 30 days of history.
`ISA_PROMETHEUS_URL` points it at Thanos Query in the Helm deployment, while
`PROMETHEUS_URL` serves the live Metrics page. Existing deployments that point
`PROMETHEUS_URL` at the in-cluster `thanos-prom-prometheus-server` service
automatically use the sibling `thanos-query:9090` service for ISA traffic.

### Test

```sh
helm upgrade -n b8840c-test --install sdx-brochure \
 --set fullnameOverride=sdx-brochure \
 -f chart.yaml -f .values-test.yaml -f values-test.yaml \
bcgov/generic-api
```

### Production

```sh
helm upgrade -n b8840c-prod --install sdx-brochure \
 --set fullnameOverride=sdx-brochure \
 -f chart.yaml -f .values-prod.yaml \
bcgov/generic-api
```

Organization signing setup is available on each available runtime group. Setup
(or Renew) opens a dialog with Create a CSR and Install Certificate tabs. The
CSR can be copied and sent to the APS team; installation only requires pasting
the signed certificate and any intermediate certificates.

Configure `environments[].signing_root_ca_pem` in `config.yaml` with the trusted
root CA PEM for that exact runtime-group environment ID. The server supplies it
to the member API; the browser cannot override it. Installation reports a
configuration error if no root CA is configured. See
`samples/signing-environments.yaml` for certificates from the organization
signing guide, and merge them into the appropriate environment entries for your
deployment. Restart brochure-ui after changing configuration.

Before installing a certificate, brochure-ui retrieves the organization key set
for the environment and shows the registered edge runtimes. The user must
confirm the addition or replacement. It matches runtime certificates using the
organization/environment DNS SAN, replaces that runtime’s certificate, retains
the other certificate chains, and publishes the complete set. The server reads
the registry again on confirmation and requires another review if it changed.
Unrecognized certificates or registry errors stop the update rather than
assuming an empty set. Removal also retains certificates for other runtimes.
The upstream API has no conditional-write support, so concurrent updates after
the final registry read still require coordination.

Organization trust key sets offer **Verify Response** for consumers checking a provider’s response. Paste
`X-Edge-Token` and `X-Entity-Sig`, then select
**Check**. The dialog reuses Traffic’s signature and certificate-chain verifier
and displays each check plus Verified or Failed verification. The selected key
set fixes the organization and environment. Edge JWT `jwks_uri` values must
match that environment’s configured `jwks_urls`, or an edge key-set endpoint
under its configured `org_keysets_url`. Response header values are not logged.


### Privacy Zone directories

Set `privacy_zones_url` on each environment in `config.yaml` to override the JSON directory used to resolve privacy zone names in the Information Sharing Agreement.

| Environment | Default directory |
| --- | --- |
| Production | https://id.gov.bc.ca/oauth2/privacy-zones |
| Test and other non-production environments | https://idtest.gov.bc.ca/oauth2/privacy-zones |
| `apsdev` | https://idsit.gov.bc.ca/oauth2/privacy-zones |
