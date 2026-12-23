import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, ChevronDown, ExternalLink, FileText, Pause, Play, RotateCcw, Search, Check, X, AlertTriangle, Layers } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { DOC_ACCESS, DOC_KINDS, EXTRACTION_KINDS, JOURNAL_KINDS, MATCH_LEVELS, type DocumentRef, type Extraction, type Job } from "@/db/types";
import { Badge, Card, CardHeader, EmptyState, ProgressBar, Stat } from "@/components/ui/surface";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select, Toggle } from "@/components/ui/field";
import { useToast } from "@/components/ui/overlay";
import { usePrefs } from "@/app/preferences";
import { REF_FAMILIES, REF_TYPES, OPTION_BY_ID } from "@/modules/referential/catalog";
import { COMPONENT_BY_ID, COMPONENTS } from "@/modules/referential/components";
import { REGULATORY } from "@/modules/referential/regulatory";
import { METHODS } from "@/modules/referential/model";
import { DataStatusBadge, NatureBadge } from "@/components/domain/badges";
import { AddLinkForm } from "@/components/domain/TechnicalProfile";
import { MATCH_TONE, openDocFile } from "@/components/domain/DocumentList";
import { searchDocuments } from "@/services/documents";
import { JOB_LABEL, docAnalyze, enqueue, runPendingJobs } from "@/services/automation";
import { cx, formatDate, formatDateTime } from "@/lib/util";

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// ---------------------------------------------------------------------------
// Référentiel : familles → types → organes → points
// ---------------------------------------------------------------------------

export function ReferentialTab() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const custom = useLiveQuery(async () => (await db.refPoints.toArray()).filter((p) => !p.deleted), [], []);
  const f = fold(q);
  return (
    <div className="grid gap-4">
      <p className="text-sm text-fg-2">
        {REF_FAMILIES.length} familles, {REF_TYPES.length} types, {COMPONENTS.length} organes, {COMPONENTS.reduce((s, c) => s + c.points.length, 0)} points préchargés. Les points préchargés sont de nature « technique complémentaire » : aucun n'est présenté comme réglementaire, aucun critère chiffré n'est
        inventé. {custom.length ? `${custom.length} point(s) constructeur ajouté(s) depuis les notices.` : ""}
      </p>
      <Input aria-label="Rechercher dans le référentiel" placeholder="Rechercher un type, un organe, un point…" value={q} onChange={(e) => setQ(e.target.value)} />
      {REF_FAMILIES.map((fam) => {
        const types = REF_TYPES.filter((t) => t.family === fam.id && (!f || fold(t.label).includes(f) || t.components.some((c) => fold(COMPONENT_BY_ID.get(c)?.label ?? "").includes(f) || COMPONENT_BY_ID.get(c)?.points.some((p) => fold(p.label).includes(f)))));
        if (!types.length) return null;
        return (
          <Card key={fam.id} padded={false}>
            <div className="px-4 py-3 border-b border-line-soft">
              <p className="text-sm font-semibold">
                {fam.letter}. {fam.label} <span className="text-fg-3 font-normal">· {types.length} type(s)</span>
              </p>
            </div>
            <ul className="divide-y divide-line-soft">
              {types.map((t) => {
                const isOpen = open === t.id || (!!f && types.length <= 3);
                const comps = t.components.map((c) => COMPONENT_BY_ID.get(c)!).filter(Boolean);
                return (
                  <li key={t.id}>
                    <button className="w-full flex items-center gap-2 px-4 py-2.5 text-left" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={isOpen}>
                      <ChevronDown className={cx("size-4 text-fg-3 transition-transform", !isOpen && "-rotate-90")} />
                      <span className="flex-1 text-sm">{t.label}</span>
                      <span className="text-xs text-fg-3">
                        {comps.length} organes · {comps.reduce((s, c) => s + c.points.length, 0)} points
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 grid gap-3">
                        <p className="text-xs text-fg-2">
                          Configuration : {t.options.map((o) => OPTION_BY_ID.get(o)?.label).join(", ") || "aucune option"}
                          {t.fixed && Object.keys(t.fixed).length ? ` · imposé : ${Object.entries(t.fixed).map(([o, v]) => `${OPTION_BY_ID.get(o)?.label} = ${OPTION_BY_ID.get(o)?.choices.find((c) => c.id === v)?.label}`).join(", ")}` : ""}
                        </p>
                        {comps.map((c) => (
                          <div key={c.id} className="rounded-lg border border-line-soft p-3">
                            <p className="text-[13px] font-semibold">
                              {c.label} <span className="text-fg-3 font-normal">· {c.group}</span>
                              {c.when && <Badge className="ml-2">si {c.when.map((w) => `${OPTION_BY_ID.get(w.option)?.label} : ${w.in.map((v) => OPTION_BY_ID.get(w.option)?.choices.find((x) => x.id === v)?.label).join(" ou ")}`).join(", ")}</Badge>}
                            </p>
                            <ul className="mt-1.5 grid gap-1">
                              {c.points.map((p) => (
                                <li key={p.id} className="text-xs text-fg-2">
                                  • {p.label} <span className="text-fg-3">— {METHODS[p.method]}</span>
                                  {p.anomalies?.length ? <span className="text-fg-3"> · anomalies possibles : {p.anomalies.join(", ")}</span> : null}
                                </li>
                              ))}
                              {custom
                                .filter((x) => x.componentId === c.id && (!x.typeId || x.typeId === t.id))
                                .map((x) => (
                                  <li key={x.id} className="text-xs text-fg-2 flex flex-wrap items-center gap-1.5">
                                    • {x.label} <NatureBadge nature={x.nature} /> <DataStatusBadge status={x.status} />
                                    {x.reference && <span className="text-fg-3">{x.reference}</span>}
                                  </li>
                                ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Couverture
// ---------------------------------------------------------------------------

export function CoverageTab() {
  const data = useLiveQuery(async () => {
    const equipment = (await db.equipment.toArray()).filter((e) => !e.deleted && !e.demo);
    const models = (await db.models.toArray()).filter((m) => !m.deleted);
    const docs = (await db.documents.toArray()).filter((d) => !d.deleted);
    const extractions = (await db.extractions.toArray()).filter((x) => !x.deleted);
    const makers = (await db.manufacturers.toArray()).filter((m) => !m.deleted);
    return { equipment, models, docs, extractions, makers };
  }, []);
  if (!data) return null;
  const { equipment, models, docs, extractions, makers } = data;
  const withType = equipment.filter((e) => e.typeId).length;
  const withModel = equipment.filter((e) => e.modelId).length;
  const modelsWithDoc = models.filter((m) => docs.some((d) => d.modelId === m.id && d.access === "enregistre")).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const gaps = [
    ...equipment.filter((e) => !e.typeId).map((e) => ({ label: `${e.label} : type non défini (fiche générique)`, to: `/equipements/${e.id}` })),
    ...equipment.filter((e) => !e.fields.manufacturer?.value && !e.fields.brand?.value).map((e) => ({ label: `${e.label} : fabricant inconnu`, to: `/equipements/${e.id}` })),
    ...models.filter((m) => !docs.some((d) => d.modelId === m.id)).map((m) => ({ label: `Modèle ${m.name} : aucune documentation trouvée`, to: `/bibliotheque?onglet=catalogue` })),
  ];
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Équipements typés" value={`${withType}/${equipment.length}`} icon={Layers} hint={`${pct(withType, equipment.length)} %`} />
        <Stat label="Rapprochés d'un modèle" value={`${withModel}/${equipment.length}`} icon={Layers} hint={`${pct(withModel, equipment.length)} %`} />
        <Stat label="Modèles documentés" value={`${modelsWithDoc}/${models.length}`} icon={FileText} hint={`${pct(modelsWithDoc, models.length)} %`} />
        <Stat label="Informations extraites" value={extractions.length} icon={BookOpen} hint={`${docs.length} document(s), ${makers.length} fabricant(s)`} />
      </div>
      <Card>
        <CardHeader title="Couverture du référentiel par famille" />
        <ul className="grid gap-3">
          {REF_FAMILIES.map((fam) => {
            const types = REF_TYPES.filter((t) => t.family === fam.id);
            const used = new Set(equipment.filter((e) => types.some((t) => t.id === e.typeId)).map((e) => e.typeId));
            const docModels = models.filter((m) => types.some((t) => t.id === m.typeId));
            return (
              <li key={fam.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>
                    {fam.letter}. {fam.label}
                  </span>
                  <span className="text-xs text-fg-3">
                    {types.length} types · {used.size} utilisé(s) · {docModels.length} modèle(s) · {docModels.filter((m) => docs.some((d) => d.modelId === m.id)).length} documenté(s)
                  </span>
                </div>
                <ProgressBar className="mt-1.5" value={docModels.length ? pct(docModels.filter((m) => docs.some((d) => d.modelId === m.id)).length, docModels.length) : 0} label={`Documentation ${fam.label}`} />
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Lacunes" subtitle="Ce qui empêche une fiche adaptée ou documentée" />
        {gaps.length ? (
          <ul className="grid gap-1.5">
            {gaps.slice(0, 40).map((g, i) => (
              <li key={i} className="text-sm">
                <Link className="underline decoration-line hover:text-fg text-fg-2" to={g.to}>
                  {g.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-3">Aucune lacune détectée.</p>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fabricants et modèles
// ---------------------------------------------------------------------------

export function CatalogTab() {
  const [q, setQ] = useState("");
  const makers = useLiveQuery(async () => (await db.manufacturers.toArray()).filter((m) => !m.deleted).sort((a, b) => a.name.localeCompare(b.name, "fr")), [], []);
  const models = useLiveQuery(async () => (await db.models.toArray()).filter((m) => !m.deleted), [], []);
  const docs = useLiveQuery(async () => (await db.documents.toArray()).filter((d) => !d.deleted), [], []);
  const f = fold(q);
  const list = makers.filter((m) => !f || fold(m.name).includes(f) || m.aliases.some((a) => fold(a).includes(f)) || models.some((x) => x.manufacturerId === m.id && fold(x.name).includes(f)));
  return (
    <div className="grid gap-3">
      <p className="text-sm text-fg-2">Les fabricants préchargés ont leur site vérifié. Les modèles sont créés automatiquement à partir des plaques et des documentations trouvées — aucun modèle n'est inventé.</p>
      <Input aria-label="Rechercher un fabricant ou un modèle" placeholder="Rechercher un fabricant ou un modèle…" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="grid gap-2">
        {list.map((m) => {
          const ms = models.filter((x) => x.manufacturerId === m.id);
          return (
            <li key={m.id} className="rounded-xl border border-line-soft bg-card/60 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{m.name}</span>
                <DataStatusBadge status={m.status} />
                {m.aliases.length > 0 && <span className="text-xs text-fg-3">aussi : {m.aliases.join(", ")}</span>}
                {m.website && (
                  <a className="inline-flex items-center gap-1 text-xs text-fg-2 underline ml-auto" href={m.website} target="_blank" rel="noopener">
                    {new URL(m.website).hostname} <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
              {m.source && <p className="text-[11px] text-fg-3 mt-1">{m.source}</p>}
              {m.portals?.map((p) => (
                <a key={p.url} className="block text-xs text-fg-2 underline mt-1" href={p.url} target="_blank" rel="noopener">
                  {p.label}
                  {p.account ? " — compte requis, aucun accès automatique" : ""}
                </a>
              ))}
              {ms.length > 0 && (
                <ul className="mt-2 grid gap-1">
                  {ms.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-sm">{x.name}</span>
                      <DataStatusBadge status={x.status} />
                      <span className="text-fg-3">
                        {x.specs.length} caractéristique(s) · {docs.filter((d) => d.modelId === x.id).length} document(s){x.docSearchAt ? ` · recherché le ${formatDate(x.docSearchAt)}` : ""}
                      </span>
                      <Link className="underline text-fg-2" to={`/bibliotheque?onglet=documents&modele=${x.id}`}>
                        documents
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

type DocCat = "retenus" | "a_confirmer" | "acces" | "versions";

function category(d: DocumentRef): DocCat {
  if (d.supersededBy) return "versions";
  if (d.access === "compte_requis" || d.access === "inaccessible" || d.access === "trop_volumineux") return "acces";
  if (d.matchLevel === "exact" && d.equipmentIds.length) return "retenus";
  return "a_confirmer";
}
const CAT_LABEL: Record<DocCat, string> = { retenus: "Rattachés à un équipement", a_confirmer: "Gamme, variante ou à confirmer", acces: "Accès restreint ou impossible", versions: "Anciennes versions" };

export function LibraryDocumentsTab() {
  const toast = useToast();
  const [params] = useSearchParams();
  const modelId = params.get("modele");
  const [q, setQ] = useState("");
  const docs = useLiveQuery(async () => (await db.documents.toArray()).filter((d) => !d.deleted && (!modelId || d.modelId === modelId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [modelId], []);
  const hits = useMemo(() => (q.trim().length > 1 ? searchDocuments(docs, q, 40) : []), [docs, q]);
  const grouped = (["retenus", "a_confirmer", "acces", "versions"] as DocCat[]).map((c) => ({ c, list: docs.filter((d) => category(d) === c) }));
  return (
    <div className="grid gap-4">
      {modelId && (
        <p className="text-sm text-fg-2">
          Filtré sur un modèle —{" "}
          <Link className="underline" to="/bibliotheque?onglet=documents">
            tout afficher
          </Link>
        </p>
      )}
      <AddLinkForm />
      <Input aria-label="Rechercher dans le texte des documents" placeholder="Rechercher dans le texte des documents (ex. « fin de course »)…" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim().length > 1 && (
        <Card>
          <CardHeader title={`${hits.length} passage(s) trouvé(s)`} icon={Search} />
          <ul className="grid gap-2">
            {hits.map((h, i) => (
              <li key={i} className="text-sm">
                <button className="text-left w-full rounded-lg bg-bg-2 px-3 py-2 hover:bg-card-2" onClick={() => (h.doc.file ? openDocFile(h.doc, h.page) : h.doc.url && window.open(`${h.doc.url}#page=${h.page}`, "_blank", "noopener"))}>
                  <span className="block text-xs text-fg-3">
                    {h.doc.title} — page {h.page}
                  </span>
                  {h.excerpt}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!docs.length && (
        <EmptyState icon={FileText} title="Aucun document pour l'instant">
          Les documentations sont recherchées et enregistrées automatiquement dès qu'un fabricant et un modèle sont identifiés. Vous pouvez aussi coller le lien d'une notice ci-dessus.
        </EmptyState>
      )}
      {grouped.map(({ c, list }) =>
        list.length ? (
          <section key={c}>
            <h2 className="text-sm font-semibold mb-2">
              {CAT_LABEL[c]} <span className="text-fg-3 font-normal">· {list.length}</span>
            </h2>
            <ul className="grid gap-2">
              {list.map((d) => (
                <li key={d.id} className="rounded-xl border border-line-soft bg-card/60 p-3.5">
                  <div className="flex items-start gap-3">
                    <FileText className="size-5 text-fg-3 mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium break-words">{d.title}</p>
                      <p className="text-xs text-fg-3 mt-0.5">
                        {DOC_KINDS[d.kind]}
                        {d.manufacturer ? ` · ${d.manufacturer}` : ""}
                        {d.model ? ` ${d.model}` : ""}
                        {d.language ? ` · ${d.language.toUpperCase()}` : ""}
                        {d.revision ? ` · rév. ${d.revision}` : ""}
                        {d.pageCount ? ` · ${d.pageCount} p.` : ""}
                        {d.size ? ` · ${Math.round(d.size / 1024)} ko` : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <Badge tone={MATCH_TONE[d.matchLevel]}>{MATCH_LEVELS[d.matchLevel]}</Badge>
                        {d.access && <Badge tone={d.access === "enregistre" ? "ok" : d.access === "lien" ? "info" : "warn"}>{DOC_ACCESS[d.access]}</Badge>}
                        {d.autoFound && <span className="text-[11px] text-fg-3">trouvé automatiquement · score {Math.round(d.autoFound.score * 100)} % · {d.autoFound.reasons.join(", ")}</span>}
                      </div>
                      {d.accessReason && <p className="text-xs text-fg-3 mt-1">{d.accessReason}</p>}
                      {d.variantNote && <p className="text-xs text-warn mt-1">{d.variantNote}</p>}
                      {d.sha256 && <p className="text-[10px] text-fg-3 mt-1 font-mono break-all">SHA-256 {d.sha256}</p>}
                      {!!d.usefulPages?.length && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {d.usefulPages.map((u, i) => (
                            <button key={i} className="rounded-md border border-line px-2 py-0.5 text-[11px] text-fg-2 hover:text-fg" onClick={() => (d.file ? openDocFile(d, u.page) : d.url && window.open(`${d.url}#page=${u.page}`, "_blank", "noopener"))}>
                              p. {u.page} · {u.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      {d.file && <IconButton icon={BookOpen} size="sm" label="Ouvrir le fichier enregistré" onClick={() => openDocFile(d)} />}
                      {d.url && <IconButton icon={ExternalLink} size="sm" label="Ouvrir la documentation en ligne" onClick={() => window.open(d.url, "_blank", "noopener")} />}
                      {d.pagesText?.length ? (
                        <IconButton
                          icon={Search}
                          size="sm"
                          label="Analyser maintenant"
                          onClick={async () => {
                            try {
                              await docAnalyze(d.id, true);
                              toast("Analyse terminée : voir « Informations extraites »");
                            } catch (e) {
                              toast((e as Error).message, "error");
                            }
                          }}
                        />
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Informations extraites
// ---------------------------------------------------------------------------

export function ExtractionsTab() {
  const [kind, setKind] = useState<string>("");
  const items = useLiveQuery(async () => (await db.extractions.toArray()).filter((x) => !x.deleted && x.status !== "rejetee").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [], []);
  const docs = useLiveQuery(async () => new Map((await db.documents.toArray()).map((d) => [d.id, d])), [], new Map<string, DocumentRef>());
  const list = items.filter((x) => !kind || x.kind === kind);
  const setStatus = (x: Extraction, status: Extraction["status"]) => update<Extraction>("extractions", x.id, { status }, { summary: `Information « ${x.label} » ${status === "validee" ? "validée" : "écartée"}` });
  return (
    <div className="grid gap-3">
      <p className="text-sm text-fg-2">Chaque information est accompagnée de sa page et du passage d'origine, retrouvé mot pour mot dans le document (sinon elle est écartée automatiquement). La validation est facultative : elle n'est utile que si l'information intervient dans une décision.</p>
      <Select aria-label="Type d'information" value={kind} onChange={(e) => setKind(e.target.value)} className="sm:w-72">
        <option value="">Toutes les informations ({items.length})</option>
        {Object.entries(EXTRACTION_KINDS).map(([k, v]) => (
          <option key={k} value={k}>
            {v} ({items.filter((x) => x.kind === k).length})
          </option>
        ))}
      </Select>
      {!list.length && <p className="text-sm text-fg-3">Aucune information extraite pour l'instant.</p>}
      <ul className="grid gap-2">
        {list.map((x) => {
          const d = docs.get(x.documentId);
          return (
            <li key={x.id} className="rounded-xl border border-line-soft bg-card/60 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{EXTRACTION_KINDS[x.kind]}</Badge>
                <span className="text-sm font-medium">{x.label}</span>
                {x.value && (
                  <span className="text-sm">
                    : <strong>{x.value}</strong> {x.unit}
                  </span>
                )}
                <Badge tone={x.status === "validee" ? "ok" : "info"}>{x.status === "validee" ? "Validée par l'inspecteur" : "Citation vérifiée"}</Badge>
              </div>
              <q className="block text-xs text-fg-2 italic mt-1.5">{x.quote}</q>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-fg-3">
                {d && (
                  <button className="underline" onClick={() => (d.file ? openDocFile(d, x.page) : d.url && window.open(`${d.url}#page=${x.page}`, "_blank", "noopener"))}>
                    {d.title}, page {x.page}
                  </button>
                )}
                <span>· {x.provider}</span>
                <span className="ml-auto flex gap-1">
                  {x.status !== "validee" && <IconButton icon={Check} size="sm" label="Valider" onClick={() => setStatus(x, "validee")} />}
                  <IconButton icon={X} size="sm" label="Écarter" onClick={() => setStatus(x, "rejetee")} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Journal d'activité
// ---------------------------------------------------------------------------

export function JournalTab() {
  const [kind, setKind] = useState("");
  const entries = useLiveQuery(async () => (await db.journal.orderBy("at").reverse().limit(500).toArray()).filter((e) => !e.deleted), [], []);
  const list = entries.filter((e) => !kind || e.kind === kind);
  return (
    <div className="grid gap-3">
      <Select aria-label="Type d'activité" value={kind} onChange={(e) => setKind(e.target.value)} className="sm:w-72">
        <option value="">Toute l'activité ({entries.length})</option>
        {Object.entries(JOURNAL_KINDS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      {!list.length && <p className="text-sm text-fg-3">Aucune activité enregistrée.</p>}
      <ol className="grid gap-1.5">
        {list.map((e) => (
          <li key={e.id} className="rounded-lg border border-line-soft px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-fg-3 tabular">{formatDateTime(e.at)}</span>
              <Badge tone={e.result === "echec" ? "danger" : e.result === "a_confirmer" ? "warn" : e.result === "ignore" ? "neutral" : "ok"}>{JOURNAL_KINDS[e.kind]}</Badge>
              <span className="text-sm">{e.summary}</span>
            </div>
            {e.detail && <p className="text-xs text-fg-3 mt-1 whitespace-pre-line break-words">{e.detail}</p>}
            {e.url && (
              <a className="text-[11px] text-fg-2 underline break-all" href={e.url} target="_blank" rel="noopener">
                {e.url}
              </a>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Automatisation
// ---------------------------------------------------------------------------

export function AutomationTab() {
  const { prefs, set } = usePrefs();
  const toast = useToast();
  const jobs = useLiveQuery(() => db.jobs.toArray(), [], [] as Job[]);
  const health = useLiveQuery(async () => {
    try {
      return (await (await fetch("/api/health")).json()) as { docSearch?: string | false };
    } catch {
      return {};
    }
  }, []);
  const by = (s: Job["status"]) => jobs.filter((j) => j.status === s);
  const failed = by("echec");
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader title="Fonctionnement automatique" />
        <div className="grid gap-4">
          <Toggle
            checked={prefs.autoLibrary}
            onChange={(v) => void set("autoLibrary", v)}
            label="Bibliothèque automatique"
            description="Rapprochement des fabricants et modèles, recherche, téléchargement, lecture, classement, enrichissement des fiches et veille des nouvelles versions, sans confirmation. Tout est tracé dans le journal."
          />
          <Toggle
            checked={prefs.autoAnalyzeDocs}
            onChange={(v) => void set("autoAnalyzeDocs", v)}
            label="Analyse automatique des documentations publiques"
            description="Extraction des caractéristiques, contrôles et critères depuis les notices trouvées en ligne, par l'assistant IA configuré. Les documents que vous importez et les données de vos clients ne sont jamais envoyés automatiquement."
          />
          <div className="grid gap-1.5 text-sm">
            <p className="flex items-center gap-2">
              {health?.docSearch ? <Check className="size-4 text-ok" /> : <AlertTriangle className="size-4 text-warn" />}
              Recherche Internet : {health?.docSearch ? `configurée (${health.docSearch === "tavily" ? "Tavily" : health.docSearch === "brave" ? "Brave Search" : health.docSearch})` : "non configurée — ajoutez la variable TAVILY_API_KEY dans Vercel. En attendant, « Ajouter depuis un lien » fonctionne sans compte."}
            </p>
            <p className="flex items-center gap-2">
              {prefs.aiProvider !== "aucun" ? <Check className="size-4 text-ok" /> : <AlertTriangle className="size-4 text-warn" />}
              Analyse des documents : {prefs.aiProvider !== "aucun" ? "assistant configuré" : "aucun assistant IA configuré (Paramètres › Assistant IA) — les documents restent lus et indexés localement."}
            </p>
          </div>
        </div>
      </Card>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="En attente" value={by("en_attente").length} icon={Pause} />
        <Stat label="En cours" value={by("en_cours").length} icon={Play} tone="accent" />
        <Stat label="Terminées" value={by("termine").length} icon={Check} tone="ok" />
        <Stat label="En échec" value={failed.length} icon={AlertTriangle} tone={failed.length ? "danger" : undefined} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={Play}
          onClick={async () => {
            await runPendingJobs(20);
            toast("Tâches en attente traitées");
          }}
        >
          Traiter maintenant
        </Button>
        {failed.length > 0 && (
          <Button
            icon={RotateCcw}
            onClick={async () => {
              for (const j of failed) await enqueue(j.kind, j.key, j.payload);
              toast(`${failed.length} tâche(s) relancée(s)`);
            }}
          >
            Relancer les échecs
          </Button>
        )}
      </div>
      <Card padded={false}>
        <ul className="divide-y divide-line-soft">
          {[...jobs]
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .slice(0, 60)
            .map((j) => (
              <li key={j.id} className="px-4 py-2.5 flex flex-wrap items-center gap-2 text-sm">
                <Badge tone={j.status === "echec" ? "danger" : j.status === "termine" ? "ok" : j.status === "en_cours" ? "accent" : "neutral"}>{j.status.replace("_", " ")}</Badge>
                <span>{JOB_LABEL[j.kind]}</span>
                <span className="text-xs text-fg-3">{formatDateTime(j.updatedAt)}</span>
                {j.error && <span className="basis-full text-xs text-fg-3">{j.error}</span>}
              </li>
            ))}
          {!jobs.length && <li className="px-4 py-3 text-sm text-fg-3">Aucune tâche pour l'instant.</li>}
        </ul>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Référentiel réglementaire
// ---------------------------------------------------------------------------

export function RegulatoryTab() {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-fg-2">
        Textes cités par leur intitulé, avec un lien vers la source officielle. Leur contenu (périodicités, essais) n'est pas recopié : il se lit dans la version en vigueur. Chaque référence reste « à confirmer » pour l'équipement concerné ; aucune n'est appliquée par analogie à une autre famille.
      </p>
      {REGULATORY.map((r) => (
        <Card key={r.id}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{r.kind === "code" ? "Code du travail" : r.kind === "arrete" ? "Arrêté" : r.kind === "europe" ? "Texte européen" : "Guide (non réglementaire)"}</Badge>
            <DataStatusBadge status={r.status} />
          </div>
          <p className="text-sm font-semibold mt-2">{r.title}</p>
          <p className="text-sm text-fg-2 mt-1">{r.scope}</p>
          {r.caution && <p className="text-xs text-warn mt-1">{r.caution}</p>}
          <a className="inline-flex items-center gap-1 text-xs text-fg-2 underline mt-2" href={r.url} target="_blank" rel="noopener">
            Consulter la source <ExternalLink className="size-3" />
          </a>
          <p className="text-[11px] text-fg-3 mt-1">Types concernés : {REF_TYPES.filter((t) => t.regulatory?.includes(r.id)).length || "aucun rattachement automatique"}</p>
        </Card>
      ))}
    </div>
  );
}
