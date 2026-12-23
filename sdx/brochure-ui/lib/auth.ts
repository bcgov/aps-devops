import * as oauth from "oauth4webapi";

const ISSUER = Deno.env.get("OIDC_ISSUER");
const CLIENT_ID = Deno.env.get("OIDC_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("OIDC_CLIENT_SECRET");
const OVERRIDE_REDIRECT = Deno.env.get("OIDC_REDIRECT_URI");
const SCOPES = Deno.env.get("OIDC_SCOPES") ?? "openid profile email";
const SESSION_SECRET = Deno.env.get("SESSION_SECRET") ?? "";

export const authEnabled = !!(
  ISSUER &&
  CLIENT_ID &&
  CLIENT_SECRET &&
  SESSION_SECRET
);

const SESSION_COOKIE = "sdx_session";
const SESSION_TAIL = "sdx_session_2";
const AUTH_COOKIE = "sdx_auth";
const SESSION_TTL = 60 * 60 * 8; // 8h

export interface SessionUser {
  sub: string;
  name?: string;
  email?: string;
  preferred_username?: string;
  exp: number;
  accessToken?: string;
}

let asPromise: Promise<oauth.AuthorizationServer> | null = null;
function getAs(): Promise<oauth.AuthorizationServer> {
  if (!asPromise) {
    const issuer = new URL(ISSUER!);
    asPromise = oauth
      .discoveryRequest(issuer, { signal: AbortSignal.timeout(10000) })
      .then((res) => oauth.processDiscoveryResponse(issuer, res))
      .catch((error) => {
        asPromise = null;
        throw error;
      });
  }
  return asPromise;
}

function client(): oauth.Client {
  return {
    client_id: CLIENT_ID!,
    client_secret: CLIENT_SECRET!,
    token_endpoint_auth_method: "client_secret_basic",
  };
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64u(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64uDecode(s: string): Uint8Array<ArrayBuffer> {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keyPromise: Promise<CryptoKey> | null = null;
function getKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    keyPromise = crypto.subtle.importKey(
      "raw",
      enc.encode(SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
  }
  return keyPromise;
}

async function sign(payload: string): Promise<string> {
  const key = await getKey();
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return payload + "." + b64u(sig);
}

async function verify(token: string): Promise<string | null> {
  const idx = token.lastIndexOf(".");
  if (idx === -1) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const key = await getKey();
  let ok = false;
  try {
    ok = await crypto.subtle.verify(
      "HMAC",
      key,
      b64uDecode(sig),
      enc.encode(payload),
    );
  } catch {
    return null;
  }
  return ok ? payload : null;
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function publicBase(req: Request): URL {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto");
  const host = req.headers.get("x-forwarded-host");
  if (proto) url.protocol = proto.split(",")[0].trim() + ":";
  if (host) {
    url.port = "";
    url.host = host.split(",")[0].trim();
  }
  return url;
}

export function hasSameRequestOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if (!origin || (site && site !== "same-origin")) return false;

  const external = publicBase(req);
  return origin === external.origin;
}

function cookieFlags(req: Request): string {
  const secure = publicBase(req).protocol === "https:" ? "; Secure" : "";
  return `; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

function redirectUri(req: Request): string {
  if (OVERRIDE_REDIRECT) return OVERRIDE_REDIRECT;
  return new URL("/auth/callback", publicBase(req)).toString();
}

interface Session {
  user: SessionUser;
  refreshToken?: string;
  accessExpires: number;
}

const now = () => Math.floor(Date.now() / 1000);

// Keep both tokens confidential across replicas sharing SESSION_SECRET.
let sessionKey: Promise<CryptoKey> | undefined;
function getSessionKey() {
  return sessionKey ??= crypto.subtle.digest(
    "SHA-256",
    enc.encode("sdx-session:" + SESSION_SECRET),
  )
    .then((key) =>
      crypto.subtle.importKey("raw", key, "AES-GCM", false, [
        "encrypt",
        "decrypt",
      ])
    );
}

function clearSession(req: Request, headers: Headers) {
  for (const name of [SESSION_COOKIE, SESSION_TAIL]) {
    headers.append("set-cookie", name + "=" + cookieFlags(req) + "; Max-Age=0");
  }
}

async function writeSession(req: Request, headers: Headers, session: Session) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await getSessionKey(),
    enc.encode(JSON.stringify(session)),
  );
  // A pair of JWTs can exceed the browser's per-cookie size limit.
  const value = b64u(iv) + b64u(encrypted);
  const flags = cookieFlags(req) + "; Max-Age=" +
    Math.max(0, session.user.exp - now());
  const tail = value.slice(3800);
  headers.append(
    "set-cookie",
    SESSION_COOKIE + "=" + (tail ? "+" : "") + value.slice(0, 3800) + flags,
  );
  if (tail) {
    headers.append("set-cookie", SESSION_TAIL + "=" + tail + flags);
  } else if (parseCookies(req.headers.get("cookie"))[SESSION_TAIL]) {
    headers.append(
      "set-cookie",
      SESSION_TAIL + "=" + cookieFlags(req) + "; Max-Age=0",
    );
  }
}

async function readSession(
  cookies: Record<string, string>,
): Promise<Session | null> {
  const first = cookies[SESSION_COOKIE];
  const value = first.startsWith("+")
    ? first.slice(1) + (cookies[SESSION_TAIL] ?? "")
    : first;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64uDecode(value.slice(0, 16)) },
      await getSessionKey(),
      b64uDecode(value.slice(16)),
    );
    const session: Session = JSON.parse(dec.decode(plain));
    return session.user.exp > now() ? session : null;
  } catch {
    return null;
  }
}

function tokenExpiry(result: oauth.TokenEndpointResponse, fallback: number) {
  if (typeof result.expires_in === "number") return now() + result.expires_in;
  // Some issuers omit expires_in. Use JWT exp only as a scheduling hint.
  const parts = result.access_token.split(".");
  if (parts.length === 3) {
    try {
      const { exp } = JSON.parse(dec.decode(b64uDecode(parts[1])));
      if (typeof exp === "number") return exp;
    } catch {
      // Opaque access token.
    }
  }
  return fallback;
}

async function refresh(session: Session): Promise<Session | null> {
  const as = await getAs();
  const c = client();
  const response = await oauth.refreshTokenGrantRequest(
    as,
    c,
    session.refreshToken!,
    {
      signal: AbortSignal.timeout(10000),
    },
  );
  const result = await oauth.processRefreshTokenResponse(as, c, response);
  if (oauth.isOAuth2Error(result)) {
    if (result.error === "invalid_grant") return null;
    throw new Error("Refresh unavailable");
  }
  const claims = oauth.getValidatedIdTokenClaims(result);
  if (claims && claims.sub !== session.user.sub) return null;
  return {
    user: { ...session.user, accessToken: result.access_token },
    refreshToken: result.refresh_token ?? session.refreshToken,
    accessExpires: tokenExpiry(result, claims?.exp ?? now() + 60),
  };
}

// Parallel requests in one worker must share a rotating refresh token.
const pending = new Map<string, Promise<Session | null>>();

export async function withSession(
  req: Request,
  handle: (user: SessionUser | null) => Response | Promise<Response>,
): Promise<Response> {
  if (!authEnabled) return handle(null);
  const cookies = parseCookies(req.headers.get("cookie"));
  if (!cookies[SESSION_COOKIE]) return handle(null);
  const session = await readSession(cookies);
  if (session?.refreshToken && session.accessExpires <= now() + 30) {
    const key = session.refreshToken;
    let request = pending.get(key);
    if (!request) {
      request = refresh(session).finally(() => pending.delete(key));
      pending.set(key, request);
    }
    let renewed: Session | null;
    try {
      renewed = await request;
    } catch {
      if (session.accessExpires > now() && session.user.exp > now()) {
        return handle(session.user);
      }
      return new Response("Sign-in temporarily unavailable. Please retry.", {
        status: 503,
        headers: { "retry-after": "5", "cache-control": "no-store" },
      });
    }
    if (renewed && renewed.accessExpires > now() && renewed.user.exp > now()) {
      const response = await handle(renewed.user);
      await writeSession(req, response.headers, renewed);
      return response;
    }
  } else if (session && session.accessExpires > now()) {
    return handle(session.user);
  }
  const response = await handle(null);
  clearSession(req, response.headers);
  return response;
}

export async function startLogin(
  req: Request,
  returnTo: string,
): Promise<Response> {
  const as = await getAs();
  const state = oauth.generateRandomState();
  const code_verifier = oauth.generateRandomCodeVerifier();
  const code_challenge = await oauth.calculatePKCECodeChallenge(code_verifier);

  const url = new URL(as.authorization_endpoint!);
  url.searchParams.set("client_id", CLIENT_ID!);
  url.searchParams.set("redirect_uri", redirectUri(req));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", code_challenge);
  url.searchParams.set("code_challenge_method", "S256");

  const authStateRaw = b64u(
    enc.encode(JSON.stringify({ state, code_verifier, returnTo })),
  );
  const signed = await sign(authStateRaw);
  const cookie = `${AUTH_COOKIE}=${signed}${cookieFlags(req)}; Max-Age=600`;

  return new Response(null, {
    status: 302,
    headers: {
      location: url.toString(),
      "set-cookie": cookie,
    },
  });
}

export async function completeLogin(req: Request): Promise<Response> {
  const cookies = parseCookies(req.headers.get("cookie"));
  const rawAuth = cookies[AUTH_COOKIE];
  if (!rawAuth) {
    return new Response("missing auth state", { status: 400 });
  }
  const payload = await verify(rawAuth);
  if (!payload) {
    return new Response("invalid auth state", { status: 400 });
  }
  let st: { state: string; code_verifier: string; returnTo: string };
  try {
    st = JSON.parse(dec.decode(b64uDecode(payload)));
  } catch {
    return new Response("bad auth state", { status: 400 });
  }

  const as = await getAs();
  const c = client();
  const url = new URL(req.url);
  const params = oauth.validateAuthResponse(as, c, url.searchParams, st.state);
  if (oauth.isOAuth2Error(params)) {
    return new Response("oauth error", { status: 400 });
  }

  const tokenResponse = await oauth.authorizationCodeGrantRequest(
    as,
    c,
    params,
    redirectUri(req),
    st.code_verifier,
  );
  const result = await oauth.processAuthorizationCodeOpenIDResponse(
    as,
    c,
    tokenResponse,
  );
  if (oauth.isOAuth2Error(result)) {
    return new Response("token exchange failed", { status: 400 });
  }
  const claims = oauth.getValidatedIdTokenClaims(result);
  if (!claims) {
    return new Response("no id token claims", { status: 400 });
  }

  const accessExpires = tokenExpiry(result, claims.exp);
  const limit = now() + SESSION_TTL;
  const user: SessionUser = {
    sub: String(claims.sub),
    name: typeof claims.name === "string" ? claims.name : undefined,
    email: typeof claims.email === "string" ? claims.email : undefined,
    preferred_username: typeof claims.preferred_username === "string"
      ? claims.preferred_username
      : undefined,
    exp: result.refresh_token
      ? limit
      : Math.min(limit, claims.exp, accessExpires),
    accessToken: result.access_token,
  };

  const headers = new Headers();
  headers.append("location", st.returnTo || "/");
  await writeSession(req, headers, {
    user,
    accessExpires,
    refreshToken: result.refresh_token,
  });
  headers.append("set-cookie", `${AUTH_COOKIE}=${cookieFlags(req)}; Max-Age=0`);
  return new Response(null, { status: 302, headers });
}

export async function logout(req: Request): Promise<Response> {
  const headers = new Headers();
  clearSession(req, headers);

  let location = "/";
  if (authEnabled) {
    try {
      const as = await getAs();
      if (as.end_session_endpoint) {
        const url = new URL(as.end_session_endpoint);
        url.searchParams.set("client_id", CLIENT_ID!);
        url.searchParams.set(
          "post_logout_redirect_uri",
          new URL("/", publicBase(req)).toString(),
        );
        location = url.toString();
      }
    } catch {
      // fall back to local logout
    }
  }
  headers.append("location", location);
  return new Response(null, { status: 302, headers });
}
