import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookMarked, Plus, Search, Star, Pencil, Trash2, Copy } from "lucide-react";
import { db } from "@/db/db";
import { create, remove, update } from "@/db/repo";
import { FAMILIES, SEVERITIES, type Family, type LibraryObservation, type Severity } from "@/db/types";
import { Card, EmptyState, PageHeader, Segmented } from "@/components/ui/surface";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Sheet, useConfirm, useToast } from "@/components/ui/overlay";
import { FamilySelect } from "@/components/domain/pickers";
import { SeverityBadge } from "@/components/domain/badges";
import { cx, matches } from "@/lib/util";

/** Bibliothèque d'observations : formulations intégrées et personnelles, favoris, classement. */
export default function ObservationsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [family, setFamily] = useState<Family | "toutes">("toutes");
  const [scope, setScope] = useState<"toutes" | "favoris" | "personnelles" | "recentes">("toutes");
  const [edit, setEdit] = useState<LibraryObservation | "new" | null>(null);
  const all = useLiveQuery(async () => (await db.library.toArray()).filter((l) => !l.deleted), [], []);
  const rows = useMemo(() => {
    let r = (all ?? []).filter((l) => family === "toutes" || l.family === family || l.family === "toutes");
    if (scope === "favoris") r = r.filter((l) => l.favorite);
    if (scope === "personnelles") r = r.filter((l) => !l.builtin);
    if (scope === "recentes") r = r.filter((l) => l.lastUsedAt).sort((a, b) => b.lastUsedAt!.localeCompare(a.lastUsedAt!));
    else r = [...r].sort((a, b) => a.organ.localeCompare(b.organ, "fr") || a.text.localeCompare(b.text, "fr"));
    return r.filter((l) => matches([l.text, l.organ, l.anomalyType], q));
  }, [all, family, scope, q]);

  return (
    <>
      <PageHeader title="Observations" subtitle="Bibliothèque de formulations professionnelles" actions={<Button variant="primary" icon={Plus} onClick={() => setEdit("new")}>Nouvelle formulation</Button>} />
      <Card padded={false}>
        <div className="grid gap-3 p-4 md:p-5">
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une formulation, un organe…" className="[&_input]:pl-9" aria-label="Rechercher" />
            </div>
            <div className="md:w-60">
              <FamilySelect label="" value={family} onChange={setFamily} allowAll />
            </div>
          </div>
          <div className="overflow-x-auto">
            <Segmented
              size="sm"
              value={scope}
              onChange={setScope}
              options={[
                { id: "toutes", label: "Toutes" },
                { id: "favoris", label: "Favoris" },
                { id: "personnelles", label: "Personnelles" },
                { id: "recentes", label: "Récentes" },
              ]}
            />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={BookMarked} title="Aucune formulation" />
        ) : (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {rows.map((l) => (
              <li key={l.id} className="flex gap-3 px-4 md:px-5 py-3.5">
                <button
                  aria-label={l.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
                  onClick={() => update<LibraryObservation>("library", l.id, { favorite: !l.favorite })}
                  className={cx("mt-0.5 shrink-0", l.favorite ? "text-warn" : "text-fg-3 hover:text-fg")}
                >
                  <Star className="size-4" fill={l.favorite ? "currentColor" : "none"} />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm">{l.text}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <SeverityBadge severity={l.nature} />
                    <span className="text-[11px] text-fg-3">
                      {l.organ} · {l.anomalyType} · {l.family === "toutes" ? "toutes familles" : FAMILIES[l.family]}
                      {l.builtin ? " · intégrée" : " · personnelle"}
                      {l.useCount ? ` · utilisée ${l.useCount}×` : ""}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1">
                  <IconButton
                    icon={Copy}
                    size="sm"
                    label="Copier"
                    onClick={() => {
                      void navigator.clipboard?.writeText(l.text);
                      toast("Formulation copiée");
                    }}
                  />
                  <IconButton icon={Pencil} size="sm" label="Modifier" onClick={() => setEdit(l)} />
                  <IconButton icon={Trash2} size="sm" label="Supprimer" onClick={async () => (await confirm({ title: "Supprimer cette formulation ?", confirmLabel: "Supprimer", danger: true })) && remove("library", l.id, "Formulation supprimée")} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <LibrarySheet item={edit} onClose={() => setEdit(null)} />
    </>
  );
}

function LibrarySheet({ item, onClose }: { item: LibraryObservation | "new" | null; onClose: () => void }) {
  const cur = item && item !== "new" ? item : undefined;
  const [text, setText] = useState("");
  const [organ, setOrgan] = useState("");
  const [type, setType] = useState("");
  const [family, setFamily] = useState<Family | "toutes">("toutes");
  const [nature, setNature] = useState<Severity>("anomalie");
  const [key, setKey] = useState<unknown>(null);
  if (item !== key) {
    setKey(item);
    setText(cur?.text ?? "");
    setOrgan(cur?.organ ?? "");
    setType(cur?.anomalyType ?? "");
    setFamily(cur?.family ?? "toutes");
    setNature(cur?.nature ?? "anomalie");
  }
  const save = async () => {
    const data = { text: text.trim(), organ: organ.trim() || "Général", anomalyType: type.trim() || "Divers", family, nature };
    if (cur) await update<LibraryObservation>("library", cur.id, data, { summary: "Formulation modifiée" });
    else await create<LibraryObservation>("library", { ...data, useCount: 0 }, "Formulation ajoutée");
    onClose();
  };
  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={cur ? "Modifier la formulation" : "Nouvelle formulation"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!text.trim()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Textarea label="Formulation" rows={4} value={text} onChange={(e) => setText(e.target.value)} hint="utilisez [crochets] pour les éléments à préciser" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Organe" value={organ} onChange={(e) => setOrgan(e.target.value)} placeholder="Ex. : Crochet" />
          <Input label="Type d'anomalie" value={type} onChange={(e) => setType(e.target.value)} placeholder="Ex. : Usure" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FamilySelect value={family} onChange={setFamily} allowAll />
          <Select label="Nature" value={nature} onChange={(e) => setNature(e.target.value as Severity)}>
            {Object.entries(SEVERITIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </Sheet>
  );
}
