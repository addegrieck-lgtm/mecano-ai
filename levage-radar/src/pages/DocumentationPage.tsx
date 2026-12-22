import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Plus, Search, FileText, ExternalLink, Info } from "lucide-react";
import { db } from "@/db/db";
import { DOC_KINDS, type DocKind } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { DocumentList, openDocFile } from "@/components/domain/DocumentList";
import { DocumentSheet } from "@/components/domain/DocumentSheet";
import { searchDocuments } from "@/services/documents";
import { matches } from "@/lib/util";

/**
 * Documentation fabricant. Les recherches en ligne sont ouvertes dans le navigateur à la demande ;
 * l'application ne télécharge rien automatiquement et ne présente jamais un document comme certain.
 */
export default function DocumentationPage() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<DocKind | "">("");
  const [full, setFull] = useState("");
  const [adding, setAdding] = useState(false);
  const [web, setWeb] = useState({ maker: "", model: "" });
  const docs = useLiveQuery(async () => (await db.documents.toArray()).filter((d) => !d.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [], []);
  const list = (docs ?? []).filter((d) => (!kind || d.kind === kind) && matches([d.title, d.manufacturer, d.model, d.source, d.notes], q));
  const hits = useMemo(() => searchDocuments(docs ?? [], full), [docs, full]);
  const webQuery = `${web.maker} ${web.model} notice OR manuel OR "fiche technique" filetype:pdf`.trim();

  return (
    <>
      <PageHeader title="Documentation" subtitle="Notices, fiches techniques et schémas des fabricants" actions={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Ajouter un document</Button>} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start min-w-0">
          <Card>
            <CardHeader title="Recherche dans le contenu des PDF" icon={Search} />
            <Input value={full} onChange={(e) => setFull(e.target.value)} placeholder="Ex. : jeu de crochet, contrôle frein, couple…" aria-label="Rechercher dans les documents" />
            {full && (
              <ul className="grid gap-2 mt-3">
                {hits.length === 0 && <p className="text-sm text-fg-3">Aucun passage trouvé.</p>}
                {hits.map((h, i) => (
                  <li key={i}>
                    <button onClick={() => openDocFile(h.doc, h.page)} disabled={!h.doc.file} className="w-full text-left rounded-lg bg-bg-2 p-3 hover:bg-card disabled:cursor-default">
                      <p className="text-xs text-fg-3 mb-1 flex items-center gap-1.5">
                        <FileText className="size-3.5" /> {h.doc.title} · page {h.page}
                      </p>
                      <p className="text-sm text-fg-2">{h.excerpt}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <Input className="flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer : titre, fabricant, modèle…" aria-label="Filtrer" />
              <Select value={kind} onChange={(e) => setKind(e.target.value as DocKind | "")} aria-label="Type" className="sm:w-56">
                <option value="">Tous les types</option>
                {Object.entries(DOC_KINDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            {docs && docs.length === 0 ? (
              <EmptyState icon={BookOpen} title="Aucun document" action={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Importer un PDF</Button>}>
                Importez les notices : leur texte est indexé localement pour la recherche, même hors connexion.
              </EmptyState>
            ) : (
              <DocumentList docs={list} />
            )}
          </Card>
        </div>
        <Card className="content-start h-fit">
          <CardHeader title="Rechercher sur Internet" icon={ExternalLink} />
          <div className="grid gap-3">
            <Input label="Fabricant" value={web.maker} onChange={(e) => setWeb({ ...web, maker: e.target.value })} />
            <Input label="Modèle / référence" value={web.model} onChange={(e) => setWeb({ ...web, model: e.target.value })} />
            <Button icon={ExternalLink} disabled={!web.maker && !web.model} onClick={() => window.open(`https://www.google.com/search?q=${encodeURIComponent(webQuery)}`, "_blank", "noopener")}>
              Ouvrir la recherche
            </Button>
            <p className="flex gap-2 text-xs text-fg-3">
              <Info className="size-3.5 mt-0.5 shrink-0" /> La recherche s'ouvre dans votre navigateur. Téléchargez le document trouvé puis importez-le ici en indiquant sa source, son URL et le niveau de correspondance.
            </p>
          </div>
        </Card>
      </div>
      <DocumentSheet open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
