import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Interface minimale de requête SQL (pg.Pool et PGlite la respectent). */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

export interface ApiRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  ip?: string;
}
export interface ApiResponse {
  status: number;
  body: unknown;
  cookies?: string[];
}

export interface Env {
  APP_PIN?: string;
  SESSION_SECRET?: string;
  NODE_ENV?: string;
}

export const SESSION_COOKIE = "mi_session";
const SESSION_DAYS = 180;
const MAX_FAILS = 5;
const WINDOW_MIN = 15;
const MAX_BATCH_BYTES = 3_500_000;

// ---------------------------------------------------------------------------
// Schéma
// ---------------------------------------------------------------------------

let schemaReady: Promise<void> | null = null;
export function ensureSchema(q: Query): Promise<void> {
  schemaReady ??= (async () => {
    await q(`CREATE TABLE IF NOT EXISTS mi_records (
      tbl text NOT NULL,
      id text NOT NULL,
      updated_at text NOT NULL,
      payload text NOT NULL,
      seq bigserial,
      PRIMARY KEY (tbl, id)
    )`);
    await q(`CREATE INDEX IF NOT EXISTS mi_records_seq ON mi_records (seq)`);
    await q(`CREATE TABLE IF NOT EXISTS mi_meta (key text PRIMARY KEY, value text NOT NULL)`);
    await q(`CREATE TABLE IF NOT EXISTS mi_auth_failures (ip text NOT NULL, at timestamptz NOT NULL DEFAULT now())`);
  })().catch((e) => {
    schemaReady = null;
    throw e;
  });
  return schemaReady;
}

/** Réservé aux tests. */
export function resetSchemaCache() {
  schemaReady = null;
  memoryFails.clear();
}

// ---------------------------------------------------------------------------
// Digicode et session
// ---------------------------------------------------------------------------

function secret(env: Env) {
  return `${env.SESSION_SECRET ?? ""}|${env.APP_PIN ?? ""}|mechanical-inspector`;
}

export function signSession(env: Env, expiresAt: number): string {
  const sig = createHmac("sha256", secret(env)).update(String(expiresAt)).digest("base64url");
  return `${expiresAt}.${sig}`;
}

export function verifySession(env: Env, token: string | undefined): boolean {
  if (!env.APP_PIN || !token) return false;
  const [exp, sig] = token.split(".");
  const n = Number(exp);
  if (!Number.isFinite(n) || n < Date.now() || !sig) return false;
  const expected = signSession(env, n).split(".")[1];
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function readCookie(req: ApiRequest, name: string): string | undefined {
  const raw = req.headers.cookie;
  const header = Array.isArray(raw) ? raw.join(";") : raw;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

function sessionCookie(env: Env, value: string, maxAgeSec: number) {
  const secure = env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure}`;
}

const memoryFails = new Map<string, number[]>();

async function recentFailures(q: Query | null, ip: string): Promise<number> {
  if (q) {
    await q(`DELETE FROM mi_auth_failures WHERE at < now() - interval '1 day'`);
    const r = await q(`SELECT count(*)::int AS n FROM mi_auth_failures WHERE ip = $1 AND at > now() - interval '${WINDOW_MIN} minutes'`, [ip]);
    return Number(r.rows[0]?.n ?? 0);
  }
  const now = Date.now();
  const list = (memoryFails.get(ip) ?? []).filter((t) => now - t < WINDOW_MIN * 60_000);
  memoryFails.set(ip, list);
  return list.length;
}

async function recordFailure(q: Query | null, ip: string) {
  if (q) await q(`INSERT INTO mi_auth_failures (ip) VALUES ($1)`, [ip]);
  else memoryFails.set(ip, [...(memoryFails.get(ip) ?? []), Date.now()]);
}

function pinMatches(env: Env, pin: string) {
  const a = Buffer.from(String(pin));
  const b = Buffer.from(String(env.APP_PIN));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** POST /api/unlock { pin } */
export async function handleUnlock(req: ApiRequest, env: Env, q: Query | null): Promise<ApiResponse> {
  if (req.method !== "POST") return { status: 405, body: { error: "Méthode non autorisée." } };
  if (!env.APP_PIN) return { status: 503, body: { error: "Digicode non configuré sur le serveur (variable APP_PIN).", code: "PIN_NOT_CONFIGURED" } };
  if (q) await ensureSchema(q);
  const ip = req.ip ?? "inconnue";
  if ((await recentFailures(q, ip)) >= MAX_FAILS)
    return { status: 429, body: { error: `Trop de tentatives. Réessayez dans ${WINDOW_MIN} minutes.`, code: "LOCKED" } };
  const pin = typeof (req.body as { pin?: unknown })?.pin === "string" ? (req.body as { pin: string }).pin : "";
  if (!pinMatches(env, pin)) {
    await recordFailure(q, ip);
    const left = Math.max(0, MAX_FAILS - (await recentFailures(q, ip)));
    return { status: 401, body: { error: left ? `Code incorrect. ${left} essai(s) restant(s).` : `Code incorrect. Accès bloqué ${WINDOW_MIN} minutes.`, code: "BAD_PIN" } };
  }
  const exp = Date.now() + SESSION_DAYS * 86_400_000;
  let salt: string | null = null;
  if (q) salt = await syncSalt(q);
  return { status: 200, body: { ok: true, salt, syncAvailable: !!q }, cookies: [sessionCookie(env, signSession(env, exp), SESSION_DAYS * 86_400)] };
}

/** GET /api/session : état de la session et disponibilité de la synchronisation. */
export async function handleSession(req: ApiRequest, env: Env, q: Query | null): Promise<ApiResponse> {
  const ok = verifySession(env, readCookie(req, SESSION_COOKIE));
  if (req.method === "DELETE") return { status: 200, body: { ok: true }, cookies: [sessionCookie(env, "", 0)] };
  return { status: 200, body: { authenticated: ok, pinConfigured: !!env.APP_PIN, syncAvailable: !!q, salt: ok && q ? await syncSalt(q) : null } };
}

// ---------------------------------------------------------------------------
// Synchronisation (données chiffrées côté client : le serveur ne voit que des blocs opaques)
// ---------------------------------------------------------------------------

async function syncSalt(q: Query): Promise<string> {
  await ensureSchema(q);
  const r = await q(`SELECT value FROM mi_meta WHERE key = 'salt'`);
  if (r.rows[0]) return String(r.rows[0].value);
  const salt = randomBytes(16).toString("base64");
  await q(`INSERT INTO mi_meta (key, value) VALUES ('salt', $1) ON CONFLICT (key) DO NOTHING`, [salt]);
  const again = await q(`SELECT value FROM mi_meta WHERE key = 'salt'`);
  return String(again.rows[0].value);
}

export interface PushRecord {
  t: string; // table
  id: string;
  u: string; // updatedAt ISO
  p: string; // charge utile chiffrée
}

const TABLE_RE = /^[a-z_]{2,30}$/;

/**
 * POST /api/sync { since, push } → enregistre les modifications (la plus récente l'emporte,
 * par enregistrement) puis renvoie tout ce qui a changé depuis `since`.
 */
export async function handleSync(req: ApiRequest, env: Env, q: Query | null): Promise<ApiResponse> {
  if (req.method !== "POST") return { status: 405, body: { error: "Méthode non autorisée." } };
  if (!verifySession(env, readCookie(req, SESSION_COOKIE))) return { status: 401, body: { error: "Session expirée : saisissez à nouveau le digicode.", code: "UNAUTHENTICATED" } };
  if (!q) return { status: 503, body: { error: "Synchronisation indisponible : aucune base de données configurée.", code: "NO_DB" } };
  await ensureSchema(q);
  const body = (req.body ?? {}) as { since?: unknown; push?: unknown };
  const since = Number(body.since ?? 0);
  const push = Array.isArray(body.push) ? (body.push as PushRecord[]) : [];
  let size = 0;
  const accepted: string[] = [];
  for (const r of push) {
    if (!r || typeof r.id !== "string" || typeof r.p !== "string" || typeof r.u !== "string" || !TABLE_RE.test(r.t) || r.id.length > 80) continue;
    size += r.p.length;
    if (size > MAX_BATCH_BYTES) return { status: 413, body: { error: "Lot trop volumineux.", code: "TOO_LARGE" } };
    await q(
      `INSERT INTO mi_records (tbl, id, updated_at, payload) VALUES ($1, $2, $3, $4)
       ON CONFLICT (tbl, id) DO UPDATE SET updated_at = EXCLUDED.updated_at, payload = EXCLUDED.payload, seq = nextval(pg_get_serial_sequence('mi_records', 'seq'))
       WHERE mi_records.updated_at < EXCLUDED.updated_at`,
      [r.t, r.id, r.u, r.p],
    );
    accepted.push(`${r.t}:${r.id}`);
  }
  const limit = 200;
  const rows = await q(`SELECT tbl, id, updated_at, payload, seq FROM mi_records WHERE seq > $1 ORDER BY seq LIMIT ${limit + 1}`, [Number.isFinite(since) ? since : 0]);
  const more = rows.rows.length > limit;
  const page = rows.rows.slice(0, limit);
  return {
    status: 200,
    body: {
      accepted,
      pull: page.map((r) => ({ t: r.tbl, id: r.id, u: r.updated_at, p: r.payload, s: Number(r.seq) })),
      cursor: page.length ? Number(page[page.length - 1].seq) : since,
      more,
    },
  };
}

/** Fournisseur de recherche documentaire configuré (nom seulement, jamais la clé). */
function searchProvider(env: Env): string | false {
  const e = env as Env & { BRAVE_API_KEY?: string; TAVILY_API_KEY?: string; DOC_SEARCH_PROVIDER?: string };
  if (e.DOC_SEARCH_PROVIDER) return (e.DOC_SEARCH_PROVIDER === "tavily" ? e.TAVILY_API_KEY : e.BRAVE_API_KEY) ? e.DOC_SEARCH_PROVIDER : false;
  return e.TAVILY_API_KEY ? "tavily" : e.BRAVE_API_KEY ? "brave" : false;
}

export async function handleHealth(env: Env, q: Query | null): Promise<ApiResponse> {
  let db = "absente";
  if (q) {
    try {
      await ensureSchema(q);
      db = "ok";
    } catch {
      db = "erreur";
    }
  }
  return { status: 200, body: { app: "MECHANICAL INSPECTOR", pinConfigured: !!env.APP_PIN, database: db, docSearch: searchProvider(env) } };
}
