import { db, SYNC_TABLES, type SyncTable } from "@/db/db";
import type { Base } from "@/db/types";
import { audit, getSetting, setSetting } from "@/db/repo";
import { uid, nowIso } from "@/lib/util";
import { decryptString, deserializeRecord, encryptString, serializeRecord } from "./crypto";
import { getSyncKey } from "./lock";
import { mergeIncoming, prepareForSync } from "./photos";

/**
 * Synchronisation entre appareils.
 * - Les modifications locales sont placées dans `outbox` puis envoyées, chiffrées (AES-GCM).
 * - Par enregistrement, la version la plus récente l'emporte.
 * - Si une modification locale non envoyée est remplacée par une version distante plus récente,
 *   la version locale est conservée dans `conflicts` pour pouvoir être restaurée.
 */

export type SyncState =
  | { kind: "idle"; lastAt?: string }
  | { kind: "running" }
  | { kind: "offline"; lastAt?: string }
  | { kind: "error"; message: string; lastAt?: string }
  | { kind: "unavailable"; reason: string };

let state: SyncState = { kind: "idle" };
const subs = new Set<(s: SyncState) => void>();
export const getSyncState = () => state;
export function onSyncState(fn: (s: SyncState) => void) {
  subs.add(fn);
  fn(state); // état courant immédiatement : aucun changement ne peut être manqué
  return () => {
    subs.delete(fn);
  };
}
function setState(s: SyncState) {
  state = s;
  subs.forEach((f) => f(s));
}

const CURSOR = "sync.cursor";
const LAST = "sync.lastAt";
const BATCH_BYTES = 2_500_000;

interface Pulled {
  t: string;
  id: string;
  u: string;
  p: string;
}

async function post(body: unknown) {
  const res = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string; pull?: Pulled[]; cursor?: number; more?: boolean };
  if (!res.ok) throw Object.assign(new Error(json.error ?? `Erreur ${res.status}`), { code: json.code, status: res.status });
  return json;
}

async function buildBatches(key: CryptoKey) {
  const entries = await db.outbox.toArray();
  type Batch = { keys: { key: string; at: string }[]; push: { t: string; id: string; u: string; p: string }[] };
  const batches: Batch[] = [];
  let cur: Batch = { keys: [], push: [] };
  let size = 0;
  for (const e of entries) {
    const rec = (await db.table(e.table).get(e.id)) as (Base & Record<string, unknown>) | undefined;
    if (!rec) {
      await db.outbox.delete(e.key);
      continue;
    }
    const p = await encryptString(key, await serializeRecord(await prepareForSync(e.table, rec)));
    if (size + p.length > BATCH_BYTES && cur.push.length) {
      batches.push(cur);
      cur = { keys: [], push: [] };
      size = 0;
    }
    cur.keys.push({ key: e.key, at: e.at });
    cur.push.push({ t: e.table, id: e.id, u: rec.updatedAt, p });
    size += p.length;
  }
  if (cur.push.length) batches.push(cur);
  return batches;
}

async function applyPulled(key: CryptoKey, rows: Pulled[]) {
  for (const r of rows) {
    if (!(SYNC_TABLES as readonly string[]).includes(r.t)) continue;
    const table = r.t as SyncTable;
    let remote: Base & Record<string, unknown>;
    try {
      remote = deserializeRecord(await decryptString(key, r.p)) as Base & Record<string, unknown>;
    } catch {
      continue; // chiffré avec une autre clé (ancien digicode) : ignoré
    }
    await db.transaction("rw", [db.table(table), db.outbox, db.conflicts], async () => {
      const local = (await db.table(table).get(r.id)) as (Base & Record<string, unknown>) | undefined;
      if (local && local.updatedAt >= remote.updatedAt) return;
      const pending = await db.outbox.get(`${table}:${r.id}`);
      if (local && pending) {
        await db.conflicts.add({ id: uid(), at: nowIso(), table, recordId: r.id, localVersion: await serializeRecord(local) });
        await db.outbox.delete(pending.key);
      }
      await db.table(table).put(mergeIncoming(table, local, remote));
    });
  }
}

let running: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  running ??= (async () => {
    const key = await getSyncKey();
    if (!key) {
      const serverOk = await getSetting<boolean | null>("sync.serverAvailable", null);
      setState({
        kind: "unavailable",
        reason: serverOk === false ? "Aucune base de données n'est configurée sur le serveur : les données restent sur cet appareil." : "Saisissez le digicode en ligne une fois pour activer la synchronisation sur cet appareil.",
      });
      return;
    }
    if (!navigator.onLine) {
      setState({ kind: "offline", lastAt: await getSetting<string | undefined>(LAST, undefined) });
      return;
    }
    setState({ kind: "running" });
    try {
      let cursor = await getSetting<number>(CURSOR, 0);
      const batches = await buildBatches(key);
      // Envoi des lots, puis réception de tout ce qui a changé depuis le dernier curseur.
      for (const b of batches) {
        await post({ since: Number.MAX_SAFE_INTEGER, push: b.push });
        // Ne retire de la file que les entrées non modifiées pendant l'envoi.
        await db.transaction("rw", db.outbox, async () => {
          for (const k of b.keys) if ((await db.outbox.get(k.key))?.at === k.at) await db.outbox.delete(k.key);
        });
      }
      for (;;) {
        const res = await post({ since: cursor, push: [] });
        await applyPulled(key, res.pull ?? []);
        cursor = res.cursor ?? cursor;
        await setSetting(CURSOR, cursor);
        if (!res.more) break;
      }
      const at = nowIso();
      await setSetting(LAST, at);
      if (batches.length) await audit("synchronisation", "-", "synchronisation", `${batches.reduce((s, b) => s + b.push.length, 0)} élément(s) envoyé(s)`);
      setState({ kind: "idle", lastAt: at });
    } catch (e) {
      const err = e as Error & { code?: string; status?: number };
      const lastAt = await getSetting<string | undefined>(LAST, undefined);
      if (err.code === "NO_DB") setState({ kind: "unavailable", reason: err.message });
      else if (err instanceof TypeError) setState({ kind: "offline", lastAt });
      else setState({ kind: "error", message: err.message, lastAt });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

export async function pendingCount() {
  return db.outbox.count();
}

/** Restaure la version locale écartée lors d'un conflit (elle devient la plus récente). */
export async function restoreConflict(conflictId: string) {
  const c = await db.conflicts.get(conflictId);
  if (!c) return;
  const rec = deserializeRecord(c.localVersion) as unknown as Base;
  rec.updatedAt = nowIso();
  await db.table(c.table).put(rec);
  await db.outbox.put({ key: `${c.table}:${c.recordId}`, table: c.table as SyncTable, id: c.recordId, at: nowIso() });
  await db.conflicts.update(conflictId, { resolved: true });
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Synchronisation automatique : au démarrage, au retour du réseau, après modifications, toutes les 2 min. */
export function startAutoSync() {
  if (timer) return;
  void syncNow();
  window.addEventListener("online", () => void syncNow());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow();
  });
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => void syncNow(), 4000);
  };
  db.outbox.hook("creating", schedule);
  db.outbox.hook("updating", schedule);
  timer = setInterval(() => void syncNow(), 120_000);
}
