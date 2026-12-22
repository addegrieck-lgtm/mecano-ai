import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { History, ChevronRight } from "lucide-react";
import { db } from "@/db/db";
import { MISSION_TYPES } from "@/db/types";
import { Badge, Card, CardHeader } from "@/components/ui/surface";
import { inspectionProgress } from "@/modules/inspection";
import { formatDate, formatDateTime } from "@/lib/util";

/**
 * Historique permanent d'un équipement : inspections successives, observations,
 * et comparaison des points relevés en anomalie d'une inspection à l'autre.
 */
export function EquipmentHistory({ equipmentId, currentInspectionId }: { equipmentId: string; currentInspectionId?: string }) {
  const data = useLiveQuery(async () => {
    const insps = (await db.inspections.where("equipmentId").equals(equipmentId).toArray()).filter((i) => !i.deleted);
    const missions = new Map((await db.missions.bulkGet(insps.map((i) => i.missionId))).filter(Boolean).map((m) => [m!.id, m!]));
    const obs = (await db.observations.where("equipmentId").equals(equipmentId).toArray()).filter((o) => !o.deleted);
    const audit = (await db.audit.where("entityId").equals(equipmentId).toArray()).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
    const rows = insps
      .filter((i) => missions.get(i.missionId) && !missions.get(i.missionId)!.deleted)
      .map((i) => ({ i, m: missions.get(i.missionId)!, obs: obs.filter((o) => o.inspectionId === i.id) }))
      .sort((a, b) => b.m.date.localeCompare(a.m.date));
    return { rows, audit };
  }, [equipmentId]);

  if (!data) return null;
  const anomalyLabels = (i: (typeof data.rows)[number]["i"]) =>
    new Set(
      i.sections.flatMap((s) => s.points.filter((p) => i.results[p.id]?.state === "anomalie").map((p) => `${s.title} › ${p.label}`)),
    );
  const [latest, previous] = data.rows;
  const cmp =
    latest && previous
      ? (() => {
          const a = anomalyLabels(latest.i);
          const b = anomalyLabels(previous.i);
          return { persistent: [...a].filter((x) => b.has(x)), fresh: [...a].filter((x) => !b.has(x)), resolved: [...b].filter((x) => !a.has(x)) };
        })()
      : null;

  return (
    <div className="grid gap-5">
      {cmp && (
        <Card>
          <CardHeader title="Évolution depuis l'inspection précédente" subtitle={`${formatDate(previous.m.date)} → ${formatDate(latest.m.date)} · comparaison des points en anomalie`} />
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <CmpCol title="Persistantes" tone="danger" items={cmp.persistent} />
            <CmpCol title="Nouvelles" tone="warn" items={cmp.fresh} />
            <CmpCol title="Plus relevées" tone="ok" items={cmp.resolved} />
          </div>
          <p className="text-[11px] text-fg-3 mt-3">Comparaison indicative sur les libellés de checklist ; elle ne vaut pas constat de levée.</p>
        </Card>
      )}
      <Card padded={false}>
        <div className="p-4 md:p-5 pb-3">
          <CardHeader title="Inspections" icon={History} />
        </div>
        {data.rows.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-fg-3">Aucune inspection enregistrée.</p>
        ) : (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {data.rows.map(({ i, m, obs }) => {
              const p = inspectionProgress(i);
              return (
                <li key={i.id}>
                  <Link to={`/missions/${m.id}/fiche/${i.id}`} className="flex items-center gap-3 px-4 md:px-5 py-3 hover:bg-card/60">
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium">
                        {formatDate(m.date)} · {MISSION_TYPES[m.type]} {i.id === currentInspectionId && <span className="text-accent text-xs">(en cours de consultation)</span>}
                      </span>
                      <span className="block text-xs text-fg-3">
                        {m.ref} · {p.done}/{p.total} points · {obs.length} observation(s)
                      </span>
                    </span>
                    {p.anomalies > 0 && <Badge tone="danger">{p.anomalies} anomalie(s)</Badge>}
                    <ChevronRight className="size-4 text-fg-3" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {data.audit.length > 0 && (
        <Card>
          <CardHeader title="Modifications de la fiche équipement" />
          <ul className="grid gap-1.5 text-sm">
            {data.audit.map((a) => (
              <li key={a.id} className="flex gap-3">
                <span className="w-32 shrink-0 text-xs text-fg-3 tabular">{formatDateTime(a.at)}</span>
                <span className="text-fg-2">{a.summary}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function CmpCol({ title, tone, items }: { title: string; tone: "danger" | "warn" | "ok"; items: string[] }) {
  return (
    <div className="rounded-lg bg-bg-2 p-3">
      <p className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-fg-2">{title}</span>
        <Badge tone={tone}>{items.length}</Badge>
      </p>
      <ul className="grid gap-1 text-xs text-fg-2">
        {items.length === 0 && <li className="text-fg-3">—</li>}
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
