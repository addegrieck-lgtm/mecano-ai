import type { IncomingMessage, ServerResponse } from "node:http";
import type { ApiRequest, ApiResponse, Env, Query } from "./core.js";
import { getQuery } from "./db.js";

type Handler = (req: ApiRequest, env: Env, q: Query | null) => Promise<ApiResponse>;

function clientIp(req: IncomingMessage): string {
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || req.socket?.remoteAddress || "inconnue";
}

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<unknown> {
  if (req.body !== undefined) return req.body;
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Adapte un gestionnaire pur au format Node (Vercel Functions et serveur de développement). */
export function nodeHandler(handler: Handler) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse) => {
    try {
      const env = process.env as Env;
      const q = await getQuery().catch((e) => {
        console.error("[db]", e);
        return null;
      });
      const out = await handler({ method: req.method ?? "GET", headers: req.headers, body: await readBody(req), ip: clientIp(req) }, env, q);
      res.statusCode = out.status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      if (out.cookies?.length) res.setHeader("Set-Cookie", out.cookies);
      res.end(JSON.stringify(out.body));
    } catch (e) {
      console.error("[api]", e);
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Erreur du serveur. Réessayez plus tard." }));
    }
  };
}
