import type { DocumentRef, Equipment, IdFieldKey, Inspection, Mission, Observation, Photo, TestRecord } from "@/db/types";
import { ID_FIELDS } from "@/db/types";

export interface Progress {
  total: number;
  done: number;
  anomalies: number;
  pending: number;
  pct: number;
}

/** Progression d'une fiche : un point est renseigné s'il a un état autre que « à contrôler ». */
export function inspectionProgress(i: Pick<Inspection, "sections" | "results">): Progress {
  let total = 0;
  let done = 0;
  let anomalies = 0;
  for (const s of i.sections)
    for (const p of s.points) {
      total++;
      const r = i.results[p.id];
      if (r && r.state !== "a_controler") done++;
      if (r?.state === "anomalie") anomalies++;
    }
  return { total, done, anomalies, pending: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function missionProgress(inspections: Inspection[]): Progress {
  const acc = inspections.filter((i) => !i.deleted).map(inspectionProgress);
  const total = acc.reduce((s, p) => s + p.total, 0);
  const done = acc.reduce((s, p) => s + p.done, 0);
  return { total, done, anomalies: acc.reduce((s, p) => s + p.anomalies, 0), pending: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ---------------------------------------------------------------------------
// Assistant anti-oubli
// ---------------------------------------------------------------------------

export interface Finding {
  level: "bloquant" | "attention";
  inspectionId?: string;
  equipmentLabel?: string;
  tab?: "controle" | "identification" | "observations" | "photos" | "essais" | "documentation";
  message: string;
}

export interface MissionBundle {
  mission: Mission;
  inspections: Inspection[];
  equipment: Map<string, Equipment>;
  observations: Observation[];
  tests: TestRecord[];
  photos: Photo[];
  documents: DocumentRef[];
}

const KEY_FIELDS: IdFieldKey[] = ["manufacturer", "model", "serial", "capacity"];

/**
 * Analyse une mission avant clôture et liste ce qui reste à compléter.
 * Aucune valeur n'est complétée automatiquement : l'inspecteur décide.
 */
export function antiOubli(b: MissionBundle): Finding[] {
  const out: Finding[] = [];
  const m = b.mission;
  if (!m.companyId) out.push({ level: "bloquant", message: "Entreprise non renseignée." });
  if (!m.siteId) out.push({ level: "attention", message: "Établissement non renseigné : l'adresse d'intervention n'est pas précisée." });
  if (!m.inspector?.trim()) out.push({ level: "attention", message: "Inspecteur non renseigné." });
  const insps = b.inspections.filter((i) => !i.deleted);
  if (!insps.length) out.push({ level: "bloquant", message: "Aucun équipement dans la mission." });

  for (const i of insps) {
    const eq = b.equipment.get(i.equipmentId);
    const label = eq?.label ?? "Équipement";
    const base = { inspectionId: i.id, equipmentLabel: label };
    const p = inspectionProgress(i);
    if (p.pending) out.push({ ...base, level: "bloquant", tab: "controle", message: `${p.pending} point(s) de contrôle non renseigné(s).` });

    if (eq) {
      for (const k of KEY_FIELDS) {
        const f = eq.fields[k];
        if (!f || !f.value.trim()) out.push({ ...base, level: "attention", tab: "identification", message: `${ID_FIELDS[k]} non renseigné(e).` });
        else if (f.status === "a_confirmer") out.push({ ...base, level: "attention", tab: "identification", message: `${ID_FIELDS[k]} à confirmer (${f.source === "ocr" ? "lecture automatique" : "non validée"}).` });
      }
    }

    const obs = b.observations.filter((o) => !o.deleted && o.inspectionId === i.id);
    for (const [pointId, r] of Object.entries(i.results)) {
      if (r.state !== "anomalie") continue;
      const hasObs = obs.some((o) => o.pointId === pointId) || !!r.comment?.trim();
      if (!hasObs) {
        const point = i.sections.flatMap((s) => s.points).find((pt) => pt.id === pointId);
        out.push({ ...base, level: "bloquant", tab: "controle", message: `Anomalie sans observation : « ${point?.label ?? "point"} ».` });
      }
      const hasPhoto = b.photos.some((ph) => !ph.deleted && ph.inspectionId === i.id && ph.pointId === pointId);
      if (!hasPhoto) {
        const point = i.sections.flatMap((s) => s.points).find((pt) => pt.id === pointId);
        out.push({ ...base, level: "attention", tab: "photos", message: `Anomalie sans photo : « ${point?.label ?? "point"} ».` });
      }
    }
    for (const o of obs) {
      if (o.text.trim().length < 8) out.push({ ...base, level: "attention", tab: "observations", message: "Observation très courte, à compléter." });
      if (!o.validated) out.push({ ...base, level: "bloquant", tab: "observations", message: `Observation non validée : « ${o.text.slice(0, 50)}${o.text.length > 50 ? "…" : ""} ».` });
      if (/\[[^\]]+\]/.test(o.text)) out.push({ ...base, level: "bloquant", tab: "observations", message: "Observation contenant un champ à compléter entre crochets." });
    }
    for (const t of b.tests.filter((t) => !t.deleted && t.inspectionId === i.id)) {
      if (t.status === "a_determiner") out.push({ ...base, level: "attention", tab: "essais", message: "Applicabilité d'un essai non déterminée." });
      if (t.status === "applicable") out.push({ ...base, level: "bloquant", tab: "essais", message: "Essai applicable non réalisé ou non documenté." });
      if (t.status === "realise") {
        if (!t.observedResult?.trim()) out.push({ ...base, level: "bloquant", tab: "essais", message: "Essai réalisé sans résultat observé." });
        if ((t.kind === "statique" || t.kind === "dynamique") && !t.appliedLoad?.trim()) out.push({ ...base, level: "bloquant", tab: "essais", message: "Essai réalisé sans charge réellement appliquée." });
        if (!t.performedAt) out.push({ ...base, level: "attention", tab: "essais", message: "Date de réalisation de l'essai manquante." });
        if (t.calculation && t.calculation.validation !== "valide") out.push({ ...base, level: "attention", tab: "essais", message: "Valeur calculée non validée par l'inspecteur." });
      }
      if (t.status === "non_realise" && !t.comments?.trim()) out.push({ ...base, level: "attention", tab: "essais", message: "Essai non réalisé sans justification." });
    }
    if (eq && !b.photos.some((ph) => !ph.deleted && ph.equipmentId === eq.id && ph.kind === "plaque"))
      out.push({ ...base, level: "attention", tab: "identification", message: "Pas de photo de la plaque signalétique." });
    const docs = b.documents.filter((d) => !d.deleted && d.equipmentIds.includes(i.equipmentId));
    if (docs.some((d) => d.matchLevel === "incertain" || d.matchLevel === "variante"))
      out.push({ ...base, level: "attention", tab: "documentation", message: "Documentation associée dont la correspondance avec le modèle reste à vérifier." });
    // Incohérence : point conforme alors qu'une observation d'anomalie lui est rattachée.
    for (const o of obs.filter((o) => o.severity === "anomalie" && o.pointId)) {
      if (i.results[o.pointId!]?.state === "conforme")
        out.push({ ...base, level: "bloquant", tab: "controle", message: "Incohérence : point marqué conforme avec une observation d'anomalie rattachée." });
    }
  }
  return out;
}
