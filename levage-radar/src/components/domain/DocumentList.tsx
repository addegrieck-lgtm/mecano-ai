import { useState } from "react";
import { BookOpen, ExternalLink, FileText, Pencil, Trash2, Link2Off } from "lucide-react";
import { remove, update } from "@/db/repo";
import { DOC_KINDS, MATCH_LEVELS, type DocumentRef } from "@/db/types";
import { Badge, type Tone } from "@/components/ui/surface";
import { IconButton } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/overlay";
import { DocumentSheet } from "./DocumentSheet";
import { formatDate } from "@/lib/util";

export const MATCH_TONE: Record<DocumentRef["matchLevel"], Tone> = { exact: "ok", variante: "warn", gamme: "info", incertain: "danger" };

export function openDocFile(d: DocumentRef, page?: number) {
  if (!d.file) return;
  const url = URL.createObjectURL(d.file);
  window.open(page ? `${url}#page=${page}` : url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function DocumentList({ docs, equipmentId }: { docs: DocumentRef[]; equipmentId?: string }) {
  const confirm = useConfirm();
  const [edit, setEdit] = useState<DocumentRef | null>(null);
  if (!docs.length) return <p className="text-sm text-fg-3">Aucun document.</p>;
  return (
    <>
      <ul className="grid gap-2">
        {docs.map((d) => (
          <li key={d.id} className="rounded-xl border border-line-soft bg-card/60 p-3.5">
            <div className="flex items-start gap-3">
              <FileText className="size-5 text-fg-3 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium break-words">{d.title}</p>
                <p className="text-xs text-fg-3 mt-0.5">
                  {DOC_KINDS[d.kind]}
                  {d.manufacturer ? ` · ${d.manufacturer}` : ""}
                  {d.model ? ` ${d.model}` : ""}
                  {d.pageCount ? ` · ${d.pageCount} p.` : ""}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <Badge tone={MATCH_TONE[d.matchLevel]}>{MATCH_LEVELS[d.matchLevel]}</Badge>
                  <span className="text-[11px] text-fg-3">
                    Source : {d.source || "non précisée"} · consulté le {formatDate(d.consultedAt)}
                  </span>
                </div>
                {d.variantNote && <p className="text-xs text-[#f0c264] mt-1.5">À vérifier : {d.variantNote}</p>}
              </div>
              <div className="flex gap-1">
                {d.file && <IconButton icon={BookOpen} size="sm" label="Ouvrir le fichier" onClick={() => openDocFile(d)} />}
                {d.url && <IconButton icon={ExternalLink} size="sm" label="Ouvrir la source" onClick={() => window.open(d.url, "_blank", "noopener")} />}
                <IconButton icon={Pencil} size="sm" label="Modifier" onClick={() => setEdit(d)} />
                {equipmentId ? (
                  <IconButton
                    icon={Link2Off}
                    size="sm"
                    label="Détacher de cet équipement"
                    onClick={async () => (await confirm({ title: "Détacher ce document de l'équipement ?", message: "Le document reste dans la Documentation.", confirmLabel: "Détacher" })) && update<DocumentRef>("documents", d.id, { equipmentIds: d.equipmentIds.filter((x) => x !== equipmentId) }, { summary: "Document détaché" })}
                  />
                ) : (
                  <IconButton icon={Trash2} size="sm" label="Supprimer" onClick={async () => (await confirm({ title: `Supprimer « ${d.title} » ?`, confirmLabel: "Supprimer", danger: true })) && remove("documents", d.id, `Document supprimé : ${d.title}`)} />
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <DocumentSheet open={!!edit} onClose={() => setEdit(null)} doc={edit ?? undefined} />
    </>
  );
}
