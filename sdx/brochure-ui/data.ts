import type {
  ActivityRecord,
  JwksData,
  Organization,
  ResourceScope,
  Service,
  ServiceDetail,
  Subsystem,
} from "./types.ts";
import {
  ENVIRONMENTS,
  JWKS_URLS_BY_ENV,
  ORG_KEYSETS_URL_BY_ENV,
} from "./lib/environments.ts";
import { keysForKeyset } from "./lib/keysets.ts";
import { loadJwks } from "./lib/jwks.ts";
import {
  getPublicBody,
  getPublicBodyTypes,
  resolvePublicBodyType,
} from "./lib/public-bodies.ts";

const SDX_API_BASE = Deno.env.get("SDX_API_BASE") ??
  "https://api-gov-bc-ca.dev.api.gov.bc.ca/ds/api/sdx/v1/catalog";
const LOG_STREAM_URL = Deno.env.get("LOG_STREAM_URL") ??
  "https://pubsub-b8840c-dev.apps.gold.devops.gov.bc.ca/sdx/messages?history=10";
// Trust-registry JWKS sources are configured per environment in config.yaml
// (environments[].jwks_urls), each tagged with its environment id. Setting the
// JWKS_URL env var overrides config with a flat, env-agnostic comma-separated
// list (legacy/emergency escape hatch).
const JWKS_ENV_OVERRIDE = Deno.env.get("JWKS_URL");
const JWKS_SOURCES: { url: string; environment?: string }[] = JWKS_ENV_OVERRIDE
  ? JWKS_ENV_OVERRIDE.split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .map((url) => ({ url }))
  : ENVIRONMENTS.flatMap((env) =>
    (JWKS_URLS_BY_ENV[env.id] ?? []).map((url) => ({
      url,
      environment: env.id,
    }))
  );
const SUBSYSTEMS_API = `${SDX_API_BASE}/subsystems`;
const ORGANIZATIONS_API = `${SDX_API_BASE}/organizations`;
const SERVICES_API = `${SDX_API_BASE}/services`;
const SCOPES_API = `${SDX_API_BASE}/scopes`;
const ACTIVITY_API = `${SDX_API_BASE}/activity`;
export const ACTIVITY_PAGE_SIZE = 20;
export const ORGANIZATION_ACTIVITY_PAGE_SIZE = 5;

export async function loadActivity(
  first = 20,
  skip = 0,
  organization?: string,
): Promise<ActivityRecord[]> {
  const params = new URLSearchParams({
    first: String(first),
    skip: String(skip),
  });
  if (organization) {
    params.set("organization", organization);
  }
  const res = await fetch(`${ACTIVITY_API}?${params}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? (data as ActivityRecord[]) : [];
}

export async function loadScopes(): Promise<ResourceScope[]> {
  const res = await fetch(SCOPES_API);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? (data as ResourceScope[]) : [];
}

async function fetchDetail<T>(
  base: string,
  id: string,
  query: string,
): Promise<T | null> {
  if (!id || id === "." || id === "..") return null;
  const url = new URL(base + "/" + encodeURIComponent(id));
  url.search = query;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (response.status === 404) return null;
    if (response.status === 422) {
      const { message } = await response.json();
      if (
        /^(Organization|Subsystem) .*not found$/.test(message) ||
        message === "Member class does not matchh"
      ) return null;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (base === ORGANIZATIONS_API && data?.name && !data.member) return null;
    if (!data?.name || !data.member) {
      throw new Error("Invalid catalogue detail");
    }
    return data;
  } catch (cause) {
    throw new CatalogUnavailableError(`Failed to load ${url}`, { cause });
  }
}

export function loadOrganizationDetail(name: string) {
  return fetchDetail<
    Organization & { subsystems?: (Subsystem & { serviceCount: number })[] }
  >(
    ORGANIZATIONS_API,
    name,
    "includeAccess=true&includeSubsystems=true",
  );
}

export function fetchSubsystemDetail(
  clientId: string,
  query = "includeAccess=true",
) {
  if (!/^[^.]+\.[^.]+\.[^.]+$/.test(clientId)) return Promise.resolve(null);
  return fetchDetail<Subsystem & { services?: ServiceDetail[] }>(
    SUBSYSTEMS_API,
    clientId,
    query,
  );
}

export function createSubsystemDetailLoader(subsystems: Subsystem[]) {
  const partyDetails = new Map<string, Promise<Subsystem | undefined>>();
  function loadParty(partyId?: string): Promise<Subsystem | undefined> {
    if (!partyId) return Promise.resolve(undefined);
    const existing = partyDetails.get(partyId);
    if (existing) return existing;
    const pending = (async () => {
      const summary = subsystems.find((item) => item.clientId === partyId);
      if (!summary || summary.access !== undefined) return summary;
      const detail = await fetchSubsystemDetail(partyId).catch(() => null);
      return Array.isArray(detail?.access)
        ? { ...summary, access: detail.access }
        : summary;
    })();
    partyDetails.set(partyId, pending);
    return pending;
  }
  return loadParty;
}

export class CatalogUnavailableError extends Error {}

async function fetchCatalogList<T>(url: string): Promise<T[]> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("expected a list");
    return data as T[];
  } catch (cause) {
    throw new CatalogUnavailableError(`Failed to load ${url}`, { cause });
  }
}

export const loadSubsystems = () => fetchCatalogList<Subsystem>(SUBSYSTEMS_API);
export const loadOrganizations = () =>
  fetchCatalogList<Organization>(ORGANIZATIONS_API);
export const loadServices = () => fetchCatalogList<Service>(SERVICES_API);

export async function loadPublicBodyDetails(id: string) {
  const body = await getPublicBody(id);
  const type = body?.typeId
    ? resolvePublicBodyType(await getPublicBodyTypes(), body.typeId)
    : null;
  return { body, type };
}

export function countBy<T>(
  items: T[],
  key: (item: T) => string,
): Record<string, number> {
  const counts: Record<string, number> = Object.create(null);
  for (const item of items) {
    const id = key(item);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export function getJwks(sources = JWKS_SOURCES): Promise<JwksData[]> {
  return Promise.all(
    sources.map(async ({ url, environment }) => {
      const data = await loadJwks(url).catch((e): JwksData => ({
        url,
        fetchedAt: new Date().toISOString(),
        keys: [],
        error: (e as Error).message,
      }));
      return environment ? { ...data, environment } : data;
    }),
  );
}

// Fetch a keyset by its dotted id from the given registry base URL. Resolves to
// null when the registry has no such keyset (404); other failures resolve to a
// JwksData carrying the error.
async function getKeyset(
  keysetId: string,
  baseUrl: string,
): Promise<JwksData | null> {
  const url = `${baseUrl}/${
    encodeURIComponent(keysetId)
  }/.well-known/jwks.json`;

  try {
    return await loadJwks(url);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "HTTP 404") return null;
    return {
      url,
      fetchedAt: new Date().toISOString(),
      keys: [],
      error: msg,
    };
  }
}

interface EnvKeyset {
  environment: string;
  source: string;
  keys: JwksData["keys"];
}

// Org and subsystem keysets are both published per environment, with a trailing
// `.<environment>` segment on the keyset id (e.g. `sdx.org.usr.janis.dev`,
// `sdx.sys.usr.janis.my-res-svc.dev`). Probe each known environment for the
// given id prefix and keep the ones that resolve with keys.
async function getKeysetsByEnvironment(
  prefix: string,
): Promise<EnvKeyset[]> {
  const results = await Promise.all(
    ENVIRONMENTS.map(async (env): Promise<EnvKeyset | null> => {
      const baseUrl = ORG_KEYSETS_URL_BY_ENV[env.id];
      if (!baseUrl) {
        // Deployments may configure only aggregate Trust registry sources.
        // Those already contain the published org/subsystem keys.
        const sources = await getJwks(
          JWKS_SOURCES.filter((s) =>
            !s.environment || s.environment === env.id
          ),
        );
        const matches = sources.flatMap((source) => {
          const keys = keysForKeyset(source.keys, prefix, env.id);
          return keys.length ? [{ source: source.url, keys }] : [];
        });
        if (!matches.length) return null;
        return {
          environment: env.id,
          source: matches[0].source,
          keys: matches[0].keys,
        };
      }
      const data = await getKeyset(`${prefix}.${env.id}`, baseUrl);
      if (!data || data.error || data.keys.length === 0) {
        return null;
      }
      return {
        environment: env.id,
        source: data.url,
        keys: data.keys,
      };
    }),
  );
  return results.filter((r): r is EnvKeyset => r !== null);
}

export function getSubsystemKeysets(clientId: string): Promise<EnvKeyset[]> {
  return getKeysetsByEnvironment(`sdx.sys.${clientId.toLowerCase()}`);
}

export function getOrgKeysets(
  memberClass: string,
  memberId: string,
): Promise<EnvKeyset[]> {
  return getKeysetsByEnvironment(
    `sdx.org.${memberClass.toLowerCase()}.${memberId.toLowerCase()}`,
  );
}

async function fetchOasTags(
  serviceName: string,
  signal: AbortSignal,
): Promise<Map<string, string[]>> {
  const tagsByOpId = new Map<string, string[]>();
  try {
    const res = await fetch(
      `${SERVICES_API}/${encodeURIComponent(serviceName)}/oas-spec`,
      { signal },
    );
    if (!res.ok) return tagsByOpId;
    const spec = await res.json();
    const paths = spec?.paths;
    if (!paths || typeof paths !== "object") {
      return tagsByOpId;
    }
    for (
      const pathItem of Object.values(paths) as Record<
        string,
        unknown
      >[]
    ) {
      if (!pathItem || typeof pathItem !== "object") {
        continue;
      }
      for (
        const op of Object.values(pathItem) as Record<
          string,
          unknown
        >[]
      ) {
        if (!op || typeof op !== "object") continue;
        const opId = op.operationId;
        const tags = op.tags;
        if (
          typeof opId === "string" &&
          Array.isArray(tags)
        ) {
          tagsByOpId.set(
            opId,
            tags.filter(
              (t): t is string => typeof t === "string",
            ),
          );
        }
      }
    }
  } catch {
    // ignore — service may not expose an OpenAPI spec (e.g. AsyncAPI)
  }
  return tagsByOpId;
}

export async function attachOperationTags(
  services: ServiceDetail[],
): Promise<void> {
  // Limit the concurrency and total time spent on optional spec enrichment.
  const batchSize = 4;
  const signal = AbortSignal.timeout(3_000);
  for (
    let start = 0;
    start < services.length && !signal.aborted;
    start += batchSize
  ) {
    await Promise.all(
      services.slice(start, start + batchSize).map(async (service) => {
        if (
          service.specVersion?.toLowerCase().startsWith("asyncapi=") ||
          service.operations.every((op) => !op.operationId || op.tags?.length)
        ) {
          return;
        }
        const tagsByOpId = await fetchOasTags(service.name, signal);
        for (const operation of service.operations) {
          if (!operation.operationId || operation.tags?.length) continue;
          const tags = tagsByOpId.get(operation.operationId);
          if (tags?.length) operation.tags = tags;
        }
      }),
    );
  }
}

export function openLogStream(signal: AbortSignal): Promise<Response> {
  return fetch(LOG_STREAM_URL, { signal });
}

const PUBLIC_DIR = new URL("./public/", import.meta.url);

export function readPublicAsset(
  relativePath: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return Deno.readFile(new URL(relativePath, PUBLIC_DIR));
}
