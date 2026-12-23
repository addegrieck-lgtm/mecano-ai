import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Boxes, ExternalLink, RefreshCw, Search, Factory, History as HistoryIcon, Scale, Lock, Link2 as LinkIcon } from "lucide-react";
import { db } from "@/db/db";
import { ID_FIELDS, type Equipment } from "@/db/types";
import { Badge, Card, CardHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/overlay";
import { REF_FAMILIES, REF_TYPES, TYPE_BY_ID, OPTION_BY_ID } from "@/modules/referential/catalog";
import { REGULATORY_BY_ID } from "@/modules/referential/regulatory";
import { typeOptions } from "@/modules/referential/compose";
import { setConfigOption, setEquipmentType, refreshInspectionSheet } from "@/services/technical";
import { enqueue } from "@/services/automation";
import { DataStatusBadge } from "./badges";
import { formatDate, formatDateTime, cx } from "@/lib/util";

/** Type du référentiel et configuration : base de la fiche de vérification adaptée. */
export function TypeAndConfig({ equipment, inspectionId }: { equipment: Equipment; inspectionId?: string }) {
  const toast = useToast();
  const [filter, setFilter] = useState("");
  const type = equipment.typeId ? TYPE_BY_ID.get(equipment.typeId) : undefined;
  const inspection = useLiveQuery(() => (inspectionId ? db.inspections.get(inspectionId) : undefined), [inspectionId]);
  const groups = useMemo(() => {
    const f = filter
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return REF_FAMILIES.map((fam) => ({
      fam,
      types: REF_TYPES.filter((t) => t.family === fam.id && (!f || t.label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(f) || t.id === equipment.typeId)),
    })).filter((g) => g.types.length);
  }, [filter, equipment.typeId]);
  const configChanged = !!inspection?.generated && JSON.stringify(Object.entries(inspection.generated.config).map(([k, v]) => [k, v.value, v.status]).sort()) !== JSON.stringify(Object.entries(equipment.config ?? {}).map(([k, v]) => [k, v.value, v.status]).sort());
  const typeChanged = !!inspection && !!type && inspection.generated?.typeId !== type.id;
  const uncertain = type ? typeOptions(type).filter((o) => equipment.config?.[o.id]?.status !== "confirme").length : 0;

  return (
    <Card>
      <CardHeader title="Type et configuration" icon={Boxes} subtitle="Détermine les organes et les points de la fiche de vérification" />
      <div className="grid gap-4">
        <div className="grid sm:grid-cols-[1fr_14rem] gap-3 items-end">
          <Select label="Type d'équipement" value={equipment.typeId ?? ""} onChange={(e) => void setEquipmentType(equipment, e.target.value || undefined)}>
            <option value="">— Non défini (fiche générique de la famille) —</option>
            {groups.map(({ fam, types }) => (
              <optgroup key={fam.id} label={`${fam.letter}. ${fam.label}`}>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          <Input aria-label="Filtrer les types" placeholder="Filtrer les types…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>

        {type && (
          <>
            {type.note && <p className="text-xs text-fg-3">{type.note}</p>}
            <ul className="grid gap-2" aria-label="Configuration">
              {Object.entries(type.fixed ?? {}).map(([o, v]) => (
                <li key={o} className="flex flex-wrap items-center gap-2 rounded-lg bg-bg-2 px-3 py-2">
                  <span className="w-44 shrink-0 text-[13px] text-fg-2">{OPTION_BY_ID.get(o)?.label}</span>
                  <span className="text-sm font-medium">{OPTION_BY_ID.get(o)?.choices.find((c) => c.id === v)?.label}</span>
                  <Badge className="ml-auto">
                    <Lock className="size-3" /> imposé par le type
                  </Badge>
                </li>
              ))}
              {typeOptions(type).map((o) => {
                const cur = equipment.config?.[o.id];
                return (
                  <li key={o.id} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-line-soft px-3 py-2">
                    <span className="sm:w-44 shrink-0 text-[13px] text-fg-2">{o.label}</span>
                    <select
                      aria-label={o.label}
                      className="flex-1 min-w-0 h-10 rounded-lg border border-line bg-bg-2 px-2 text-sm"
                      value={cur?.value ?? ""}
                      onChange={(e) => void setConfigOption(equipment, o.id, e.target.value || undefined, cur?.status ?? "confirme")}
                    >
                      <option value="">Non renseigné</option>
                      {o.choices.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    {cur && (
                      <div role="group" aria-label={`Statut : ${o.label}`} className="flex rounded-lg border border-line overflow-hidden text-xs">
                        {(["confirme", "a_confirmer"] as const).map((s) => (
                          <button key={s} aria-pressed={cur.status === s} onClick={() => void setConfigOption(equipment, o.id, cur.value, s)} className={cx("px-2.5 h-9", cur.status === s ? (s === "confirme" ? "bg-ok/20 text-ok" : "bg-warn/20 text-warn") : "text-fg-3")}>
                            {s === "confirme" ? "Confirmé" : "À confirmer"}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {uncertain > 0 && <p className="text-xs text-warn">{uncertain} option(s) non confirmée(s) : les organes concernés restent dans la fiche, marqués « à confirmer ».</p>}
            {!!type.regulatory?.length && (
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-fg-2 mb-1.5">
                  <Scale className="size-3.5" /> Références susceptibles de s'appliquer — à vérifier
                </p>
                <ul className="grid gap-1">
                  {type.regulatory.map((id) => {
                    const r = REGULATORY_BY_ID.get(id);
                    return r ? (
                      <li key={id} className="text-xs text-fg-2">
                        <a href={r.url} target="_blank" rel="noopener" className="underline decoration-line hover:text-fg">
                          {r.title}
                        </a>
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            )}
            {inspectionId && (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  icon={RefreshCw}
                  variant={typeChanged || configChanged || !inspection?.generated ? "primary" : "secondary"}
                  onClick={async () => {
                    try {
                      const r = await refreshInspectionSheet(inspectionId);
                      toast(`Fiche mise à jour : ${r.added} point(s) ajouté(s)${r.kept ? `, ${r.kept} point(s) renseigné(s) conservé(s)` : ""}`);
                    } catch (e) {
                      toast((e as Error).message, "error");
                    }
                  }}
                >
                  Adapter la fiche de cette mission
                </Button>
                <span className="text-xs text-fg-3">{!inspection?.generated ? "La fiche actuelle est la trame générique de la famille." : typeChanged || configChanged ? "Le type ou la configuration a changé depuis la création de la fiche." : "La fiche correspond au type et à la configuration."} Les points déjà renseignés sont conservés.</span>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

/** Fabricant, modèle et caractéristiques connues : alimentés automatiquement, avec leurs sources. */
export function CatalogCard({ equipment }: { equipment: Equipment }) {
  const toast = useToast();
  const maker = useLiveQuery(() => (equipment.manufacturerId ? db.manufacturers.get(equipment.manufacturerId) : undefined), [equipment.manufacturerId]);
  const model = useLiveQuery(() => (equipment.modelId ? db.models.get(equipment.modelId) : undefined), [equipment.modelId]);
  const docs = useLiveQuery(async () => (equipment.modelId ? (await db.documents.where("modelId").equals(equipment.modelId).toArray()).filter((d) => !d.deleted) : []), [equipment.modelId], []);
  const jobs = useLiveQuery(async () => (await db.jobs.toArray()).filter((j) => j.status === "en_attente" || j.status === "en_cours").length, [], 0);
  if (!equipment.fields.manufacturer?.value && !equipment.fields.brand?.value)
    return (
      <Card>
        <CardHeader title="Catalogue technique" icon={Factory} />
        <p className="text-sm text-fg-3">Renseignez le fabricant et le modèle (ou lisez la plaque) : le catalogue, la documentation et les caractéristiques seront recherchés automatiquement.</p>
      </Card>
    );
  return (
    <Card>
      <CardHeader
        title="Catalogue technique"
        icon={Factory}
        subtitle="Rapprochement, documentation et caractéristiques trouvés automatiquement"
        actions={
          model && (
            <Button
              size="sm"
              icon={Search}
              onClick={async () => {
                await enqueue("doc_search", `search:${model.id}`, { id: model.id });
                toast("Recherche documentaire relancée");
              }}
            >
              Relancer la recherche
            </Button>
          )
        }
      />
      <div className="grid gap-3">
        {!maker ? (
          <p className="text-sm text-fg-3">{jobs ? "Rapprochement en cours…" : "Rapprochement en attente."}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{maker.name}</span>
            <DataStatusBadge status={maker.status} />
            {maker.website && (
              <a href={maker.website} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs text-fg-2 underline">
                site <ExternalLink className="size-3" />
              </a>
            )}
            {maker.portals?.map((p) => (
              <a key={p.url} href={p.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs text-fg-2 underline">
                {p.label}
                {p.account ? " (compte requis)" : ""} <ExternalLink className="size-3" />
              </a>
            ))}
          </div>
        )}
        {model && (
          <div className="rounded-xl border border-line-soft p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                Modèle <strong>{model.name}</strong>
              </span>
              <DataStatusBadge status={model.status} />
              <Badge tone={equipment.modelMatch === "exact" ? "ok" : "warn"}>{equipment.modelMatch === "exact" ? "Correspondance exacte" : "Correspondance à confirmer"}</Badge>
              <span className="text-xs text-fg-3 ml-auto">{model.docSearchAt ? `Recherche du ${formatDateTime(model.docSearchAt)}` : jobs ? "Recherche en cours…" : ""}</span>
            </div>
            {model.specs.length > 0 ? (
              <ul className="mt-3 grid gap-1.5">
                {model.specs.map((s, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                    <span className="w-44 shrink-0 text-[13px] text-fg-2">{s.label}</span>
                    <span className="font-medium">
                      {s.value}
                      {s.unit ? ` ${s.unit}` : ""}
                    </span>
                    <DataStatusBadge status={s.status} />
                    <span className="text-[11px] text-fg-3 basis-full sm:basis-auto">
                      {s.documentId ? (
                        <DocPageLink docId={s.documentId} page={s.page} label={`${s.source}${s.page ? `, p. ${s.page}` : ""}`} />
                      ) : (
                        s.source
                      )}
                    </span>
                    {s.quote && <q className="basis-full text-[11px] text-fg-3 italic">{s.quote}</q>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-3 mt-2">Information non disponible pour l'instant.</p>
            )}
          </div>
        )}
        {docs.length > 0 && (
          <p className="text-xs text-fg-2">
            {docs.length} document(s) trouvé(s) pour ce modèle — <Link className="underline" to={`/bibliotheque?onglet=documents&modele=${model?.id}`}>voir dans la bibliothèque</Link>
          </p>
        )}
        <AddLinkForm equipmentId={equipment.id} />
      </div>
    </Card>
  );
}

export function DocPageLink({ docId, page, label }: { docId: string; page?: number; label: string }) {
  const doc = useLiveQuery(() => db.documents.get(docId), [docId]);
  return (
    <button
      className="underline hover:text-fg text-left"
      onClick={async () => {
        const { openDocFile } = await import("./DocumentList");
        if (doc?.file) openDocFile(doc, page);
        else if (doc?.url) window.open(page ? `${doc.url}#page=${page}` : doc.url, "_blank", "noopener");
      }}
    >
      {label}
    </button>
  );
}

/** Anciennes valeurs : jamais écrasées sans trace. */
export function FieldHistoryCard({ equipment }: { equipment: Equipment }) {
  const h = [...(equipment.fieldHistory ?? [])].reverse();
  if (!h.length) return null;
  return (
    <Card>
      <CardHeader title="Historique des valeurs" icon={HistoryIcon} subtitle="Valeurs remplacées, avec leur période et leur source" />
      <ul className="grid gap-1.5">
        {h.slice(0, 30).map((x, i) => (
          <li key={i} className="flex flex-wrap gap-x-3 text-sm">
            <span className="w-40 shrink-0 text-[13px] text-fg-2">{ID_FIELDS[x.key]}</span>
            <span className="line-through decoration-fg-3/60">{x.value}</span>
            <span className="text-xs text-fg-3">
              du {formatDate(x.since)} au {formatDate(x.replacedAt)} · {x.source === "ocr" ? "lecture de plaque" : x.source}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Ajout d'une notice par lien : téléchargement, lecture, classement et analyse automatiques. */
export function AddLinkForm({ equipmentId }: { equipmentId?: string }) {
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    try {
      const { addDocumentFromLink } = await import("@/services/automation");
      await addDocumentFromLink(url, { equipmentId });
      setUrl("");
      toast("Lien ajouté : téléchargement et lecture automatiques en cours");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="flex flex-col sm:flex-row gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Input className="flex-1" aria-label="Lien de la documentation" type="url" inputMode="url" placeholder="Coller le lien d'une notice (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} />
      <Button type="submit" icon={LinkIcon} disabled={!url.trim() || busy}>
        Ajouter depuis un lien
      </Button>
    </form>
  );
}
