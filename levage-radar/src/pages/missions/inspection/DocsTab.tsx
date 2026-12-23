import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search, Link2, FileText } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import type { DocumentRef, Equipment } from "@/db/types";
import { Card, CardHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { DocumentList, openDocFile } from "@/components/domain/DocumentList";
import { DocumentSheet } from "@/components/domain/DocumentSheet";
import { searchDocuments } from "@/services/documents";
import { normalize } from "@/lib/util";
import { AddLinkForm } from "@/components/domain/TechnicalProfile";

export function DocsTab({ equipment }: { equipment: Equipment }) {
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const all = useLiveQuery(async () => (await db.documents.toArray()).filter((d) => !d.deleted), [], []);
  const linked = (all ?? []).filter((d) => d.equipmentIds.includes(equipment.id));
  const maker = normalize(equipment.fields.manufacturer?.value || equipment.fields.brand?.value || "");
  const candidates = useMemo(() => (all ?? []).filter((d) => !d.equipmentIds.includes(equipment.id) && maker && normalize(d.manufacturer ?? "") === maker), [all, equipment.id, maker]);
  const hits = useMemo(() => searchDocuments(linked, q), [linked, q]);

  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader title="Documentation de l'équipement" actions={<Button size="sm" variant="primary" icon={Plus} onClick={() => setAdding(true)}>Ajouter</Button>} />
        <div className="mb-3">
          <AddLinkForm equipmentId={equipment.id} />
        </div>
        <DocumentList docs={linked} equipmentId={equipment.id} />
      </Card>
      {linked.some((d) => d.pagesText?.length) && (
        <Card>
          <CardHeader title="Rechercher dans la documentation" icon={Search} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex. : couple de serrage, frein, usure câble…" aria-label="Rechercher dans les documents" />
          {q && (
            <ul className="grid gap-2 mt-3">
              {hits.length === 0 && <p className="text-sm text-fg-3">Aucun passage trouvé.</p>}
              {hits.map((h, i) => (
                <li key={i}>
                  <button onClick={() => openDocFile(h.doc, h.page)} className="w-full text-left rounded-lg bg-bg-2 p-3 hover:bg-card">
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
      )}
      {candidates.length > 0 && (
        <Card>
          <CardHeader title="Documents du même fabricant" subtitle="À rattacher seulement s'ils correspondent" />
          <ul className="grid gap-1.5">
            {candidates.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-lg bg-bg-2 px-3 py-2">
                <span className="flex-1 min-w-0 text-sm truncate">
                  {d.title} <span className="text-fg-3">{d.model}</span>
                </span>
                <Button size="sm" icon={Link2} onClick={() => update<DocumentRef>("documents", d.id, { equipmentIds: [...d.equipmentIds, equipment.id] }, { summary: `Document rattaché à ${equipment.label}` })}>
                  Rattacher
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <DocumentSheet open={adding} onClose={() => setAdding(false)} equipmentId={equipment.id} />
    </div>
  );
}
