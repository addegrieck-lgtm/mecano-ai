import { db, type SyncTable } from "./db";
import type { AuditEntry, Base } from "./types";
import { uid, nowIso } from "@/lib/util";

type Rec = Base & Record<string, unknown>;

/** Notifie l'indicateur de sauvegarde (en-tête). */
const listeners = new Set<(at: string) => void>();
export function onSaved(fn: (at: string) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emitSaved() {
  const at = nowIso();
  listeners.forEach((fn) => fn(at));
}

export async function audit(entity: string, entityId: string, action: AuditEntry["action"], summary: string) {
  await db.audit.add({ id: uid(), at: nowIso(), entity, entityId, action, summary });
}

async function markDirty(table: SyncTable, id: string) {
  await db.outbox.put({ key: `${table}:${id}`, table, id, at: nowIso() });
}

/**
 * Crée un enregistrement (identifiant et horodatages générés), le marque à synchroniser
 * et l'inscrit au journal.
 */
export async function create<T extends Base>(table: SyncTable, data: Omit<T, "id" | "createdAt" | "updatedAt"> & { id?: string }, summary?: string): Promise<T> {
  const now = nowIso();
  const rec = { ...data, id: data.id ?? uid(), createdAt: now, updatedAt: now } as unknown as T;
  await db.transaction("rw", [db.table(table), db.outbox, db.audit], async () => {
    await db.table(table).add(rec);
    await markDirty(table, rec.id);
    if (summary) await audit(table, rec.id, "creation", summary);
  });
  emitSaved();
  return rec;
}

/** Met à jour partiellement un enregistrement (sauvegarde automatique). */
export async function update<T extends Base>(table: SyncTable, id: string, patch: Partial<T>, auditInfo?: { action?: AuditEntry["action"]; summary: string }) {
  await db.transaction("rw", [db.table(table), db.outbox, db.audit], async () => {
    const cur = (await db.table(table).get(id)) as Rec | undefined;
    if (!cur) throw new Error("Élément introuvable : il a peut-être été supprimé.");
    await db.table(table).put({ ...cur, ...patch, id, updatedAt: nowIso() });
    await markDirty(table, id);
    if (auditInfo) await audit(table, id, auditInfo.action ?? "modification", auditInfo.summary);
  });
  emitSaved();
}

/** Suppression logique : l'élément disparaît de l'interface et la suppression se propage à la synchronisation. */
export async function remove(table: SyncTable, id: string, summary: string) {
  await update(table, id, { deleted: true } as Partial<Base>, { action: "suppression", summary });
}

export async function restore(table: SyncTable, id: string, summary: string) {
  await update(table, id, { deleted: false } as Partial<Base>, { action: "restauration", summary });
}

export const alive = <T extends Base>(rows: T[]) => rows.filter((r) => !r.deleted);

// --- Paramètres locaux (non synchronisés) ---------------------------------

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}
export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value });
  emitSaved();
}
