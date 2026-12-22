import type { Query } from "./core.js";

let cached: Promise<Query | null> | null = null;

/** Retire les paramètres d'URL non gérés par node-postgres (ex. channel_binding de Neon). */
export function cleanConnectionString(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Base PostgreSQL (Neon via DATABASE_URL / POSTGRES_URL). Sans variable : PGlite en mémoire
 * en développement uniquement, aucune base en production (synchronisation indisponible).
 */
export function getQuery(env: NodeJS.ProcessEnv = process.env): Promise<Query | null> {
  cached ??= (async () => {
    const url = env.DATABASE_URL || env.POSTGRES_URL;
    if (url) {
      const { default: pg } = await import("pg");
      const pool = new pg.Pool({ connectionString: cleanConnectionString(url), max: 3, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: true } });
      return (sql: string, params?: unknown[]) => pool.query(sql, params as unknown[]) as unknown as Promise<{ rows: Record<string, unknown>[] }>;
    }
    // Base en mémoire : développement local, ou tests de bout en bout (MI_LOCAL_PGLITE=1). Jamais sur Vercel.
    if (!env.VERCEL && (env.NODE_ENV !== "production" || env.MI_LOCAL_PGLITE === "1")) {
      const { PGlite } = await import("@electric-sql/pglite");
      const lite = new PGlite();
      return (sql: string, params?: unknown[]) => lite.query(sql, params as unknown[]) as unknown as Promise<{ rows: Record<string, unknown>[] }>;
    }
    return null;
  })();
  return cached;
}
