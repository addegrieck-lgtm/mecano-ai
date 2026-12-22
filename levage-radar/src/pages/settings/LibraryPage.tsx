import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ListChecks, Calculator, Plus, Trash2, Copy, ChevronDown, Pencil, ArrowUp, ArrowDown, Boxes, Factory, FileText, Quote, ScrollText, Bot, Scale, Gauge } from "lucide-react";
import { AutomationTab, CatalogTab, CoverageTab, ExtractionsTab, JournalTab, LibraryDocumentsTab, ReferentialTab, RegulatoryTab } from "@/pages/library/LibraryTabs";
import { db } from "@/db/db";
import { create, remove, update } from "@/db/repo";
import { FAMILIES, MISSION_TYPES, TEST_KINDS, type ChecklistSection, type ChecklistTemplate, type Coefficient, type Family, type MissionType, type TestKind } from "@/db/types";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui/surface";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Sheet, useConfirm, useToast } from "@/components/ui/overlay";
import { FamilySelect } from "@/components/domain/pickers";
import { formatNumber } from "@/modules/test-engine";
import { cx, uid } from "@/lib/util";

const TABS = ["referentiel", "catalogue", "documents", "extractions", "journal", "automatisation", "couverture", "reglementaire", "checklists", "coefficients"] as const;
type Tab = (typeof TABS)[number];

/** Bibliothèque technique : référentiel, catalogue, documentation, extractions, journal et automatisation. */
export default function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("onglet") as Tab | null;
  const tab: Tab = raw && TABS.includes(raw) ? raw : "referentiel";
  const counts = useLiveQuery(async () => ({
    docs: (await db.documents.toArray()).filter((d) => !d.deleted).length,
    ex: (await db.extractions.toArray()).filter((x) => !x.deleted && x.status !== "rejetee").length,
    makers: await db.manufacturers.count(),
    jobs: await db.jobs.where("status").anyOf("en_attente", "en_cours").count(),
  }), []);
  return (
    <>
      <PageHeader title="Bibliothèque technique" subtitle="Se construit et se documente automatiquement à partir de vos équipements" />
      <div className="mb-5">
        <Tabs<Tab>
          value={tab}
          onChange={(t) => setParams({ onglet: t }, { replace: true })}
          tabs={[
            { id: "referentiel", label: "Référentiel", icon: Boxes },
            { id: "catalogue", label: "Fabricants et modèles", icon: Factory, count: counts?.makers },
            { id: "documents", label: "Documents", icon: FileText, count: counts?.docs },
            { id: "extractions", label: "Informations extraites", icon: Quote, count: counts?.ex },
            { id: "journal", label: "Journal", icon: ScrollText },
            { id: "automatisation", label: "Automatisation", icon: Bot, count: counts?.jobs },
            { id: "couverture", label: "Couverture", icon: Gauge },
            { id: "reglementaire", label: "Réglementaire", icon: Scale },
            { id: "checklists", label: "Checklists", icon: ListChecks },
            { id: "coefficients", label: "Coefficients d'essai", icon: Calculator },
          ]}
        />
      </div>
      {tab === "referentiel" && <ReferentialTab />}
      {tab === "catalogue" && <CatalogTab />}
      {tab === "documents" && <LibraryDocumentsTab />}
      {tab === "extractions" && <ExtractionsTab />}
      {tab === "journal" && <JournalTab />}
      {tab === "automatisation" && <AutomationTab />}
      {tab === "couverture" && <CoverageTab />}
      {tab === "reglementaire" && <RegulatoryTab />}
      {tab === "checklists" && <Checklists />}
      {tab === "coefficients" && <Coefficients />}
    </>
  );
}

function Checklists() {
  const toast = useToast();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<ChecklistTemplate | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const templates = useLiveQuery(async () => (await db.templates.toArray()).filter((t) => !t.deleted).sort((a, b) => Number(!!a.builtin) - Number(!!b.builtin) || a.name.localeCompare(b.name, "fr")), [], []);
  const duplicate = async (t: ChecklistTemplate) => {
    const c = await create<ChecklistTemplate>("templates", { name: `${t.name} (personnalisée)`, family: t.family, missionTypes: t.missionTypes, reference: t.reference, sections: structuredClone(t.sections) }, `Checklist dupliquée : ${t.name}`);
    toast("Copie créée : elle sera utilisée en priorité pour cette famille");
    setEdit(c);
  };
  return (
    <div className="grid gap-3">
      <p className="text-sm text-fg-2">Les checklists intégrées sont des trames génériques à adapter à votre référentiel. Dupliquez-les pour les personnaliser : votre version est utilisée en priorité pour les nouvelles fiches.</p>
      <div>
        <Button
          icon={Plus}
          onClick={async () => setEdit(await create<ChecklistTemplate>("templates", { name: "Nouvelle checklist", family: "divers", sections: [{ id: uid(), title: "Général", points: [{ id: uid(), label: "Point à contrôler" }] }] }, "Checklist créée"))}
        >
          Nouvelle checklist
        </Button>
      </div>
      {templates?.map((t) => (
        <Card key={t.id} padded={false}>
          <div className="flex items-center gap-3 px-4 py-3">
            <button className="flex-1 min-w-0 flex items-center gap-2 text-left" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id}>
              <ChevronDown className={cx("size-4 text-fg-3 transition-transform", open !== t.id && "-rotate-90")} />
              <span className="min-w-0">
                <span className="block text-sm font-medium truncate">{t.name}</span>
                <span className="block text-xs text-fg-3">
                  {t.family === "toutes" ? "Toutes familles" : FAMILIES[t.family]} · {t.sections.length} organes · {t.sections.reduce((s, x) => s + x.points.length, 0)} points
                </span>
              </span>
            </button>
            {t.builtin ? <Badge>Intégrée</Badge> : <Badge tone="accent">Personnelle</Badge>}
            <IconButton icon={Copy} size="sm" label="Dupliquer" onClick={() => duplicate(t)} />
            {!t.builtin && (
              <>
                <IconButton icon={Pencil} size="sm" label="Modifier" onClick={() => setEdit(t)} />
                <IconButton icon={Trash2} size="sm" label="Supprimer" onClick={async () => (await confirm({ title: `Supprimer « ${t.name} » ?`, message: "Les fiches déjà créées conservent leur checklist.", confirmLabel: "Supprimer", danger: true })) && remove("templates", t.id, `Checklist supprimée : ${t.name}`)} />
              </>
            )}
          </div>
          {open === t.id && (
            <div className="border-t border-line-soft px-4 py-3 grid gap-3">
              {t.reference && <p className="text-xs text-fg-3">Référence : {t.reference}</p>}
              {t.sections.map((s) => (
                <div key={s.id}>
                  <p className="text-xs font-semibold text-fg-2 mb-1">{s.title}</p>
                  <ul className="grid gap-0.5 text-sm text-fg-2 pl-3">
                    {s.points.map((p) => (
                      <li key={p.id}>· {p.label}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
      <TemplateEditor template={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function TemplateEditor({ template, onClose }: { template: ChecklistTemplate | null; onClose: () => void }) {
  const [name, setName] = useState("");
  const [family, setFamily] = useState<Family | "toutes">("divers");
  const [reference, setReference] = useState("");
  const [types, setTypes] = useState<MissionType[]>([]);
  const [sections, setSections] = useState<ChecklistSection[]>([]);
  const [key, setKey] = useState<string | null>(null);
  if ((template?.id ?? null) !== key) {
    setKey(template?.id ?? null);
    if (template) {
      setName(template.name);
      setFamily(template.family);
      setReference(template.reference ?? "");
      setTypes(template.missionTypes ?? []);
      // Une ligne par point : édition rapide en texte.
      setSections(structuredClone(template.sections));
    }
  }
  if (!template) return null;
  const save = async () => {
    const clean = sections.map((s) => ({ ...s, title: s.title.trim() || "Sans titre", points: s.points.filter((p) => p.label.trim()) })).filter((s) => s.points.length);
    await update<ChecklistTemplate>("templates", template.id, { name: name.trim() || "Checklist", family, reference: reference || undefined, missionTypes: types.length ? types : undefined, sections: clean }, { summary: `Checklist modifiée : ${name}` });
    onClose();
  };
  const moveSection = (i: number, d: -1 | 1) => {
    const n = [...sections];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    setSections(n);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Modifier la checklist"
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Input label="Nom" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="grid sm:grid-cols-2 gap-3">
          <FamilySelect value={family} onChange={setFamily} allowAll />
          <Input label="Référentiel / source" optional value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
        <fieldset>
          <legend className="text-[13px] font-medium text-fg-2 mb-1.5">Types de mission (vide = tous)</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(MISSION_TYPES) as MissionType[]).map((t) => (
              <label key={t} className="flex items-center gap-2 rounded-lg border border-line px-3 h-10 text-sm">
                <input type="checkbox" className="accent-[var(--color-accent)]" checked={types.includes(t)} onChange={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
        {sections.map((s, i) => (
          <div key={s.id} className="rounded-xl border border-line p-3 grid gap-2">
            <div className="flex gap-2 items-end">
              <Input label={`Organe ${i + 1}`} className="flex-1" value={s.title} onChange={(e) => setSections(sections.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} />
              <IconButton icon={ArrowUp} size="sm" label="Monter" onClick={() => moveSection(i, -1)} />
              <IconButton icon={ArrowDown} size="sm" label="Descendre" onClick={() => moveSection(i, 1)} />
              <IconButton icon={Trash2} size="sm" label="Supprimer l'organe" onClick={() => setSections(sections.filter((x) => x.id !== s.id))} />
            </div>
            <Textarea
              label="Points de contrôle (un par ligne)"
              rows={Math.max(3, s.points.length + 1)}
              value={s.points.map((p) => p.label).join("\n")}
              onChange={(e) => {
                const lines = e.target.value.split("\n");
                setSections(sections.map((x) => (x.id === s.id ? { ...x, points: lines.map((l, k) => ({ id: x.points[k]?.id ?? uid(), label: l, help: x.points[k]?.help })) } : x)));
              }}
            />
          </div>
        ))}
        <div>
          <Button size="sm" icon={Plus} onClick={() => setSections([...sections, { id: uid(), title: "Nouvel organe", points: [] }])}>
            Ajouter un organe
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function Coefficients() {
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Coefficient | "new" | null>(null);
  const list = useLiveQuery(async () => (await db.coefficients.toArray()).filter((c) => !c.deleted), [], []);
  return (
    <div className="grid gap-4">
      <div className="rounded-xl border border-info/30 bg-info/8 p-3.5 text-sm text-fg-2">
        Aucun coefficient n'est fourni par l'application. Déclarez ceux de votre référentiel avec leur source : seuls les coefficients « vérifiés » et sourcés permettent de calculer une charge d'essai, qui reste ensuite à confirmer par vous.
      </div>
      <div>
        <Button variant="primary" icon={Plus} onClick={() => setEdit("new")}>
          Nouveau coefficient
        </Button>
      </div>
      {list && list.length === 0 ? (
        <Card>
          <EmptyState icon={Calculator} title="Aucun coefficient déclaré" />
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line-soft">
            {list?.map((c) => (
              <li key={c.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 px-4 md:px-5 py-3.5">
                <span className="text-lg font-semibold tabular w-16 shrink-0">× {formatNumber(c.value)}</span>
                <span className="flex-1 min-w-[12rem]">
                  <span className="block text-sm font-medium">{c.label}</span>
                  <span className="block text-xs text-fg-3">
                    {TEST_KINDS[c.testKind]} · {c.family === "toutes" ? "toutes familles" : FAMILIES[c.family]}
                    {c.missionType ? ` · ${c.missionType}` : ""} · Source : {c.source || "—"}
                    {c.reference ? ` (${c.reference})` : ""}
                  </span>
                </span>
                {c.status === "verifie" ? <Badge tone="ok">Vérifié</Badge> : <Badge tone="warn">À confirmer</Badge>}
                <IconButton icon={Pencil} size="sm" label="Modifier" onClick={() => setEdit(c)} />
                <IconButton icon={Trash2} size="sm" label="Supprimer" onClick={async () => (await confirm({ title: "Supprimer ce coefficient ?", confirmLabel: "Supprimer", danger: true })) && remove("coefficients", c.id, `Coefficient supprimé : ${c.label}`)} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <CoefficientSheet item={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function CoefficientSheet({ item, onClose }: { item: Coefficient | "new" | null; onClose: () => void }) {
  const cur = item && item !== "new" ? item : undefined;
  type D = Omit<Coefficient, "id" | "createdAt" | "updatedAt">;
  const blank: D = { label: "", value: NaN, family: "toutes", testKind: "statique", source: "", status: "a_confirmer" };
  const [d, setD] = useState<D>(blank);
  const [raw, setRaw] = useState("");
  const [key, setKey] = useState<unknown>(null);
  if (item !== key) {
    setKey(item);
    setD(cur ?? blank);
    setRaw(cur ? String(cur.value).replace(".", ",") : "");
  }
  const value = Number(raw.replace(",", "."));
  const valid = d.label.trim() && raw.trim() && Number.isFinite(value) && value > 0 && value < 10;
  const canVerify = !!d.source.trim();
  const save = async () => {
    const data: D = { ...d, value, label: d.label.trim(), source: d.source.trim(), status: canVerify ? d.status : "a_confirmer" };
    if (cur) await update<Coefficient>("coefficients", cur.id, data, { summary: `Coefficient modifié : ${data.label}` });
    else await create<Coefficient>("coefficients", data, `Coefficient ajouté : ${data.label}`);
    onClose();
  };
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={cur ? "Modifier le coefficient" : "Nouveau coefficient"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!valid}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Input label="Libellé" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} placeholder="Ex. : Épreuve statique ponts roulants" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Coefficient" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Ex. : 1,25" error={raw && !valid ? "Valeur entre 0 et 10" : undefined} />
          <Select label="Essai" value={d.testKind} onChange={(e) => setD({ ...d, testKind: e.target.value as TestKind })}>
            {Object.entries(TEST_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FamilySelect value={d.family} onChange={(v) => setD({ ...d, family: v })} allowAll />
          <Select label="Type de mission" optional value={d.missionType ?? ""} onChange={(e) => setD({ ...d, missionType: (e.target.value || undefined) as MissionType | undefined })}>
            <option value="">Tous</option>
            {Object.entries(MISSION_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <Input label="Source" value={d.source} onChange={(e) => setD({ ...d, source: e.target.value })} placeholder="Texte réglementaire, norme, notice, procédure interne…" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Article / référence" optional value={d.reference ?? ""} onChange={(e) => setD({ ...d, reference: e.target.value || undefined })} />
          <Input label="Date / version" optional value={d.referenceDate ?? ""} onChange={(e) => setD({ ...d, referenceDate: e.target.value || undefined })} />
        </div>
        <Select label="Statut" value={canVerify ? d.status : "a_confirmer"} onChange={(e) => setD({ ...d, status: e.target.value as Coefficient["status"] })} disabled={!canVerify} hint={canVerify ? undefined : "indiquez la source pour pouvoir le marquer vérifié"}>
          <option value="a_confirmer">À confirmer</option>
          <option value="verifie">Vérifié par moi dans la source</option>
        </Select>
        <Textarea label="Notes" optional rows={2} value={d.notes ?? ""} onChange={(e) => setD({ ...d, notes: e.target.value || undefined })} />
      </div>
    </Sheet>
  );
}
