import { db } from "@/db/db";
import { nowIso } from "@/lib/util";
import { builtinTemplates } from "@/modules/seed-templates";
import { builtinLibrary } from "@/modules/seed-library";

/**
 * Premier lancement : installe les modèles de checklists et formulations génériques.
 * Ils ne sont pas marqués à synchroniser : chaque appareil les installe lui-même,
 * seules les modifications de l'utilisateur sont synchronisées.
 */
export async function bootstrap() {
  const now = nowIso();
  await db.transaction("rw", db.templates, db.library, async () => {
    for (const t of builtinTemplates()) if (!(await db.templates.get(t.id))) await db.templates.add({ ...t, createdAt: "2000-01-01T00:00:00.000Z", updatedAt: "2000-01-01T00:00:00.000Z" });
    for (const l of builtinLibrary()) if (!(await db.library.get(l.id))) await db.library.add({ ...l, createdAt: "2000-01-01T00:00:00.000Z", updatedAt: "2000-01-01T00:00:00.000Z" });
  });
  if (navigator.storage?.persist) {
    // Demande au navigateur de ne pas effacer les données locales en cas de manque d'espace.
    try {
      await navigator.storage.persist();
    } catch {
      /* non pris en charge */
    }
  }
  return now;
}
