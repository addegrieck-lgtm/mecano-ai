import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { History, RotateCcw, Search, Trash2 } from "lucide-react";
import { db, SYNC_TABLES } from "@/db/db";
import { restore } from "@/db/repo";
import type { AuditEntry } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader, Segmented } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/overlay";
import { formatDateTime, matches } from "@/lib/util";

const ACTION: Record<AuditEntry["action"], string> = {
  creation: "Création",
  modification: "Modification",
  suppression: "Suppression",
  restauration: "Restauration",
  statut: "Statut",
  export: "Export",
  synchronisation: "Synchronisation",
  import: "Import",
};
const ENTITY: Record<string, string> = {
  companies: "Entreprise",
  sites: "Établissement",
  missions: "Mission",
  equipment: "Équipement",
  inspections: "Fiche",
  observations: "Observation",
  library: "Bibliothèque",
  photos: "Photo",
  documents: "Document",
  tests: "Essai",
  coefficients: "Coefficient",
  templates: "Checklist",
  appointments: "Intervention",
  application: "Application",
};

/** Journal des modifications et corbeille (suppressions réversibles). */
export default function HistoryPage() {
  const toast = useToast();
  const [view, setView] = useState<"journal" | "corbeille">("journal");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(200);
  const entries = useLiveQuery(() => db.audit.orderBy("at").reverse().limit(limit).toArray(), [limit], []);
  const trash = useLiveQuery(async () => {
    const out: { table: (typeof SYNC_TABLES)[number]; id: string; label: string; at: string }[] = [];
    for (const t of SYNC_TABLES) {
      if (t === "photos") continue;
      const rows = (await db.table(t).filter((r: { deleted?: boolean }) => !!r.deleted).toArray()) as { id: string; updatedAt: string; name?: string; label?: string; ref?: string; title?: string; text?: string }[];
      for (const r of rows) out.push({ table: t, id: r.id, label: r.name ?? r.label ?? r.ref ?? r.title ?? r.text?.slice(0, 80) ?? r.id, at: r.updatedAt });
    }
    const photos = await db.photos.filter((p) => !!p.deleted).toArray();
    for (const p of photos) out.push({ table: "photos", id: p.id, label: p.caption || "Photo", at: p.updatedAt });
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }, [view]);
  const rows = useMemo(() => (entries ?? []).filter((e) => matches([e.summary, ENTITY[e.entity], ACTION[e.action]], q)), [entries, q]);

  return (
    <>
      <PageHeader title="Historique" subtitle="Journal des modifications et éléments supprimés" />
      <div className="mb-4">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { id: "journal", label: "Journal", icon: History },
            { id: "corbeille", label: `Corbeille${trash?.length ? ` (${trash.length})` : ""}`, icon: Trash2 },
          ]}
        />
      </div>
      {view === "journal" ? (
        <Card padded={false}>
          <div className="p-4 md:p-5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer le journal…" className="[&_input]:pl-9" aria-label="Filtrer" />
            </div>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={History} title="Journal vide" />
          ) : (
            <ul className="divide-y divide-line-soft border-t border-line-soft">
              {rows.map((e) => (
                <li key={e.id} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 px-4 md:px-5 py-2.5">
                  <span className="sm:w-36 shrink-0 text-xs text-fg-3 tabular">{formatDateTime(e.at)}</span>
                  <span className="sm:w-32 shrink-0 text-xs text-fg-2">
                    {ENTITY[e.entity] ?? e.entity} · {ACTION[e.action]}
                  </span>
                  <span className="text-sm min-w-0 break-words">{e.summary}</span>
                </li>
              ))}
            </ul>
          )}
          {entries && entries.length >= limit && (
            <div className="p-4 border-t border-line-soft">
              <Button size="sm" onClick={() => setLimit((l) => l + 300)}>
                Afficher plus
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <CardHeader title="Corbeille" subtitle="Les éléments supprimés restent restaurables" />
          {trash?.length === 0 ? (
            <p className="text-sm text-fg-3">La corbeille est vide.</p>
          ) : (
            <ul className="grid gap-1.5">
              {trash?.map((t) => (
                <li key={`${t.table}:${t.id}`} className="flex items-center gap-3 rounded-lg bg-bg-2 px-3 py-2">
                  <span className="text-xs text-fg-3 w-24 shrink-0">{ENTITY[t.table]}</span>
                  <span className="flex-1 min-w-0 text-sm truncate">{t.label}</span>
                  <span className="hidden sm:block text-xs text-fg-3">{formatDateTime(t.at)}</span>
                  <Button
                    size="sm"
                    icon={RotateCcw}
                    onClick={async () => {
                      await restore(t.table, t.id, `${ENTITY[t.table]} restauré(e) : ${t.label}`);
                      toast("Élément restauré");
                    }}
                  >
                    Restaurer
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
