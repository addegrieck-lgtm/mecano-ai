import { db } from "@/db/db";
import { nowIso } from "@/lib/util";
import { builtinTemplates } from "@/modules/seed-templates";
import { builtinLibrary } from "@/modules/seed-library";
import { getSetting, setSetting } from "@/db/repo";
import { journal } from "./journal";

/** Instantané conservé lors d'un changement de version du schéma (restauration possible). */
export const MIGRATION_BACKUP_KEY = "backup:migration";

async function migrationSnapshot() {
  const seen = await getSetting<number>("schemaVersion", 0);
  if (seen >= db.verno) return;
  const hasData = (await db.equipment.count()) + (await db.missions.count()) + (await db.companies.count()) > 0;
  if (hasData) {
    // La migration est purement additive ; l'instantané garantit malgré tout un retour arrière.
    const { buildBackup } = await import("./export");
    const blob = await buildBackup();
    await setSetting(MIGRATION_BACKUP_KEY, { at: nowIso(), from: seen || 1, to: db.verno, blob });
    await journal("migration", `Passage de la base en version ${db.verno} : instantané de sauvegarde conservé`, { detail: `${Math.round(blob.size / 1024)} ko — téléchargeable dans Paramètres → Données.` });
  }
  await setSetting("schemaVersion", db.verno);
}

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
  try {
    const { seedManufacturers } = await import("./automation");
    await seedManufacturers();
  } catch (e) {
    console.warn("Catalogue fabricants non installé", e);
  }
  try {
    await migrationSnapshot();
  } catch (e) {
    console.warn("Instantané de migration impossible", e);
  }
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
