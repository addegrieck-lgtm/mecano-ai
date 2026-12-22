import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertOctagon, AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";
import { db } from "@/db/db";
import { antiOubli, type Finding } from "@/modules/inspection";
import { cx } from "@/lib/util";

export function useMissionFindings(missionId: string | undefined): Finding[] | undefined {
  return useLiveQuery(async () => {
    if (!missionId) return [];
    const mission = await db.missions.get(missionId);
    if (!mission) return [];
    const [inspections, observations, tests] = await Promise.all([
      db.inspections.where("missionId").equals(missionId).toArray(),
      db.observations.where("missionId").equals(missionId).toArray(),
      db.tests.where("missionId").equals(missionId).toArray(),
    ]);
    const eqIds = inspections.filter((i) => !i.deleted).map((i) => i.equipmentId);
    const [equipment, photos, documents] = await Promise.all([db.equipment.bulkGet(eqIds), db.photos.where("equipmentId").anyOf(eqIds).toArray(), db.documents.where("equipmentIds").anyOf(eqIds).toArray()]);
    return antiOubli({
      mission,
      inspections,
      equipment: new Map(equipment.filter((e) => !!e).map((e) => [e!.id, e!])),
      observations,
      tests,
      photos,
      documents,
    });
  }, [missionId]);
}

/** Liste claire des éléments à compléter ; l'inspecteur garde la décision finale. */
export function FindingsList({ findings, missionId, compact }: { findings: Finding[]; missionId: string; compact?: boolean }) {
  if (!findings.length)
    return (
      <p className="flex items-center gap-2 text-sm text-[#5fd39b]">
        <CheckCircle2 className="size-4" /> Aucun oubli détecté.
      </p>
    );
  const blocking = findings.filter((f) => f.level === "bloquant").length;
  return (
    <div>
      <p className="text-sm text-fg-2 mb-3">
        {blocking} point(s) à compléter, {findings.length - blocking} point(s) d'attention.
      </p>
      <ul className={cx("grid gap-1.5", compact && "max-h-80 overflow-y-auto")}>
        {findings.map((f, i) => {
          const Icon = f.level === "bloquant" ? AlertOctagon : AlertTriangle;
          const body = (
            <>
              <Icon className={cx("size-4 mt-0.5 shrink-0", f.level === "bloquant" ? "text-danger" : "text-warn")} />
              <span className="min-w-0 flex-1">
                {f.equipmentLabel && <span className="block text-xs text-fg-3">{f.equipmentLabel}</span>}
                <span className="block text-sm">{f.message}</span>
              </span>
              {f.inspectionId && <ChevronRight className="size-4 text-fg-3 mt-0.5" />}
            </>
          );
          return (
            <li key={i}>
              {f.inspectionId ? (
                <Link to={`/missions/${missionId}/fiche/${f.inspectionId}?onglet=${f.tab ?? "controle"}`} className="flex gap-2.5 rounded-lg bg-bg-2 px-3 py-2.5 hover:bg-card">
                  {body}
                </Link>
              ) : (
                <div className="flex gap-2.5 rounded-lg bg-bg-2 px-3 py-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
