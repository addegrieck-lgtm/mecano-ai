import { db } from "@/db/db";
import { audit, create, update } from "@/db/repo";
import type { Appointment, AppointmentStatus, Equipment, Family, Inspection, Mission, MissionStatus, MissionType } from "@/db/types";
import { APPOINTMENT_STATUSES, MISSION_STATUSES } from "@/db/types";
import { templateFor } from "@/modules/seed-templates";
import { TYPE_BY_ID } from "@/modules/referential/catalog";
import { composeChecklist } from "@/modules/referential/compose";
import { isoDate, nowIso, siteAddress } from "@/lib/util";

/** Référence lisible et unique : MI-AAAAMMJJ-NN. */
export async function nextMissionRef(date: string): Promise<string> {
  const prefix = `MI-${date.replace(/-/g, "")}-`;
  const same = (await db.missions.toArray()).filter((m) => m.ref.startsWith(prefix)).length;
  return `${prefix}${String(same + 1).padStart(2, "0")}`;
}

export async function createMission(input: { companyId: string; siteId?: string; date: string; type: MissionType; inspector?: string; notes?: string; appointmentId?: string; equipmentIds?: string[]; demo?: boolean }): Promise<Mission> {
  const mission = await create<Mission>(
    "missions",
    {
      ref: await nextMissionRef(input.date),
      companyId: input.companyId,
      siteId: input.siteId,
      date: input.date,
      type: input.type,
      inspector: input.inspector,
      notes: input.notes,
      status: "preparation",
      appointmentId: input.appointmentId,
      demo: input.demo,
    },
    "Mission créée",
  );
  for (const id of input.equipmentIds ?? []) await addEquipmentToMission(mission.id, id);
  return mission;
}

/** Ajoute un équipement à la mission en créant sa fiche individuelle (checklist figée). */
export async function addEquipmentToMission(missionId: string, equipmentId: string): Promise<Inspection> {
  const existing = (await db.inspections.where("missionId").equals(missionId).toArray()).find((i) => i.equipmentId === equipmentId && !i.deleted);
  if (existing) return existing;
  const eq = await db.equipment.get(equipmentId);
  if (!eq) throw new Error("Équipement introuvable.");
  const order = (await db.inspections.where("missionId").equals(missionId).toArray()).filter((i) => !i.deleted).length;
  const type = eq.typeId ? TYPE_BY_ID.get(eq.typeId) : undefined;
  let base: Pick<Inspection, "templateId" | "templateName" | "sections" | "generated">;
  if (type) {
    // Fiche adaptée : organes du type filtrés par la configuration confirmée.
    const custom = (await db.refPoints.toArray()).filter((p) => !p.deleted);
    const comp = composeChecklist(type, eq.config, custom, undefined, eq.modelId);
    base = { templateName: `Fiche adaptée — ${type.label}`, sections: comp.sections, generated: { typeId: type.id, config: structuredClone(eq.config ?? {}), at: nowIso(), excluded: comp.excluded } };
  } else {
    const tpl = templateFor(await db.templates.toArray(), eq.family);
    base = { templateId: tpl?.id, templateName: tpl?.name, sections: structuredClone(tpl?.sections ?? []) };
  }
  // Préparation : rapprochement et documentation relancés si nécessaire (en arrière-plan).
  if ((eq.fields.manufacturer?.value || eq.fields.brand?.value) && !eq.demo) {
    const model = eq.modelId ? await db.models.get(eq.modelId) : undefined;
    if (!model || !model.docSearchAt || Date.now() - Date.parse(model.docSearchAt) > 30 * 86_400_000) {
      const { identificationChanged } = await import("./automation");
      identificationChanged(eq.id);
    }
  }
  return create<Inspection>(
    "inspections",
    { missionId, equipmentId, order, ...base, antecedents: await antecedentsOf(equipmentId, missionId), results: {}, status: "a_faire", demo: eq.demo },
    `Fiche créée pour ${eq.label}`,
  );
}

/**
 * Antécédents : anomalies et observations de la dernière inspection de l'équipement.
 * Ils sont présentés comme historique ; aucun résultat n'est reporté dans la fiche du jour.
 */
export async function antecedentsOf(equipmentId: string, exceptMissionId?: string): Promise<Inspection["antecedents"]> {
  const previous = (await db.inspections.where("equipmentId").equals(equipmentId).toArray())
    .filter((i) => !i.deleted && i.missionId !== exceptMissionId && Object.keys(i.results).length > 0)
    .sort((a, b) => (b.finishedAt ?? b.updatedAt).localeCompare(a.finishedAt ?? a.updatedAt))[0];
  if (!previous) return undefined;
  const labels = new Map(previous.sections.flatMap((s) => s.points.map((p) => [p.id, p.label] as const)));
  const items = Object.entries(previous.results)
    .filter(([, r]) => r.state === "anomalie")
    .map(([id, r]) => ({ label: labels.get(id) ?? "Point supprimé du modèle", comment: r.comment }));
  const observations = (await db.observations.where("inspectionId").equals(previous.id).toArray()).filter((o) => !o.deleted).map((o) => o.text);
  if (!items.length && !observations.length) return undefined;
  const mission = await db.missions.get(previous.missionId);
  return { inspectionId: previous.id, missionRef: mission?.ref ?? "", date: previous.finishedAt ?? previous.updatedAt, items, observations };
}

export async function createEquipment(input: { family: Family; label: string; companyId?: string; siteId?: string; demo?: boolean } & Partial<Equipment>): Promise<Equipment> {
  return create<Equipment>("equipment", { fields: {}, ...input }, `Équipement créé : ${input.label}`);
}

export async function setMissionStatus(m: Mission, status: MissionStatus) {
  const patch: Partial<Mission> = { status };
  const now = nowIso();
  if (status === "en_cours" && !m.startedAt) patch.startedAt = now;
  if (status === "suspendue") patch.suspendedAt = now;
  if (status === "terminee") patch.finishedAt = now;
  await update<Mission>("missions", m.id, patch, { action: "statut", summary: `Mission ${m.ref} : ${MISSION_STATUSES[status]}` });
  if (status === "terminee") {
    for (const i of await db.inspections.where("missionId").equals(m.id).toArray()) {
      if (i.deleted) continue;
      await update<Equipment>("equipment", i.equipmentId, { lastInspectedAt: now });
    }
  }
}

/** Duplique la mission (mêmes équipements, checklists vierges). Observations, essais et photos ne sont pas copiés. */
export async function duplicateMission(m: Mission): Promise<Mission> {
  const insps = (await db.inspections.where("missionId").equals(m.id).toArray()).filter((i) => !i.deleted).sort((a, b) => a.order - b.order);
  const copy = await createMission({ companyId: m.companyId, siteId: m.siteId, date: isoDate(), type: m.type, inspector: m.inspector, notes: m.notes, equipmentIds: insps.map((i) => i.equipmentId) });
  await audit("missions", copy.id, "creation", `Dupliquée depuis ${m.ref}`);
  return copy;
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export async function setAppointmentStatus(a: Appointment, status: AppointmentStatus, extra: Partial<Appointment> = {}) {
  await update<Appointment>("appointments", a.id, { status, ...extra }, { action: "statut", summary: `Intervention : ${APPOINTMENT_STATUSES[status]}` });
}

/** « Y aller » : passe l'intervention en déplacement (heure réelle de départ). */
export async function markDeparted(a: Appointment) {
  if (["en_deplacement", "sur_place", "en_cours", "terminee"].includes(a.status)) return;
  await setAppointmentStatus(a, "en_deplacement", { log: { ...a.log, departedAt: a.log.departedAt ?? nowIso() } });
}

/** « Je suis arrivé » : statut Sur place + heure réelle d'arrivée. */
export async function markArrived(a: Appointment) {
  await setAppointmentStatus(a, "sur_place", { log: { ...a.log, arrivedAt: a.log.arrivedAt ?? nowIso() } });
}

export async function startInspection(a: Appointment) {
  await setAppointmentStatus(a, "en_cours", { log: { ...a.log, arrivedAt: a.log.arrivedAt ?? nowIso(), startedAt: a.log.startedAt ?? nowIso() } });
  if (a.missionId) {
    const m = await db.missions.get(a.missionId);
    if (m && (m.status === "preparation" || m.status === "suspendue")) await setMissionStatus(m, "en_cours");
  }
}

export async function pauseInspection(a: Appointment) {
  const pauses = [...a.log.pauses];
  if (pauses.length && !pauses[pauses.length - 1].to) return;
  pauses.push({ from: nowIso() });
  await update<Appointment>("appointments", a.id, { log: { ...a.log, pauses } }, { summary: "Intervention mise en pause" });
  if (a.missionId) {
    const m = await db.missions.get(a.missionId);
    if (m?.status === "en_cours") await setMissionStatus(m, "suspendue");
  }
}

export async function resumeInspection(a: Appointment) {
  const pauses = [...a.log.pauses];
  const last = pauses[pauses.length - 1];
  if (last && !last.to) pauses[pauses.length - 1] = { ...last, to: nowIso() };
  await update<Appointment>("appointments", a.id, { status: "en_cours", log: { ...a.log, pauses } }, { summary: "Intervention reprise" });
  if (a.missionId) {
    const m = await db.missions.get(a.missionId);
    if (m?.status === "suspendue") await setMissionStatus(m, "en_cours");
  }
}

export async function finishAppointment(a: Appointment) {
  const pauses = a.log.pauses.map((p) => (p.to ? p : { ...p, to: nowIso() }));
  await setAppointmentStatus(a, "terminee", { log: { ...a.log, pauses, finishedAt: nowIso() } });
}

/** Crée la mission à partir de l'intervention (préremplie) et les relie. */
export async function missionFromAppointment(a: Appointment, inspector?: string): Promise<Mission> {
  if (a.missionId) {
    const m = await db.missions.get(a.missionId);
    if (m && !m.deleted) return m;
  }
  if (!a.companyId) throw new Error("Choisissez d'abord l'entreprise de l'intervention.");
  const m = await createMission({
    companyId: a.companyId,
    siteId: a.siteId,
    date: a.date ?? isoDate(),
    type: a.missionType,
    inspector,
    notes: a.notes,
    appointmentId: a.id,
    equipmentIds: a.plannedEquipmentIds,
    demo: a.demo,
  });
  await update<Appointment>("appointments", a.id, { missionId: m.id }, { summary: `Mission ${m.ref} créée depuis l'intervention` });
  return m;
}

/** Adresse d'intervention : celle de l'établissement en priorité, sinon celle saisie. Jamais déduite. */
export async function appointmentAddress(a: Appointment): Promise<string> {
  if (a.siteId) {
    const s = await db.sites.get(a.siteId);
    const addr = siteAddress(s);
    if (addr) return addr;
  }
  return a.address?.trim() ?? "";
}
