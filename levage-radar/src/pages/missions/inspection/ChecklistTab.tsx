import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, Check, X, Minus, CircleDot, MessageSquarePlus, Camera, Filter } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { POINT_STATES, type Equipment, type Inspection, type PointResult, type PointState } from "@/db/types";
import { ProgressBar } from "@/components/ui/surface";
import { AutoField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/overlay";
import { ObservationComposer } from "@/components/domain/ObservationComposer";
import { PhotoGallery } from "@/components/domain/photos";
import { inspectionProgress } from "@/modules/inspection";
import { cx, nowIso } from "@/lib/util";

const STATE_UI: { state: PointState; icon: typeof Check; active: string; label: string }[] = [
  { state: "conforme", icon: Check, active: "bg-ok text-white border-ok", label: "Conforme" },
  { state: "anomalie", icon: X, active: "bg-danger text-white border-danger", label: "Anomalie" },
  { state: "na", icon: Minus, active: "bg-fg-3 text-bg border-fg-3", label: "N/A" },
  { state: "a_controler", icon: CircleDot, active: "bg-warn text-[#1b1d21] border-warn", label: "À contrôler" },
];

/** Enregistre l'état d'un point. Rien n'est jamais déclaré conforme sans action de l'inspecteur. */
async function setPoint(insp: Inspection, pointId: string, patch: Partial<PointResult>) {
  const cur = insp.results[pointId];
  const next: PointResult = { ...cur, ...patch, state: patch.state ?? cur?.state ?? "a_controler", updatedAt: nowIso() };
  const results = { ...insp.results, [pointId]: next };
  await update<Inspection>("inspections", insp.id, {
    results,
    status: insp.status === "a_faire" ? "en_cours" : insp.status,
    startedAt: insp.startedAt ?? nowIso(),
  });
}

export function ChecklistTab({ inspection, equipment }: { inspection: Inspection; equipment: Equipment }) {
  const p = inspectionProgress(inspection);
  const [onlyPending, setOnlyPending] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set(inspection.openSection ? [inspection.openSection] : inspection.sections.slice(0, 1).map((s) => s.id)));
  const [detail, setDetail] = useState<string | null>(null);
  const [obsFor, setObsFor] = useState<string | null>(null);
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

  if (!inspection.sections.length)
    return <p className="text-sm text-fg-3">Aucune checklist associée. Ajoutez un modèle pour cette famille dans la Bibliothèque technique.</p>;

  return (
    <div className="grid gap-4">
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
        <div className="mt-3">
          <Button size="sm" variant={onlyPending ? "primary" : "secondary"} icon={Filter} onClick={() => setOnlyPending((v) => !v)}>
            {onlyPending ? "Tous les points" : "Points non renseignés"}
          </Button>
        </div>
      </div>

      {inspection.sections.map((s) => {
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
                          <span className="block text-sm">{pt.label}</span>
                          {!!(r?.comment || r?.measure || nObs || nPh) && (
                            <span className="block text-xs text-fg-3 mt-0.5 truncate">
                              {[r?.measure && `Mesure : ${r.measure}`, r?.comment, nObs && `${nObs} observation(s)`, nPh && `${nPh} photo(s)`].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </button>
                        <div className="grid grid-cols-4 gap-1.5 lg:w-[340px] shrink-0" role="radiogroup" aria-label={`État : ${pt.label}`}>
                          {STATE_UI.map((u) => {
                            const on = r?.state === u.state;
                            return (
                              <button
                                key={u.state}
                                role="radio"
                                aria-checked={on}
                                onClick={() => {
                                  void setPoint(inspection, pt.id, { state: u.state });
                                  if (u.state === "anomalie") setDetail(pt.id);
                                }}
                                className={cx("flex flex-col items-center justify-center gap-0.5 h-12 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors", on ? u.active : "border-line text-fg-2 hover:border-fg-3 hover:text-fg")}
                              >
                                <u.icon className="size-4" />
                                {u.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {detail === pt.id && (
                        <div className="mt-3 grid gap-3 rounded-lg bg-bg-2 p-3">
                          {pt.help && <p className="text-xs text-fg-2">{pt.help}</p>}
                          <div className="grid sm:grid-cols-2 gap-3">
                            <AutoField label="Mesure" optional value={r?.measure} onSave={(v) => setPoint(inspection, pt.id, { measure: v })} placeholder="Valeur relevée et unité" />
                            <AutoField label="Référence" optional value={r?.reference} onSave={(v) => setPoint(inspection, pt.id, { reference: v })} placeholder="Notice, procédure, page…" />
                          </div>
                          <AutoField label="Commentaire" optional multiline rows={2} value={r?.comment} onSave={(v) => setPoint(inspection, pt.id, { comment: v })} />
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" icon={MessageSquarePlus} onClick={() => setObsFor(pt.id)}>
                              Observation
                            </Button>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-fg-2 mb-2 flex items-center gap-1.5">
                              <Camera className="size-3.5" /> Photos du point
                            </p>
                            <PhotoGallery link={{ inspectionId: inspection.id, pointId: pt.id, equipmentId: equipment.id, missionId: inspection.missionId }} emptyText="Aucune photo pour ce point." />
                          </div>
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
    </div>
  );
}
