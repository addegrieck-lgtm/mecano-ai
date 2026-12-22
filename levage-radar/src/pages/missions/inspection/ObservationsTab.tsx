import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil, Trash2, MessageSquare } from "lucide-react";
import { db } from "@/db/db";
import { remove, update } from "@/db/repo";
import { SEVERITIES, type Equipment, type Inspection, type Observation, type Severity } from "@/db/types";
import { Card, CardHeader, EmptyState } from "@/components/ui/surface";
import { IconButton, Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { useConfirm } from "@/components/ui/overlay";
import { SeverityBadge } from "@/components/domain/badges";
import { ObservationComposer } from "@/components/domain/ObservationComposer";
import { formatDateTime } from "@/lib/util";

const ORIGIN: Record<Observation["origin"], string> = { saisie: "saisie", dictee: "dictée", bibliotheque: "bibliothèque", reformulee: "reformulée puis validée" };

export function ObservationsTab({ inspection, equipment }: { inspection: Inspection; equipment: Equipment }) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ text: string; severity: Severity }>({ text: "", severity: "anomalie" });
  const list = useLiveQuery(async () => (await db.observations.where("inspectionId").equals(inspection.id).toArray()).filter((o) => !o.deleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [inspection.id]);
  const pointLabel = (id?: string) => inspection.sections.flatMap((s) => s.points).find((p) => p.id === id)?.label;

  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader title="Nouvelle observation" subtitle="Saisie, dictée ou bibliothèque — validée par vous uniquement" />
        <ObservationComposer target={{ missionId: inspection.missionId, inspectionId: inspection.id, equipmentId: equipment.id, family: equipment.family, organ: "Général" }} />
      </Card>
      <Card padded={false}>
        <div className="p-4 md:p-5 pb-3">
          <CardHeader title={`Observations (${list?.length ?? 0})`} icon={MessageSquare} />
        </div>
        {list && list.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Aucune observation">
            Les observations ajoutées depuis la checklist apparaissent aussi ici.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {list?.map((o) => (
              <li key={o.id} className="px-4 md:px-5 py-3.5">
                {editing === o.id ? (
                  <div className="grid gap-2">
                    <Textarea value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} rows={3} aria-label="Observation" />
                    <div className="flex flex-wrap gap-2 items-center">
                      <Select value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as Severity })} aria-label="Nature" className="w-44">
                        {Object.entries(SEVERITIES).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                      <span className="flex-1" />
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        Annuler
                      </Button>
                      <Button
                        variant="primary"
                        onClick={async () => {
                          await update<Observation>("observations", o.id, { text: draft.text.trim(), severity: draft.severity, validated: true }, { summary: "Observation modifiée" });
                          setEditing(null);
                        }}
                      >
                        Enregistrer
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <SeverityBadge severity={o.severity} />
                        <span className="text-xs text-fg-3">
                          {[o.organ, pointLabel(o.pointId)].filter(Boolean).join(" › ")}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{o.text}</p>
                      <p className="text-[11px] text-fg-3 mt-1.5">
                        {formatDateTime(o.updatedAt)} · {ORIGIN[o.origin]}
                        {!o.validated && " · non validée"}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1">
                      <IconButton
                        icon={Pencil}
                        size="sm"
                        label="Modifier"
                        onClick={() => {
                          setDraft({ text: o.text, severity: o.severity });
                          setEditing(o.id);
                        }}
                      />
                      <IconButton icon={Trash2} size="sm" label="Supprimer" onClick={async () => (await confirm({ title: "Supprimer cette observation ?", confirmLabel: "Supprimer", danger: true })) && remove("observations", o.id, "Observation supprimée")} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
