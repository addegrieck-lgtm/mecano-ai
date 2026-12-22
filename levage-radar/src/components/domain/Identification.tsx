import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ScanText, Check, Ban, Loader2, Info, Pencil } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { FAMILIES, ID_FIELDS, type Equipment, type Family, type IdField, type IdFieldKey, type Photo } from "@/db/types";
import { Button, IconButton } from "@/components/ui/button";
import { AutoField, Input } from "@/components/ui/field";
import { Badge, Card, CardHeader } from "@/components/ui/surface";
import { useToast } from "@/components/ui/overlay";
import { FieldStatusBadge } from "./badges";
import { PhotoInput, Thumb, PhotoViewer } from "./photos";
import { FamilySelect } from "./pickers";
import { readPlate, type OcrResult } from "@/services/ocr";
import { nowIso } from "@/lib/util";
import { identificationChanged } from "@/services/automation";
import { CatalogCard, FieldHistoryCard, TypeAndConfig } from "./TechnicalProfile";

const SOURCE_LABEL: Record<IdField["source"], string> = { saisie: "Saisie", ocr: "Lecture de plaque", documentation: "Documentation", historique: "Historique" };

export async function setField(eq: Equipment, key: IdFieldKey, patch: Partial<IdField>) {
  const fresh = (await db.equipment.get(eq.id)) ?? eq;
  const cur = fresh.fields[key];
  const next: IdField = { value: "", source: "saisie", status: "a_confirmer", ...cur, ...patch, updatedAt: nowIso() };
  // Une valeur remplacée est conservée dans l'historique, avec sa date et sa source.
  const history = [...(fresh.fieldHistory ?? [])];
  if (cur?.value && cur.value !== next.value) history.push({ key, value: cur.value, source: cur.source, status: cur.status, sourceRef: cur.sourceRef, since: cur.updatedAt, replacedAt: next.updatedAt });
  const changed = cur?.value !== next.value || cur?.status !== next.status;
  await update<Equipment>("equipment", eq.id, { fields: { ...fresh.fields, [key]: next }, fieldHistory: history }, { summary: `${ID_FIELDS[key]} : ${next.value || "—"} (${next.status === "confirme" ? "confirmé" : next.status === "indisponible" ? "indisponible" : "à confirmer"})` });
  if (changed) identificationChanged(eq.id, key);
}

/**
 * Identification de l'équipement : chaque caractéristique porte sa valeur, sa source, son niveau de
 * confiance et son statut. La lecture de plaque ne fait que proposer ; rien d'illisible n'est complété.
 */
export function IdentificationPanel({ equipment, missionId, inspectionId }: { equipment: Equipment; missionId?: string; inspectionId?: string }) {
  const toast = useToast();
  const [ocr, setOcr] = useState<(OcrResult & { photoId: string }) | null>(null);
  const [progress, setProgress] = useState<{ pct: number; step: string } | null>(null);
  const [viewer, setViewer] = useState<Photo | null>(null);
  const [editing, setEditing] = useState<IdFieldKey | null>(null);
  const plates = useLiveQuery(async () => (await db.photos.where("equipmentId").equals(equipment.id).toArray()).filter((p) => !p.deleted && p.kind === "plaque").sort((a, b) => b.takenAt.localeCompare(a.takenAt)), [equipment.id], []);

  const runOcr = async (photo: Photo) => {
    setProgress({ pct: 0, step: "Préparation" });
    try {
      const r = await readPlate(photo.blob, (pct, step) => setProgress({ pct, step }));
      setOcr({ ...r, photoId: photo.id });
      if (!r.candidates.length) toast("Aucune donnée exploitable reconnue : saisissez les valeurs manuellement.", "info");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setProgress(null);
    }
  };

  const applyCandidate = async (key: IdFieldKey, value: string, confidence: number, photoId: string) => {
    const fresh = (await db.equipment.get(equipment.id))!;
    await setField(fresh, key, { value, source: "ocr", confidence, status: "a_confirmer", sourceRef: `photo:${photoId}` });
    if (!fresh.platePhotoId) await update<Equipment>("equipment", equipment.id, { platePhotoId: photoId });
  };

  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader title="Équipement" />
        <div className="grid sm:grid-cols-2 gap-4">
          <AutoField label="Désignation" value={equipment.label} onSave={async (v) => {
              if (v.trim()) await update<Equipment>("equipment", equipment.id, { label: v.trim() });
            }} />
          <FamilySelect value={equipment.family} onChange={(v) => update<Equipment>("equipment", equipment.id, { family: v as Family }, { summary: `Famille : ${FAMILIES[v as Family]}` })} />
          <AutoField label="Emplacement" optional value={equipment.location} onSave={(v) => update<Equipment>("equipment", equipment.id, { location: v })} />
          <AutoField label="Repère interne client" optional value={equipment.internalRef} onSave={(v) => update<Equipment>("equipment", equipment.id, { internalRef: v })} />
          <AutoField label="Particularités" optional multiline rows={2} className="sm:col-span-2" value={equipment.configuration} onSave={(v) => update<Equipment>("equipment", equipment.id, { configuration: v })} placeholder="Options, accessoires, particularités utiles au contrôle" />
        </div>
      </Card>

      <TypeAndConfig equipment={equipment} inspectionId={inspectionId} />

      <Card>
        <CardHeader title="Plaque signalétique" icon={ScanText} subtitle="Lecture locale sur l'appareil — aucune image n'est envoyée" />
        <div className="flex flex-wrap items-start gap-3">
          {plates?.map((p) => (
            <div key={p.id} className="w-28">
              <Thumb photo={p} onClick={() => setViewer(p)} className="w-28" />
              <Button size="sm" className="w-full mt-1.5" icon={progress ? Loader2 : ScanText} disabled={!!progress} onClick={() => runOcr(p)}>
                Lire
              </Button>
            </div>
          ))}
          <PhotoInput link={{ equipmentId: equipment.id, missionId, inspectionId }} kind="plaque" onAdded={(p) => void runOcr(p)} />
        </div>
        {progress && (
          <p className="text-xs text-fg-2 mt-3">
            Lecture en cours… {progress.step} {progress.pct ? `${progress.pct} %` : ""} (la première lecture télécharge le moteur, puis il fonctionne hors connexion)
          </p>
        )}
        {ocr && (
          <div className="mt-4 rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm font-semibold">Valeurs reconnues</p>
              <span className="text-xs text-fg-3">confiance moyenne {ocr.meanConfidence} %</span>
            </div>
            {ocr.candidates.length === 0 ? (
              <p className="text-sm text-fg-3">Aucune valeur associée à un libellé reconnu.</p>
            ) : (
              <ul className="grid gap-1.5">
                {ocr.candidates.map((c) => (
                  <li key={c.key} className="flex items-center gap-3 rounded-lg bg-bg-2 px-3 py-2">
                    <span className="w-32 shrink-0 text-xs text-fg-3">{ID_FIELDS[c.key]}</span>
                    <span className="flex-1 min-w-0 text-sm font-medium break-words">{c.value}</span>
                    <Badge tone={c.confidence >= 80 ? "ok" : c.confidence >= 60 ? "warn" : "danger"}>{c.confidence} %</Badge>
                    <Button size="sm" onClick={() => applyCandidate(c.key, c.value, c.confidence, ocr.photoId)}>
                      Reporter
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-3">
              <summary className="text-xs text-fg-2 cursor-pointer">Texte brut lu sur la plaque</summary>
              <pre className="mt-2 text-xs text-fg-2 whitespace-pre-wrap font-mono bg-bg-2 rounded-lg p-3">{ocr.text || "(vide)"}</pre>
            </details>
            <p className="flex gap-2 text-xs text-fg-3 mt-3">
              <Info className="size-3.5 shrink-0 mt-0.5" /> Les valeurs reportées restent « à confirmer » tant que vous ne les avez pas vérifiées sur la plaque.
            </p>
          </div>
        )}
      </Card>

      <Card padded={false}>
        <div className="p-4 md:p-5 pb-3">
          <CardHeader title="Caractéristiques" subtitle="Valeur · source · confiance · statut" />
        </div>
        <ul className="divide-y divide-line-soft border-t border-line-soft">
          {(Object.keys(ID_FIELDS) as IdFieldKey[]).map((k) => {
            const f = equipment.fields[k];
            return (
              <li key={k} className="px-4 md:px-5 py-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <span className="sm:w-40 shrink-0 text-[13px] text-fg-2">{ID_FIELDS[k]}</span>
                  {editing === k ? (
                    <FieldEditor
                      initial={f?.value ?? ""}
                      onCancel={() => setEditing(null)}
                      onSave={async (v) => {
                        await setField(equipment, k, { value: v, source: "saisie", confidence: undefined, status: v.trim() ? "confirme" : "a_confirmer", sourceRef: undefined });
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <button onClick={() => setEditing(k)} className="flex-1 min-w-0 text-left flex items-center gap-2 group">
                      <span className={f?.value ? "text-sm font-medium break-words" : "text-sm text-fg-3"}>{f?.status === "indisponible" ? "Indisponible" : f?.value || "Non renseigné"}</span>
                      <Pencil className="size-3.5 text-fg-3 opacity-0 group-hover:opacity-100" />
                    </button>
                  )}
                  {f && editing !== k && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-fg-3">
                        {SOURCE_LABEL[f.source]}
                        {f.confidence !== undefined ? ` · ${f.confidence} %` : ""}
                      </span>
                      <FieldStatusBadge status={f.status} />
                      {f.status !== "confirme" && f.value && <IconButton size="sm" icon={Check} label="Confirmer la valeur" onClick={() => setField(equipment, k, { status: "confirme" })} />}
                      {f.status !== "indisponible" && <IconButton size="sm" icon={Ban} label="Marquer indisponible (illisible / absent)" onClick={() => setField(equipment, k, { status: "indisponible", value: "" })} />}
                    </div>
                  )}
                  {!f && editing !== k && <IconButton size="sm" icon={Ban} label="Marquer indisponible (illisible / absent)" onClick={() => setField(equipment, k, { status: "indisponible", value: "", source: "saisie" })} />}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <CatalogCard equipment={equipment} />
      <FieldHistoryCard equipment={equipment} />
      {viewer && <PhotoViewer photo={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}

function FieldEditor({ initial, onSave, onCancel }: { initial: string; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <div className="flex-1 flex gap-2">
      <Input className="flex-1" value={v} autoFocus onChange={(e) => setV(e.target.value)} onKeyDown={(e) => (e.key === "Enter" ? onSave(v) : e.key === "Escape" ? onCancel() : undefined)} aria-label="Valeur" />
      <Button variant="primary" onClick={() => onSave(v)}>
        OK
      </Button>
    </div>
  );
}
