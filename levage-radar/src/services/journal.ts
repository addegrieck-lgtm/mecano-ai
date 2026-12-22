import { create } from "@/db/repo";
import type { JournalEntry } from "@/db/types";
import { nowIso } from "@/lib/util";

/**
 * Journal d'activité de la bibliothèque technique : recherches, téléchargements, extractions,
 * classements et enrichissements automatiques, avec leurs sources. Consultable dans
 * Bibliothèque technique → Journal.
 */
export async function journal(kind: JournalEntry["kind"], summary: string, extra: Partial<Pick<JournalEntry, "detail" | "entity" | "entityId" | "url" | "result">> = {}) {
  try {
    await create<JournalEntry>("journal", { at: nowIso(), kind, summary, result: "ok", ...extra });
  } catch {
    /* le journal ne doit jamais bloquer une opération */
  }
}
