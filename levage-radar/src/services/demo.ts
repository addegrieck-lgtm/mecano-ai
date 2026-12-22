import { db, SYNC_TABLES } from "@/db/db";
import { audit, create } from "@/db/repo";
import type { Appointment, Coefficient, Company, IdField, Observation, Site } from "@/db/types";
import { addDays, isoDate, nowIso } from "@/lib/util";
import { addEquipmentToMission, createEquipment, createMission } from "./actions";

/**
 * Données de démonstration ENTIÈREMENT FICTIVES (noms, adresses, numéros de série),
 * marquées « demo » et supprimables en un geste. Aucune valeur n'est présentée comme réelle.
 */
const f = (value: string, status: IdField["status"] = "confirme"): IdField => ({ value, source: "saisie", status, updatedAt: nowIso() });

export async function hasDemo() {
  return (await db.companies.filter((c) => !!c.demo && !c.deleted).count()) > 0;
}

export async function loadDemo() {
  if (await hasDemo()) return;
  const today = isoDate();
  const demo = true;
  const c1 = await create<Company>("companies", { name: "Atelier Fictif Durand (démo)", address: "1 rue de l'Exemple, 00000 Démoville", phone: "01 00 00 00 00", demo, info: "Entreprise fictive pour découvrir l'application." }, "Démo : entreprise créée");
  const c2 = await create<Company>("companies", { name: "Logistique Imaginaire (démo)", address: "Zone fictive, 00000 Exempleville", demo }, "Démo : entreprise créée");
  const s1 = await create<Site>("sites", { companyId: c1.id, name: "Usine principale (démo)", address: "1 rue de l'Exemple", postalCode: "00000", city: "Démoville", contact: "M. Exemple", phone: "06 00 00 00 00", access: "Accueil poste de garde, EPI obligatoires (exemple)", demo }, "Démo : établissement créé");
  const s2 = await create<Site>("sites", { companyId: c2.id, name: "Entrepôt A (démo)", address: "Allée fictive", postalCode: "00000", city: "Exempleville", demo }, "Démo : établissement créé");

  const e1 = await createEquipment({
    family: "pont_roulant",
    label: "Pont roulant hall 1 (démo)",
    companyId: c1.id,
    siteId: s1.id,
    location: "Hall 1, travée 2",
    demo,
    fields: { manufacturer: f("FABRICANT-DÉMO"), model: f("PR-0000"), serial: f("DEMO-0001"), capacity: f("3,2 t"), year: f("2015", "a_confirmer") },
  });
  const e2 = await createEquipment({
    family: "palan",
    label: "Palan électrique poste 4 (démo)",
    companyId: c1.id,
    siteId: s1.id,
    location: "Poste 4",
    demo,
    fields: { manufacturer: f("FABRICANT-DÉMO"), serial: f("DEMO-0002"), capacity: f("1 000 kg", "a_confirmer") },
  });
  const e3 = await createEquipment({ family: "chariot", label: "Chariot élévateur n°3 (démo)", companyId: c2.id, siteId: s2.id, demo, fields: { serial: f("DEMO-0003"), capacity: f("2 500 kg") } });

  const m1 = await createMission({ companyId: c1.id, siteId: s1.id, date: today, type: "VGP", inspector: "Inspecteur démo", notes: "Mission fictive de démonstration.", demo });
  const i1 = await addEquipmentToMission(m1.id, e1.id);
  await addEquipmentToMission(m1.id, e2.id);
  const first = i1.sections[0];
  if (first) {
    const results: typeof i1.results = {};
    first.points.forEach((p, n) => (results[p.id] = { state: n === 1 ? "anomalie" : "conforme", updatedAt: nowIso() }));
    await db.inspections.update(i1.id, { results, status: "en_cours", startedAt: nowIso() });
    const anomaly = first.points[1];
    if (anomaly)
      await create<Observation>("observations", { missionId: m1.id, inspectionId: i1.id, equipmentId: e1.id, sectionId: first.id, organ: first.title, pointId: anomaly.id, text: "Exemple d'observation fictive : usure visible à préciser.", severity: "anomalie", origin: "saisie", validated: true, demo }, "Démo : observation");
  }
  await db.missions.update(m1.id, { status: "en_cours", startedAt: nowIso() });

  const a = (p: Partial<Appointment>) => create<Appointment>("appointments", { missionType: "VGP", status: "planifiee", durationMin: 120, log: { pauses: [] }, demo, ...p }, "Démo : intervention");
  await a({ companyId: c1.id, siteId: s1.id, address: "1 rue de l'Exemple, 00000 Démoville", date: today, start: "08:30", missionId: m1.id, status: "confirmee" });
  await a({ companyId: c2.id, siteId: s2.id, address: "Allée fictive, 00000 Exempleville", date: today, start: "14:00", missionType: "INSPECTION", plannedEquipmentIds: [e3.id] });
  await a({ companyId: c2.id, siteId: s2.id, address: "Allée fictive, 00000 Exempleville", date: addDays(today, 2), start: "09:00", durationMin: 180, missionType: "MES" });
  await a({ title: "Intervention à planifier (démo)", status: "a_planifier", missionType: "RES" });

  await create<Coefficient>("coefficients", {
    label: "Coefficient d'exemple — NE PAS UTILISER",
    value: 1.1,
    family: "pont_roulant",
    testKind: "dynamique",
    source: "Valeur fictive de démonstration",
    status: "a_confirmer",
    notes: "Exemple fictif : remplacez par le coefficient de votre référentiel, avec sa source.",
    demo,
  });
  await audit("application", "demo", "creation", "Données de démonstration chargées");
}

/**
 * Supprime toutes les données marquées « démo ». Une marque de suppression est conservée et
 * synchronisée pour que la suppression se propage aux autres appareils ; le contenu des photos est vidé.
 */
export async function purgeDemo() {
  const at = nowIso();
  const demoMissions = new Set((await db.missions.filter((m) => !!m.demo).toArray()).map((m) => m.id));
  await db.transaction("rw", [...SYNC_TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const t of SYNC_TABLES) {
      const rows = (await db
        .table(t)
        .filter((r: { demo?: boolean; missionId?: string; deleted?: boolean }) => !r.deleted && (!!r.demo || (!!r.missionId && demoMissions.has(r.missionId))))
        .toArray()) as Record<string, unknown>[];
      for (const r of rows) {
        const tomb: Record<string, unknown> = { ...r, deleted: true, updatedAt: at };
        if (t === "photos") Object.assign(tomb, { blob: new Blob([]), thumb: new Blob([]), annotated: undefined });
        if (t === "documents") Object.assign(tomb, { file: undefined, pagesText: undefined });
        await db.table(t).put(tomb);
        await db.outbox.put({ key: `${t}:${r.id}`, table: t, id: r.id as string, at });
      }
    }
  });
  await audit("application", "demo", "suppression", "Données de démonstration supprimées");
}

