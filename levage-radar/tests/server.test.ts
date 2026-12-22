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
