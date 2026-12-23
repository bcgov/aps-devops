import type { SessionUser } from "./auth.ts";

const issuer = "https://issuer.example";
const base = "https://ui.example";

function check(value: unknown, message: string) {
  if (!value) throw new Error(message);
}

function cookies(response: Response) {
  return response.headers.getSetCookie().filter((c) => !c.includes("Max-Age=0"))
    .map((c) => c.split(";")[0]).join("; ");
}

function request(cookie: string) {
  return new Request(base, { headers: { cookie } });
}

function handle(user: SessionUser | null) {
  check(!user || !("refreshToken" in user), "refresh token exposed to route");
  return user
    ? new Response(user.accessToken)
    : new Response(null, { status: 401 });
}

Deno.test("OIDC login, concurrent renewal, rotation, expiry and logout", async () => {
  const env = {
    OIDC_ISSUER: issuer,
    OIDC_CLIENT_ID: "ui",
    OIDC_CLIENT_SECRET: "secret",
    SESSION_SECRET: "test-secret",
  };
  const previous = Object.keys(env).map((key) =>
    [key, Deno.env.get(key)] as const
  );
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let clock = originalNow();
  Date.now = () => clock;
  const advance = (seconds: number) => clock += seconds * 1000;
  const grants: (string | null)[] = [];
  let mode = "success";
  const first = "r".repeat(3000);
  try {
    for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
    const auth = await import("./auth.ts");
    globalThis.fetch = async (url, init) => {
      if (String(url).includes(".well-known")) {
        return Response.json({
          issuer,
          authorization_endpoint: issuer + "/authorize",
          token_endpoint: issuer + "/token",
        });
      }
      const params = new URLSearchParams(String(init?.body));
      const tokens = { token_type: "Bearer", expires_in: 120 };
      if (params.get("grant_type") === "authorization_code") {
        const iat = Math.floor(clock / 1000);
        const encode = (obj: unknown) =>
          btoa(JSON.stringify(obj)).replace(/=/g, "");
        const id_token = [
          encode({ alg: "RS256" }),
          encode({ iss: issuer, sub: "alice", aud: "ui", iat, exp: iat + 120 }),
          "abc",
        ].join(".");
        return Response.json({
          ...tokens,
          id_token,
          access_token: "initial",
          refresh_token: mode === "no-refresh" ? undefined : first,
        });
      }
      check(params.get("grant_type") === "refresh_token", "wrong grant");
      grants.push(params.get("refresh_token"));
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (mode === "offline") throw new Error("offline");
      if (mode === "revoked") {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      return Response.json({
        ...tokens,
        access_token: "new" + grants.length,
        refresh_token: grants.length === 1 ? "rotated" : undefined,
      });
    };
    const login = async () => {
      const start = await auth.startLogin(new Request(base), "/console");
      const state = new URL(start.headers.get("location")!).searchParams.get(
        "state",
      );
      const callback = new Request(
        base + "/auth/callback?code=code&state=" + state,
        { headers: { cookie: cookies(start) } },
      );
      const result = await auth.completeLogin(callback);
      check(result.status === 302, "login failed");
      return request(cookies(result));
    };
    const initial = await login();
    const missingTail = request(initial.headers.get("cookie")!.split(";")[0]);
    check(
      (await auth.withSession(missingTail, handle)).status === 401,
      "accepted incomplete cookie",
    );
    check(
      initial.headers.get("cookie")?.includes("sdx_session_2="),
      "large token lost",
    );
    check(
      await (await auth.withSession(initial, handle)).text() === "initial",
      "early refresh",
    );
    advance(95);
    const [a, b] = await Promise.all([
      auth.withSession(initial, handle),
      auth.withSession(initial, handle),
    ]);
    check(
      await a.text() === "new1" && await b.text() === "new1" &&
        grants.length === 1 && grants[0] === first,
      "parallel renewal failed",
    );
    const renewed = request(cookies(a));
    advance(130);
    const next = await auth.withSession(renewed, handle);
    check(
      await next.text() === "new2" && grants[1] === "rotated",
      "rotation failed",
    );
    const current = request(cookies(next));
    advance(100);
    mode = "offline";
    check(
      await (await auth.withSession(current, handle)).text() === "new2",
      "discarded valid token",
    );
    advance(30);
    const unavailable = await auth.withSession(current, handle);
    check(
      unavailable.status === 503 && !unavailable.headers.has("set-cookie"),
      "outage lost session",
    );
    mode = "revoked";
    const denied = await auth.withSession(current, handle);
    check(
      grants.at(-1) === "rotated" && denied.status === 401 &&
        denied.headers.get("set-cookie")?.includes("Max-Age=0"),
      "revoked session",
    );
    check(
      (await auth.logout(initial)).headers.getSetCookie().length === 2,
      "logout left cookies",
    );
    mode = "no-refresh";
    const short = await login();
    const count = grants.length;
    advance(120);
    check(
      (await auth.withSession(short, handle)).status === 401,
      "missing refresh token",
    );
    advance(8 * 3600);
    check(
      (await auth.withSession(current, handle)).status === 401 &&
        grants.length === count,
      "absolute expiry",
    );
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
