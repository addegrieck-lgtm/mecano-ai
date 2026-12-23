import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createHash } from "node:crypto";
import { readCookie, SESSION_COOKIE, verifySession, type ApiRequest, type ApiResponse, type Env, type Query } from "./core.js";

/**
 * Recherche et récupération de documentation constructeur.
 * - La recherche passe par un fournisseur interchangeable (Brave Search par défaut), clé côté serveur.
 * - La récupération ne télécharge que des fichiers publics : aucune authentification n'est fournie ni
 *   contournée ; une page de connexion, un refus (401/403) ou une restriction est signalé tel quel.
 * - Protection SSRF : HTTPS uniquement, adresses privées refusées (y compris après redirection).
 */

export interface DocsEnv extends Env {
  BRAVE_API_KEY?: string;
  TAVILY_API_KEY?: string;
  DOC_SEARCH_PROVIDER?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  description: string;
  isPdf: boolean;
  host: string;
  query: string;
}

type Provider = (queries: string[], env: DocsEnv) => Promise<SearchResult[]>;

const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim();

const brave: Provider = async (queries, env) => {
  const out: SearchResult[] = [];
  for (const query of queries) {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=20&safesearch=moderate`;
    const r = await fetch(url, { headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_API_KEY! }, signal: AbortSignal.timeout(12_000) });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error("Clé Brave Search refusée."), { code: "SEARCH_KEY_REJECTED" });
    if (r.status === 429) throw Object.assign(new Error("Quota de recherche atteint, nouvel essai plus tard."), { code: "RATE_LIMITED" });
    if (!r.ok) throw new Error(`Recherche indisponible (${r.status}).`);
    const body = (await r.json()) as { web?: { results?: { title?: string; url?: string; description?: string }[] } };
    for (const x of body.web?.results ?? []) {
      if (!x.url?.startsWith("https://")) continue;
      let host = "";
      try {
        host = new URL(x.url).hostname;
      } catch {
        continue;
      }
      out.push({ title: strip(x.title ?? ""), url: x.url, description: strip(x.description ?? ""), isPdf: /\.pdf($|\?)/i.test(x.url), host, query });
    }
  }
  const seen = new Set<string>();
  return out.filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));
};

function toResult(title: string, url: string, description: string, query: string): SearchResult | null {
  if (!url.startsWith("https://")) return null;
  try {
    return { title: strip(title), url, description: strip(description).slice(0, 400), isPdf: /\.pdf($|\?|#)/i.test(url), host: new URL(url).hostname, query };
  } catch {
    return null;
  }
}

/** Tavily : quota gratuit sans carte bancaire. « site:domaine » est converti en filtre de domaine. */
const tavily: Provider = async (queries, env) => {
  const out: SearchResult[] = [];
  for (const query of queries) {
    const site = query.match(/\bsite:(\S+)/)?.[1];
    const q = query.replace(/\bsite:\S+/, "").trim();
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.TAVILY_API_KEY}` },
      body: JSON.stringify({ query: q, search_depth: "basic", max_results: 10, include_answer: false, ...(site ? { include_domains: [site] } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error("Clé Tavily refusée."), { code: "SEARCH_KEY_REJECTED" });
    if (r.status === 429 || r.status === 432 || r.status === 433) throw Object.assign(new Error("Quota de recherche atteint, nouvel essai plus tard."), { code: "RATE_LIMITED" });
    if (!r.ok) throw new Error(`Recherche indisponible (${r.status}).`);
    const body = (await r.json()) as { results?: { title?: string; url?: string; content?: string }[] };
    for (const x of body.results ?? []) {
      const res = toResult(x.title ?? "", x.url ?? "", x.content ?? "", query);
      if (res) out.push(res);
    }
  }
  const seen = new Set<string>();
  return out.filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));
};

const PROVIDERS: Record<string, Provider> = { brave, tavily };
const KEY_OF: Record<string, keyof DocsEnv> = { brave: "BRAVE_API_KEY", tavily: "TAVILY_API_KEY" };

/** Fournisseur actif : imposé par DOC_SEARCH_PROVIDER, sinon le premier dont la clé est présente. */
export function activeProvider(env: DocsEnv): string | null {
  if (env.DOC_SEARCH_PROVIDER) return PROVIDERS[env.DOC_SEARCH_PROVIDER] && env[KEY_OF[env.DOC_SEARCH_PROVIDER]] ? env.DOC_SEARCH_PROVIDER : null;
  return env.TAVILY_API_KEY ? "tavily" : env.BRAVE_API_KEY ? "brave" : null;
}

function authed(req: ApiRequest, env: Env) {
  return verifySession(env, readCookie(req, SESSION_COOKIE));
}

/** POST /api/docsearch { queries: string[] } */
export async function handleDocSearch(req: ApiRequest, env: DocsEnv, _q: Query | null): Promise<ApiResponse> {
  if (req.method !== "POST") return { status: 405, body: { error: "Méthode non autorisée." } };
  if (!authed(req, env)) return { status: 401, body: { error: "Session expirée.", code: "UNAUTHENTICATED" } };
  const providerId = activeProvider(env);
  if (!providerId) return { status: 503, body: { error: "Recherche Internet non configurée (variable TAVILY_API_KEY sur le serveur).", code: "SEARCH_NOT_CONFIGURED" } };
  const provider = PROVIDERS[providerId];
  const queries = ((req.body as { queries?: unknown })?.queries ?? []) as unknown[];
  const clean = queries.filter((x): x is string => typeof x === "string" && x.trim().length > 1 && x.length <= 300).slice(0, 4);
  if (!clean.length) return { status: 400, body: { error: "Requête vide." } };
  try {
    return { status: 200, body: { provider: providerId, results: await provider(clean, env) } };
  } catch (e) {
    const err = e as Error & { code?: string };
    return { status: err.code === "RATE_LIMITED" ? 429 : 502, body: { error: err.message, code: err.code ?? "SEARCH_FAILED" } };
  }
}

// ---------------------------------------------------------------------------
// Récupération sécurisée
// ---------------------------------------------------------------------------

export const MAX_FETCH_BYTES = 3_000_000;

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

export async function assertPublicHttps(raw: string, resolve: (h: string) => Promise<string[]> = async (h) => (await lookup(h, { all: true })).map((x) => x.address)): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw Object.assign(new Error("Adresse invalide."), { code: "BAD_URL" });
  }
  if (u.protocol !== "https:") throw Object.assign(new Error("Seules les adresses HTTPS sont acceptées."), { code: "BAD_URL" });
  if (u.username || u.password) throw Object.assign(new Error("Adresse avec identifiants refusée."), { code: "BAD_URL" });
  if (u.port && u.port !== "443") throw Object.assign(new Error("Port non autorisé."), { code: "BAD_URL" });
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [host] : await resolve(host).catch(() => []);
  if (!addrs.length) throw Object.assign(new Error("Hôte introuvable."), { code: "UNREACHABLE" });
  if (addrs.some(isPrivateAddress)) throw Object.assign(new Error("Adresse non publique refusée."), { code: "BAD_URL" });
  return u;
}

/** POST /api/docfetch { url } → { status, contentType, base64?, sha256, size, finalUrl } */
export async function handleDocFetch(req: ApiRequest, env: DocsEnv, _q: Query | null, fetcher: typeof fetch = fetch): Promise<ApiResponse> {
  if (req.method !== "POST") return { status: 405, body: { error: "Méthode non autorisée." } };
  if (!authed(req, env)) return { status: 401, body: { error: "Session expirée.", code: "UNAUTHENTICATED" } };
  let url = String((req.body as { url?: unknown })?.url ?? "");
  try {
    for (let hop = 0; hop < 4; hop++) {
      const u = await assertPublicHttps(url);
      const r = await fetcher(u, { redirect: "manual", headers: { Accept: "application/pdf,*/*;q=0.5", "User-Agent": "Mozilla/5.0 (compatible; documentation-fetch)" }, signal: AbortSignal.timeout(20_000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        url = new URL(r.headers.get("location")!, u).toString();
        continue;
      }
      if (r.status === 401 || r.status === 403) return { status: 200, body: { access: "compte_requis", reason: `Accès refusé par le site (${r.status}) : document réservé ou protégé.`, finalUrl: u.toString() } };
      if (r.status === 404 || r.status === 410) return { status: 200, body: { access: "inaccessible", reason: "Document introuvable (lien mort).", finalUrl: u.toString() } };
      if (!r.ok) return { status: 200, body: { access: "inaccessible", reason: `Le site a répondu ${r.status}.`, finalUrl: u.toString() } };
      const type = (r.headers.get("content-type") ?? "").toLowerCase();
      const declared = Number(r.headers.get("content-length") ?? 0);
      if (declared > MAX_FETCH_BYTES) return { status: 200, body: { access: "trop_volumineux", reason: `Fichier de ${Math.round(declared / 1e6)} Mo : à ouvrir puis importer manuellement.`, finalUrl: u.toString(), size: declared } };
      if (type.includes("text/html")) return { status: 200, body: { access: "lien", reason: "La page n'est pas un fichier (page web, éventuellement connexion requise).", finalUrl: u.toString() } };
      const reader = r.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_FETCH_BYTES) {
          await reader.cancel();
          return { status: 200, body: { access: "trop_volumineux", reason: "Fichier trop volumineux : à ouvrir puis importer manuellement.", finalUrl: u.toString() } };
        }
        chunks.push(value);
      }
      const buf = Buffer.concat(chunks);
      const isPdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
      if (!isPdf) return { status: 200, body: { access: "lien", reason: "Le fichier n'est pas un PDF.", finalUrl: u.toString() } };
      return { status: 200, body: { access: "enregistre", contentType: "application/pdf", base64: buf.toString("base64"), sha256: createHash("sha256").update(buf).digest("hex"), size, finalUrl: u.toString() } };
    }
    return { status: 200, body: { access: "inaccessible", reason: "Trop de redirections." } };
  } catch (e) {
    const err = e as Error & { code?: string };
    if (err.code === "BAD_URL") return { status: 400, body: { error: err.message, code: "BAD_URL" } };
    return { status: 200, body: { access: "inaccessible", reason: err.name === "TimeoutError" ? "Délai dépassé." : err.message || "Site injoignable." } };
  }
}
