import { db } from "@/db/db";
import { update } from "@/db/repo";
import type { ChecklistSection, Equipment, Inspection } from "@/db/types";
import { nowIso } from "@/lib/util";
import { OPTION_BY_ID, TYPE_BY_ID } from "@/modules/referential/catalog";
import { composeChecklist } from "@/modules/referential/compose";
import type { ConfigValue } from "@/modules/referential/model";

export async function setEquipmentType(eq: Equipment, typeId: string | undefined) {
  const type = typeId ? TYPE_BY_ID.get(typeId) : undefined;
  await update<Equipment>("equipment", eq.id, { typeId, ...(type ? { family: type.legacy } : {}) }, { summary: type ? `Type : ${type.label}` : "Type retiré" });
}

export async function setConfigOption(eq: Equipment, option: string, value: string | undefined, status: ConfigValue["status"] = "confirme") {
  const fresh = (await db.equipment.get(eq.id)) ?? eq;
  const config = { ...(fresh.config ?? {}) };
  if (value) config[option] = { value, status, updatedAt: nowIso() };
  else delete config[option];
  const o = OPTION_BY_ID.get(option);
  const label = o?.choices.find((c) => c.id === value)?.label ?? "non renseigné";
  await update<Equipment>("equipment", eq.id, { config }, { summary: `${o?.label ?? option} : ${label}${value && status === "a_confirmer" ? " (à confirmer)" : ""}` });
}

/**
 * Met la fiche d'une inspection en accord avec le type et la configuration actuels.
 * Rien n'est perdu : un point déjà renseigné qui ne figure plus dans la nouvelle composition
 * est conservé dans une section dédiée.
 */
export async function refreshInspectionSheet(inspectionId: string): Promise<{ added: number; kept: number }> {
  const insp = await db.inspections.get(inspectionId);
  if (!insp) throw new Error("Fiche introuvable.");
  const eq = await db.equipment.get(insp.equipmentId);
  const type = eq?.typeId ? TYPE_BY_ID.get(eq.typeId) : undefined;
  if (!eq || !type) throw new Error("Choisissez d'abord le type de l'équipement.");
  const custom = (await db.refPoints.toArray()).filter((p) => !p.deleted);
  const comp = composeChecklist(type, eq.config, custom, undefined, eq.modelId);
  const before = new Set(insp.sections.flatMap((s) => s.points.map((p) => p.id)));
  const after = new Set(comp.sections.flatMap((s) => s.points.map((p) => p.id)));
  const orphans = insp.sections.flatMap((s) => s.points.filter((p) => !after.has(p.id) && insp.results[p.id]));
  const sections: ChecklistSection[] = [...comp.sections];
  if (orphans.length) sections.push({ id: "conserves", title: "Points renseignés conservés de la fiche précédente", points: orphans });
  const added = [...after].filter((id) => !before.has(id)).length;
  await update<Inspection>(
    "inspections",
    inspectionId,
    { sections, templateId: undefined, templateName: `Fiche adaptée — ${type.label}`, generated: { typeId: type.id, config: structuredClone(eq.config ?? {}), at: nowIso(), excluded: comp.excluded } },
    { summary: `Fiche mise à jour selon le type et la configuration (${added} point(s) ajouté(s), ${orphans.length} conservé(s))` },
  );
  return { added, kept: orphans.length };
}
