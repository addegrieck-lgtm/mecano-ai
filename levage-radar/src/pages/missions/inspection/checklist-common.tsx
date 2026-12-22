import { METHODS } from "@/modules/referential/model";
import { NatureBadge } from "@/components/domain/badges";
import { Badge } from "@/components/ui/surface";
import { Check, X, Minus, CircleDot, MessageSquarePlus, Camera } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import type { ChecklistPoint, Equipment, Inspection, PointResult, PointState } from "@/db/types";
import { AutoField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { PhotoGallery } from "@/components/domain/photos";
import { nowIso } from "@/lib/util";

export const STATE_UI: { state: PointState; icon: typeof Check; active: string; label: string }[] = [
  { state: "conforme", icon: Check, active: "bg-ok text-white border-ok", label: "Conforme" },
  { state: "anomalie", icon: X, active: "bg-danger text-white border-danger", label: "Anomalie" },
  { state: "na", icon: Minus, active: "bg-fg-3 text-bg border-fg-3", label: "N/A" },
  { state: "a_controler", icon: CircleDot, active: "bg-warn text-[#1b1d21] border-warn", label: "À contrôler" },
];

export const isPending = (r?: PointResult) => !r || r.state === "a_controler";

/**
 * Enregistre l'état d'un point à partir de la version enregistrée de la fiche (et non d'une copie
 * affichée, éventuellement en retard) : deux saisies rapprochées ne s'écrasent jamais.
 * Rien n'est jamais déclaré conforme sans action de l'inspecteur. Renvoie l'état précédent.
 */
export async function setPoint(inspectionId: string, pointId: string, patch: Partial<PointResult>): Promise<PointResult | undefined> {
  return db.transaction("rw", [db.inspections, db.outbox, db.audit], async () => {
    const insp = await db.inspections.get(inspectionId);
    if (!insp) throw new Error("Fiche introuvable.");
    const prev = insp.results[pointId];
    const next: PointResult = { ...prev, ...patch, state: patch.state ?? prev?.state ?? "a_controler", updatedAt: nowIso() };
    await update<Inspection>("inspections", inspectionId, {
      results: { ...insp.results, [pointId]: next },
      status: insp.status === "a_faire" ? "en_cours" : insp.status,
      startedAt: insp.startedAt ?? nowIso(),
    });
    return prev;
  });
}

/** Annulation : remet le point exactement dans l'état précédent (ou non renseigné). */
export async function restorePoint(inspectionId: string, pointId: string, prev: PointResult | undefined) {
  await db.transaction("rw", [db.inspections, db.outbox, db.audit], async () => {
    const insp = await db.inspections.get(inspectionId);
    if (!insp) return;
    const results = { ...insp.results };
    if (prev) results[pointId] = prev;
    else delete results[pointId];
    await update<Inspection>("inspections", inspectionId, { results }, { summary: "Choix annulé sur un point de contrôle" });
  });
}

/** Détail d'un point : mesure, référence, commentaire, observation et photos. */
export function PointDetail({ inspection, equipment, pointId, help, point, onObservation }: { inspection: Inspection; equipment: Equipment; pointId: string; help?: string; point?: ChecklistPoint; onObservation: () => void }) {
  const r = inspection.results[pointId];
  return (
    <div className="grid gap-3 rounded-lg bg-bg-2 p-3">
      {help && <p className="text-xs text-fg-2">{help}</p>}
      {point && (point.method || point.nature || point.anomalies?.length || point.uncertain) && (
        <div className="grid gap-1.5 text-xs text-fg-2">
          <div className="flex flex-wrap items-center gap-2">
            {point.method && <span>Méthode : {METHODS[point.method]}</span>}
            {point.nature && <NatureBadge nature={point.nature} />}
            {point.uncertain && <Badge tone="warn">Présence à confirmer selon la configuration</Badge>}
          </div>
          {point.reference && <span>Référence : {point.reference}</span>}
          {!!point.anomalies?.length && <span className="text-fg-3">Anomalies possibles : {point.anomalies.join(" · ")}</span>}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <AutoField label="Mesure" optional value={r?.measure} onSave={async (v) => void (await setPoint(inspection.id, pointId, { measure: v }))} placeholder="Valeur relevée et unité" />
        <AutoField label="Référence" optional value={r?.reference} onSave={async (v) => void (await setPoint(inspection.id, pointId, { reference: v }))} placeholder="Notice, procédure, page…" />
      </div>
      <AutoField label="Commentaire" optional multiline rows={2} value={r?.comment} onSave={async (v) => void (await setPoint(inspection.id, pointId, { comment: v }))} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={MessageSquarePlus} onClick={onObservation}>
          Observation
        </Button>
      </div>
      <div>
        <p className="text-xs font-medium text-fg-2 mb-2 flex items-center gap-1.5">
          <Camera className="size-3.5" /> Photos du point
        </p>
        <PhotoGallery link={{ inspectionId: inspection.id, pointId, equipmentId: equipment.id, missionId: inspection.missionId }} emptyText="Aucune photo pour ce point." />
      </div>
    </div>
  );
}
