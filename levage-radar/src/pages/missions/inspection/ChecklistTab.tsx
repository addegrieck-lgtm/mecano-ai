import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, Filter } from "lucide-react";
import { db } from "@/db/db";
import { POINT_STATES, type Equipment, type Inspection, type PointState } from "@/db/types";
import { Badge, ProgressBar, Segmented } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Sheet, useToast } from "@/components/ui/overlay";
import { ObservationComposer } from "@/components/domain/ObservationComposer";
import { PhotoGallery } from "@/components/domain/photos";
import { inspectionProgress } from "@/modules/inspection";
import { usePrefs } from "@/app/preferences";
import { cx, formatDate } from "@/lib/util";
import { PointDetail, STATE_UI, restorePoint, setPoint } from "./checklist-common";
import { ChecklistFocus } from "./ChecklistFocus";

export function ChecklistTab({ inspection, equipment }: { inspection: Inspection; equipment: Equipment }) {
  const p = inspectionProgress(inspection);
  const [onlyPending, setOnlyPending] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set(inspection.openSection ? [inspection.openSection] : inspection.sections.slice(0, 1).map((s) => s.id)));
  const [detail, setDetail] = useState<string | null>(null);
  const [obsFor, setObsFor] = useState<string | null>(null);
  /** Point passé en anomalie : la saisie (observation + photos) s'ouvre directement. */
  const [anomalyFor, setAnomalyFor] = useState<string | null>(null);
  const { prefs, set } = usePrefs();
  const toast = useToast();
  const big = prefs.fieldMode;
  const counts = { conforme: 0, anomalie: 0, na: 0, a_controler: 0 };
  for (const r of Object.values(inspection.results)) counts[r.state]++;
  const obsCount = useLiveQuery(async () => {
    const m = new Map<string, number>();
    for (const o of await db.observations.where("inspectionId").equals(inspection.id).toArray()) if (!o.deleted && o.pointId) m.set(o.pointId, (m.get(o.pointId) ?? 0) + 1);
    return m;
  }, [inspection.id]);
  const photoCount = useLiveQuery(async () => {
    const m = new Map<string, number>();
    for (const ph of await db.photos.where("inspectionId").equals(inspection.id).toArray()) if (!ph.deleted && ph.pointId) m.set(ph.pointId, (m.get(ph.pointId) ?? 0) + 1);
    return m;
  }, [inspection.id]);

  const toggle = (id: string) => {
    const n = new Set(open);
    if (n.has(id)) n.delete(id);
    else {
      n.add(id);
      void db.inspections.update(inspection.id, { openSection: id });
    }
    setOpen(n);
  };

  const allPoints = inspection.sections.flatMap((s) => s.points.map((pt) => ({ ...pt, section: s })));
  const obsPoint = allPoints.find((x) => x.id === obsFor);
  const anomalyPoint = allPoints.find((x) => x.id === anomalyFor);

  /** Ouvre la saisie d'anomalie si le point n'a encore ni observation ni commentaire. */
  const openAnomaly = (pointId: string) => {
    if ((obsCount?.get(pointId) ?? 0) === 0 && !inspection.results[pointId]?.comment?.trim()) setAnomalyFor(pointId);
    else setDetail(pointId);
  };

  /** Mode liste : enregistre le choix et propose de l'annuler quelques secondes. */
  const choose = async (pointId: string, label: string, state: PointState) => {
    const prev = await setPoint(inspection.id, pointId, { state });
    if (state === "anomalie") openAnomaly(pointId);
    if (prev?.state !== state)
      toast(`${POINT_STATES[state]} · ${label}`, "ok", { label: "Annuler", run: () => void restorePoint(inspection.id, pointId, prev) });
  };

  if (!inspection.sections.length)
    return <p className="text-sm text-fg-3">Aucune checklist associée. Ajoutez un modèle pour cette famille dans la Bibliothèque technique.</p>;

  return (
    <div className="grid gap-4">
      {inspection.antecedents && (
        <details className="rounded-xl border border-warn/40 bg-warn/5 p-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Antécédents : {inspection.antecedents.items.length} anomalie(s), {inspection.antecedents.observations.length} observation(s) — inspection du {formatDate(inspection.antecedents.date)}
            {inspection.antecedents.missionRef ? ` (mission ${inspection.antecedents.missionRef})` : ""}
          </summary>
          <p className="text-xs text-fg-3 mt-2">Historique à revérifier sur place : rien n'est reporté dans la fiche du jour.</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {inspection.antecedents.items.map((x, i) => (
              <li key={`a${i}`}>
                • {x.label}
                {x.comment ? <span className="text-fg-3"> — {x.comment}</span> : null}
              </li>
            ))}
            {inspection.antecedents.observations.map((o, i) => (
              <li key={`o${i}`} className="text-fg-2">
                • {o}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!inspection.generated?.excluded.length && (
        <p className="text-xs text-fg-3">Fiche adaptée : organes écartés car absents de la configuration confirmée — {inspection.generated.excluded.map((e) => e.label).join(", ")}.</p>
      )}
      {/* Résumé global */}
      <div className="rounded-xl border border-line-soft bg-card/70 p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <p className="text-sm font-semibold">
              {p.done} / {p.total} points renseignés
            </p>
            <p className="text-xs text-fg-3 mt-0.5">{inspection.templateName}</p>
          </div>
          <span className="text-2xl font-semibold tabular">{p.pct}&nbsp;%</span>
        </div>
        <ProgressBar value={p.pct} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs">
          <span className="text-[#5fd39b]">{counts.conforme} conforme(s)</span>
          <span className="text-[#ff8b8b]">{counts.anomalie} anomalie(s)</span>
          <span className="text-fg-2">{counts.na} N/A</span>
          <span className="text-[#f0c264]">{p.pending} non renseigné(s)</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={prefs.checklistView}
            onChange={(v) => void set("checklistView", v)}
            options={[
              { id: "liste", label: "Liste" },
              { id: "point", label: "Point par point" },
            ]}
          />
          {prefs.checklistView === "liste" && (
            <Button size="sm" variant={onlyPending ? "primary" : "secondary"} icon={Filter} onClick={() => setOnlyPending((v) => !v)}>
              {onlyPending ? "Tous les points" : "Points non renseignés"}
            </Button>
          )}
        </div>
      </div>

      {prefs.checklistView === "point" && (
        <ChecklistFocus
          inspection={inspection}
          equipment={equipment}
          points={allPoints}
          counts={{ obs: obsCount, photos: photoCount }}
          onAnomaly={openAnomaly}
          onObservation={setObsFor}
          paused={!!obsFor || !!anomalyFor}
        />
      )}

      {prefs.checklistView === "liste" && inspection.sections.map((s) => {
        const pts = s.points.filter((pt) => !onlyPending || !inspection.results[pt.id] || inspection.results[pt.id].state === "a_controler");
        if (onlyPending && !pts.length) return null;
        const done = s.points.filter((pt) => inspection.results[pt.id] && inspection.results[pt.id].state !== "a_controler").length;
        const anomalies = s.points.filter((pt) => inspection.results[pt.id]?.state === "anomalie").length;
        const isOpen = open.has(s.id) || onlyPending;
        return (
          <section key={s.id} className="rounded-xl border border-line-soft bg-card/50 overflow-hidden">
            <button onClick={() => toggle(s.id)} className="w-full flex items-center gap-3 px-4 h-14 text-left hover:bg-card/60" aria-expanded={isOpen}>
              <ChevronDown className={cx("size-4 text-fg-3 transition-transform", !isOpen && "-rotate-90")} />
              <span className="flex-1 min-w-0 text-sm font-semibold truncate">{s.title}</span>
              {s.uncertain && <Badge tone="warn">À confirmer</Badge>}
              {anomalies > 0 && <span className="text-xs font-medium text-[#ff8b8b]">{anomalies} anom.</span>}
              <span className={cx("text-xs tabular", done === s.points.length ? "text-[#5fd39b]" : "text-fg-3")}>
                {done}/{s.points.length}
              </span>
            </button>
            {isOpen && (
              <ul className="border-t border-line-soft divide-y divide-line-soft">
                {pts.map((pt) => {
                  const r = inspection.results[pt.id];
                  const nObs = obsCount?.get(pt.id) ?? 0;
                  const nPh = photoCount?.get(pt.id) ?? 0;
                  return (
                    <li key={pt.id} className="px-4 py-3">
                      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                        <button className="flex-1 min-w-0 text-left" onClick={() => setDetail(detail === pt.id ? null : pt.id)}>
                          <span className={cx("block", big ? "text-base" : "text-sm")}>
                            {pt.label}
                            {pt.uncertain && !s.uncertain && <span className="ml-2 text-xs text-warn">à confirmer</span>}
                            {pt.nature === "constructeur" && <span className="ml-2 text-xs text-info">constructeur</span>}
                          </span>
                          {!!(r?.comment || r?.measure || nObs || nPh) && (
                            <span className="block text-xs text-fg-3 mt-0.5 truncate">
                              {[r?.measure && `Mesure : ${r.measure}`, r?.comment, nObs && `${nObs} observation(s)`, nPh && `${nPh} photo(s)`].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </button>
                        <div className={cx("grid grid-cols-4 shrink-0", big ? "gap-2 lg:w-[460px]" : "gap-1.5 lg:w-[340px]")} role="radiogroup" aria-label={`État : ${pt.label}`}>
                          {STATE_UI.map((u) => {
                            const on = r?.state === u.state;
                            return (
                              <button
                                key={u.state}
                                role="radio"
                                aria-checked={on}
                                onClick={() => void choose(pt.id, pt.label, u.state)}
                                className={cx(
                                  "flex flex-col items-center justify-center gap-0.5 rounded-lg border font-semibold whitespace-nowrap transition-colors",
                                  big ? "h-16 text-xs border-2" : "h-12 text-[11px]",
                                  on ? u.active : "border-line text-fg-2 hover:border-fg-3 hover:text-fg",
                                )}
                              >
                                <u.icon className={big ? "size-5" : "size-4"} />
                                {u.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {detail === pt.id && (
                        <div className="mt-3">
                          <PointDetail inspection={inspection} equipment={equipment} pointId={pt.id} help={pt.help} point={pt} onObservation={() => setObsFor(pt.id)} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      <p className="text-xs text-fg-3">Légende : {Object.values(POINT_STATES).join(" · ")}. Aucun point n'est renseigné automatiquement.</p>

      <Sheet open={!!obsPoint} onClose={() => setObsFor(null)} title="Nouvelle observation">
        {obsPoint && (
          <ObservationComposer
            target={{ missionId: inspection.missionId, inspectionId: inspection.id, equipmentId: equipment.id, family: equipment.family, sectionId: obsPoint.section.id, organ: obsPoint.section.title, pointId: obsPoint.id, pointLabel: obsPoint.label }}
            initial={inspection.results[obsPoint.id]?.state === "anomalie" ? { text: "", severity: "anomalie" } : { text: "", severity: "attention" }}
            onDone={() => setObsFor(null)}
          />
        )}
      </Sheet>

      <Sheet open={!!anomalyPoint} onClose={() => setAnomalyFor(null)} title="Anomalie : observation et photos">
        {anomalyPoint && (
          <div className="grid gap-5">
            <ObservationComposer
              target={{ missionId: inspection.missionId, inspectionId: inspection.id, equipmentId: equipment.id, family: equipment.family, sectionId: anomalyPoint.section.id, organ: anomalyPoint.section.title, pointId: anomalyPoint.id, pointLabel: anomalyPoint.label }}
              initial={{ text: "", severity: "anomalie" }}
              onDone={() => setAnomalyFor(null)}
            />
            <div>
              <p className="text-sm font-medium mb-2">Photos du point</p>
              <PhotoGallery link={{ inspectionId: inspection.id, pointId: anomalyPoint.id, equipmentId: equipment.id, missionId: inspection.missionId }} emptyText="Aucune photo pour ce point." />
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
