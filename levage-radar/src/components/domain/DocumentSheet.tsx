import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileUp, Loader2 } from "lucide-react";
import { db } from "@/db/db";
import { create, update } from "@/db/repo";
import { DOC_KINDS, MATCH_LEVELS, type DocKind, type DocumentRef, type MatchLevel } from "@/db/types";
import { Sheet, useToast } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { extractPdfText, suggestMatch } from "@/services/documents";
import { isoDate } from "@/lib/util";

type Draft = Omit<DocumentRef, "id" | "createdAt" | "updatedAt">;

/** Ajout ou modification d'un document fabricant, avec source et niveau de correspondance. */
export function DocumentSheet({ open, onClose, doc, equipmentId }: { open: boolean; onClose: () => void; doc?: DocumentRef; equipmentId?: string }) {
  const toast = useToast();
  const eq = useLiveQuery(() => (equipmentId ? db.equipment.get(equipmentId) : undefined), [equipmentId]);
  const blank = (): Draft => ({
    title: "",
    kind: "notice_utilisation",
    equipmentIds: equipmentId ? [equipmentId] : [],
    matchLevel: "incertain",
    manufacturer: eq?.fields.manufacturer?.value || eq?.fields.brand?.value || undefined,
    model: eq?.fields.model?.value || undefined,
    consultedAt: isoDate(),
  });
  const [d, setD] = useState<Draft>(doc ?? blank());
  const [busy, setBusy] = useState<string | null>(null);
  const openKey = open ? (doc?.id ?? "new") : null;
  const [lastKey, setLastKey] = useState<string | null>(null);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (openKey) setD(doc ?? blank());
  }
  // Préremplissage fabricant / modèle depuis l'équipement, sans écraser une saisie.
  useEffect(() => {
    if (open && !doc && eq) setD((x) => ({ ...x, manufacturer: x.manufacturer || eq.fields.manufacturer?.value || eq.fields.brand?.value || undefined, model: x.model || eq.fields.model?.value || undefined }));
  }, [open, doc, eq]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const suggested = eq ? suggestMatch(d, eq) : undefined;

  const onFile = async (f: File) => {
    setD((x) => ({ ...x, file: f, fileName: f.name, title: x.title || f.name.replace(/\.pdf$/i, ""), fileOnOtherDevice: false }));
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      setBusy("Extraction du texte…");
      try {
        const { pages, pageCount } = await extractPdfText(f, (p, t) => setBusy(`Extraction du texte… page ${p}/${t}`));
        setD((x) => ({ ...x, pagesText: pages, pageCount }));
        if (!pages.some((p) => p.trim())) toast("PDF sans texte exploitable (document scanné) : la recherche ne pourra pas s'y appliquer.", "info");
      } catch {
        toast("Impossible d'extraire le texte de ce PDF. Le fichier est tout de même conservé.", "error");
      } finally {
        setBusy(null);
      }
    }
  };

  const save = async () => {
    if (!d.title.trim()) return;
    if (doc) await update<DocumentRef>("documents", doc.id, d, { summary: `Document modifié : ${d.title}` });
    else await create<DocumentRef>("documents", d, `Document ajouté : ${d.title}`);
    toast("Document enregistré");
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={doc ? "Modifier le document" : "Ajouter un document"}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!d.title.trim() || !!busy}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <label className="flex items-center gap-3 rounded-xl border border-dashed border-line p-4 cursor-pointer hover:border-accent/60">
          {busy ? <Loader2 className="size-5 animate-spin text-accent" /> : <FileUp className="size-5 text-accent" />}
          <span className="text-sm">
            {busy ?? (d.fileName ? `${d.fileName}${d.pageCount ? ` — ${d.pageCount} page(s), texte indexé` : ""}` : "Importer un PDF (notice, fiche technique…)")}
            {d.fileOnOtherDevice && <span className="block text-xs text-fg-3">Fichier volumineux resté sur l'appareil d'origine ; texte disponible.</span>}
          </span>
          <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <Input label="Titre" value={d.title} onChange={(e) => set("title", e.target.value)} />
        <div className="grid sm:grid-cols-3 gap-3">
          <Select label="Type" value={d.kind} onChange={(e) => set("kind", e.target.value as DocKind)}>
            {Object.entries(DOC_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Input label="Fabricant" optional value={d.manufacturer ?? ""} onChange={(e) => set("manufacturer", e.target.value || undefined)} />
          <Input label="Modèle / gamme" optional value={d.model ?? ""} onChange={(e) => set("model", e.target.value || undefined)} />
        </div>
        <div className="grid sm:grid-cols-[minmax(0,1fr)_180px] gap-3">
          <Input label="Source" hint="site fabricant, distributeur, client…" value={d.source ?? ""} onChange={(e) => set("source", e.target.value || undefined)} />
          <Input label="Date de consultation" type="date" value={d.consultedAt ?? ""} onChange={(e) => set("consultedAt", e.target.value || undefined)} />
        </div>
        <Input label="URL" optional type="url" value={d.url ?? ""} onChange={(e) => set("url", e.target.value || undefined)} placeholder="https://" />
        <Select
          label="Correspondance avec l'équipement"
          hint={suggested ? `suggestion : ${MATCH_LEVELS[suggested]}` : undefined}
          value={d.matchLevel}
          onChange={(e) => set("matchLevel", e.target.value as MatchLevel)}
        >
          {Object.entries(MATCH_LEVELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        {d.matchLevel !== "exact" && <Input label="Écarts / points à vérifier" optional value={d.variantNote ?? ""} onChange={(e) => set("variantNote", e.target.value || undefined)} />}
        <Textarea label="Notes" optional rows={2} value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value || undefined)} />
      </div>
    </Sheet>
  );
}
