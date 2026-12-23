import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { handleUnlock, handleSync, handleSession, handleHealth, resetSchemaCache, verifySession, type Query } from "../server/core";

// Code fictif propre aux tests (le vrai code n'existe que dans la variable d'environnement du serveur).
const env = { APP_PIN: "424242", SESSION_SECRET: "test-secret", NODE_ENV: "production" };
let q: Query;

beforeAll(async () => {
  const lite = new PGlite();
  q = (sql, params) => lite.query(sql, params as unknown[]) as unknown as ReturnType<Query>;
  resetSchemaCache();
});

const cookieOf = (cookies?: string[]) => cookies?.[0]?.split(";")[0] ?? "";

describe("digicode", () => {
  it("refuse si le serveur n'a pas de code configuré", async () => {
    const r = await handleUnlock({ method: "POST", headers: {}, body: { pin: "424242" }, ip: "1" }, {}, q);
    expect(r.status).toBe(503);
  });
  it("accepte le bon code et pose un cookie sécurisé", async () => {
    const r = await handleUnlock({ method: "POST", headers: {}, body: { pin: "424242" }, ip: "2" }, env, q);
    expect(r.status).toBe(200);
    const c = r.cookies![0];
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
    expect(c).toContain("Secure");
    expect((r.body as { salt: string }).salt).toBeTruthy();
    expect(verifySession(env, decodeURIComponent(cookieOf(r.cookies).split("=")[1]))).toBe(true);
  });
  it("bloque après 5 erreurs", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await handleUnlock({ method: "POST", headers: {}, body: { pin: "000000" }, ip: "3" }, env, q);
      expect(r.status).toBe(401);
    }
    const r = await handleUnlock({ method: "POST", headers: {}, body: { pin: "424242" }, ip: "3" }, env, q);
    expect(r.status).toBe(429);
  });
  it("une session signée avec un autre secret est refusée", () => {
    expect(verifySession({ ...env, SESSION_SECRET: "x" }, "9999999999999.abc")).toBe(false);
    expect(verifySession(env, undefined)).toBe(false);
  });
});

describe("synchronisation", () => {
  let cookie = "";
  beforeAll(async () => {
    const r = await handleUnlock({ method: "POST", headers: {}, body: { pin: "424242" }, ip: "4" }, env, q);
    cookie = cookieOf(r.cookies);
  });
  it("exige une session", async () => {
    expect((await handleSync({ method: "POST", headers: {}, body: {} }, env, q)).status).toBe(401);
  });
  it("conserve la version la plus récente et pagine par curseur", async () => {
    const h = { cookie };
    await handleSync({ method: "POST", headers: h, body: { since: 0, push: [{ t: "missions", id: "m1", u: "2026-01-02T00:00:00.000Z", p: "v2" }] } }, env, q);
    await handleSync({ method: "POST", headers: h, body: { since: 0, push: [{ t: "missions", id: "m1", u: "2026-01-01T00:00:00.000Z", p: "v1-ancienne" }] } }, env, q);
    const r = await handleSync({ method: "POST", headers: h, body: { since: 0, push: [] } }, env, q);
    const body = r.body as { pull: { id: string; p: string }[]; cursor: number };
    expect(body.pull.find((x) => x.id === "m1")?.p).toBe("v2");
    const again = await handleSync({ method: "POST", headers: h, body: { since: body.cursor, push: [] } }, env, q);
    expect((again.body as { pull: unknown[] }).pull).toEqual([]);
  });
  it("ignore les noms de table invalides", async () => {
    const r = await handleSync({ method: "POST", headers: { cookie }, body: { since: 0, push: [{ t: "x; DROP TABLE", id: "a", u: "2026", p: "z" }] } }, env, q);
    expect((r.body as { accepted: string[] }).accepted).toEqual([]);
  });
  it("session et santé n'exposent pas le code", async () => {
    const s = await handleSession({ method: "GET", headers: { cookie } }, env, q);
    expect(JSON.stringify(s.body)).not.toContain("424242");
    const hl = await handleHealth(env, q);
    expect(JSON.stringify(hl.body)).not.toContain("424242");
  });
});

describe("documentation : recherche et récupération", async () => {
  const { handleDocSearch, handleDocFetch, isPrivateAddress, assertPublicHttps } = await import("../server/docs");
  const { signSession: sign } = await import("../server/core");
  const env = { APP_PIN: "424242", SESSION_SECRET: "s", BRAVE_API_KEY: undefined as string | undefined };
  const cookie = () => ({ cookie: `mi_session=${encodeURIComponent(sign(env, Date.now() + 60_000))}` });

  it("refuse sans session, signale l'absence de clé", async () => {
    expect((await handleDocSearch({ method: "POST", headers: {}, body: { queries: ["x"] } }, env, null)).status).toBe(401);
    const r = await handleDocSearch({ method: "POST", headers: cookie(), body: { queries: ["JLG 450AJ manual"] } }, env, null);
    expect(r.status).toBe(503);
    expect((r.body as { code: string }).code).toBe("SEARCH_NOT_CONFIGURED");
  });

  it("adresses privées et non HTTPS refusées", async () => {
    for (const ip of ["127.0.0.1", "10.2.3.4", "192.168.1.1", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1", "100.64.0.1"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
    await expect(assertPublicHttps("http://example.com/a.pdf")).rejects.toThrow(/HTTPS/);
    await expect(assertPublicHttps("https://169.254.169.254/latest")).rejects.toThrow(/non publique/);
    await expect(assertPublicHttps("https://interne.local/x", async () => ["10.0.0.5"])).rejects.toThrow(/non publique/);
    await expect(assertPublicHttps("https://user:pw@example.com/x")).rejects.toThrow(/identifiants/);
  });

  it("télécharge un PDF public, signale un accès protégé sans le contourner", async () => {
    const pdf = new Response(new TextEncoder().encode("%PDF-1.4 contenu"), { status: 200, headers: { "content-type": "application/pdf" } });
    const ok = await handleDocFetch({ method: "POST", headers: cookie(), body: { url: "https://8.8.8.8/notice.pdf" } }, env, null, (async () => pdf) as typeof fetch);
    const b = ok.body as { access: string; sha256: string; size: number };
    expect(b.access).toBe("enregistre");
    expect(b.sha256).toMatch(/^[a-f0-9]{64}$/);
    const denied = await handleDocFetch({ method: "POST", headers: cookie(), body: { url: "https://8.8.8.8/protege.pdf" } }, env, null, (async () => new Response("", { status: 403 })) as typeof fetch);
    expect((denied.body as { access: string }).access).toBe("compte_requis");
    const login = await handleDocFetch({ method: "POST", headers: cookie(), body: { url: "https://8.8.8.8/login" } }, env, null, (async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })) as typeof fetch);
    expect((login.body as { access: string }).access).toBe("lien");
    let calls = 0;
    const redirectPrivate = await handleDocFetch({ method: "POST", headers: cookie(), body: { url: "https://8.8.8.8/r" } }, env, null, (async () => (calls++, new Response("", { status: 302, headers: { location: "https://127.0.0.1/secret" } }))) as typeof fetch);
    expect(redirectPrivate.status).toBe(400);
    expect(calls).toBe(1);
  });
});

describe("recherche : fournisseur Tavily", async () => {
  const { handleDocSearch, activeProvider } = await import("../server/docs");
  const { signSession: sign } = await import("../server/core");
  const env = { APP_PIN: "424242", SESSION_SECRET: "s", TAVILY_API_KEY: "tvly-test" };
  const cookie = { cookie: `mi_session=${encodeURIComponent(sign(env, Date.now() + 60_000))}` };

  it("choix du fournisseur selon les clés présentes", () => {
    expect(activeProvider({})).toBeNull();
    expect(activeProvider({ BRAVE_API_KEY: "b" })).toBe("brave");
    expect(activeProvider({ BRAVE_API_KEY: "b", TAVILY_API_KEY: "t" })).toBe("tavily");
    expect(activeProvider({ DOC_SEARCH_PROVIDER: "brave", TAVILY_API_KEY: "t" })).toBeNull();
  });

  it("interroge Tavily avec la clé serveur, convertit site: en filtre de domaine", async () => {
    const sent: { auth: string; body: Record<string, unknown> }[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      sent.push({ auth: String((init.headers as Record<string, string>).Authorization), body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ results: [{ title: "450AJ Operator Manual", url: "https://www.jlg.com/m/450aj.pdf", content: "manual" }, { title: "http", url: "http://x.example/a.pdf", content: "" }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const r = await handleDocSearch({ method: "POST", headers: cookie, body: { queries: ['"JLG" "450AJ" manual', "site:jlg.com 450AJ manual"] } }, env, null);
      const b = r.body as { provider: string; results: { url: string; isPdf: boolean }[] };
      expect(r.status).toBe(200);
      expect(b.provider).toBe("tavily");
      expect(b.results).toEqual([expect.objectContaining({ url: "https://www.jlg.com/m/450aj.pdf", isPdf: true })]);
      expect(sent[0].auth).toBe("Bearer tvly-test");
      expect(sent[1].body).toMatchObject({ query: "450AJ manual", include_domains: ["jlg.com"] });
    } finally {
      globalThis.fetch = orig;
    }
  });
});
