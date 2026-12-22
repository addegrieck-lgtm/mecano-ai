import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, Undo2 } from "lucide-react";
import type { ChecklistPoint, ChecklistSection, Equipment, Inspection, PointResult, PointState } from "@/db/types";
import { POINT_STATES } from "@/db/types";
import { usePrefs } from "@/app/preferences";
import { cx } from "@/lib/util";
import { PointDetail, STATE_UI, isPending, restorePoint, setPoint } from "./checklist-common";

type Pt = ChecklistPoint & { section: ChecklistSection };

/** Prochain point non renseigné après `from` (en reprenant au début si besoin). */
function nextPending(points: Pt[], results: Inspection["results"], from: number, skipId?: string): number {
  for (let k = 1; k <= points.length; k++) {
    const i = (from + k) % points.length;
    if (points[i].id !== skipId && isPending(results[points[i].id])) return i;
  }
  return -1;
}

/**
 * Checklist « un point à la fois », pensée pour le terrain : grand libellé, trois gros boutons
 * à portée de pouce, passage automatique au point suivant non renseigné et annulation immédiate.
 * Aucun état n'est jamais choisi par l'application.
 */
export function ChecklistFocus({
  inspection,
  equipment,
  points,
  counts,
  onAnomaly,
  onObservation,
  paused,
}: {
  inspection: Inspection;
  equipment: Equipment;
  points: Pt[];
  counts: { obs: Map<string, number> | undefined; photos: Map<string, number> | undefined };
  onAnomaly: (pointId: string) => void;
  onObservation: (pointId: string) => void;
  /** Une fenêtre est ouverte : les raccourcis clavier sont suspendus. */
  paused?: boolean;
}) {
  const { prefs } = usePrefs();
  const [index, setIndex] = useState(() => {
    const first = points.findIndex((pt) => isPending(inspection.results[pt.id]));
    return first < 0 ? 0 : first;
  });
  const [last, setLast] = useState<{ pointId: string; index: number; prev: PointResult | undefined; state: PointState } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(0);
  const i = Math.min(index, points.length - 1);
  const pt = points[i];
  const r = pt ? inspection.results[pt.id] : undefined;
  const remaining = points.filter((x) => isPending(inspection.results[x.id])).length;

  // L'annulation reste proposée quelques secondes.
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => setLast(null), 8000);
    return () => clearTimeout(t);
  }, [last]);

  // La barre d'action reste visible : sa hauteur réserve l'espace en bas de page et remonte les notifications.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const h = Math.round(el.getBoundingClientRect().height);
      setBarH(h);
      document.documentElement.style.setProperty("--toast-lift", `${h}px`);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--toast-lift");
    };
  }, []);

  // Le point en cours est amené en haut de l'écran (sous les onglets).
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);

  const go = (n: number) => {
    setIndex(n);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const choose = async (state: PointState) => {
    if (!pt) return;
    const prev = await setPoint(inspection.id, pt.id, { state });
    setLast({ pointId: pt.id, index: i, prev, state });
    if (state === "anomalie") {
      onAnomaly(pt.id);
      return;
    }
    const n = nextPending(points, inspection.results, i, pt.id);
    if (n >= 0) go(n);
  };

  const undo = async () => {
    if (!last) return;
    await restorePoint(inspection.id, last.pointId, last.prev);
    go(last.index);
    setLast(null);
  };

  // Raccourcis clavier (ordinateur) : C / A / N, flèches gauche et droite.
  useEffect(() => {
    if (paused) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || t?.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "c") void choose("conforme");
      else if (k === "a") void choose("anomalie");
      else if (k === "n") void choose("na");
      else if (e.key === "ArrowRight" && i < points.length - 1) go(i + 1);
      else if (e.key === "ArrowLeft" && i > 0) go(i - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  if (!pt) return null;
  const ui = STATE_UI.find((u) => u.state === (r?.state ?? "a_controler"))!;
  const nObs = counts.obs?.get(pt.id) ?? 0;
  const nPh = counts.photos?.get(pt.id) ?? 0;
  const big = prefs.fieldMode;

  return (
    <div className="grid gap-4">
      <div ref={top} className="scroll-mt-20 rounded-xl border border-line-soft bg-card/70 p-4 md:p-5">
        <div className="flex items-center justify-between gap-3 text-xs text-fg-2">
          <span className="truncate">
            {pt.section.title}
            {(pt.section.uncertain || pt.uncertain) && <span className="ml-2 text-warn">· à confirmer</span>}
          </span>
          <span className="shrink-0 tabular">
            Point {i + 1} / {points.length}
          </span>
        </div>
        <h3 className={cx("font-semibold leading-snug mt-2", big ? "text-2xl" : "text-xl")}>{pt.label}</h3>
        <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
          <span className={cx("inline-flex items-center gap-1.5 rounded-md border px-2 h-7 text-xs font-semibold", r && r.state !== "a_controler" ? ui.active : "border-warn/60 text-[#f0c264]")}>
            <ui.icon className="size-3.5" /> {POINT_STATES[r?.state ?? "a_controler"]}
          </span>
          {!!nObs && <span className="text-xs text-fg-2">{nObs} observation(s)</span>}
          {!!nPh && <span className="text-xs text-fg-2">{nPh} photo(s)</span>}
          {r && r.state !== "a_controler" && (
            <button onClick={() => void setPoint(inspection.id, pt.id, { state: "a_controler" })} className="ml-auto inline-flex items-center gap-1 text-xs text-fg-2 hover:text-fg h-9 px-2 rounded-md">
              <RotateCcw className="size-3.5" /> Remettre à contrôler
            </button>
          )}
        </div>
      </div>

      {remaining === 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-ok/50 bg-ok/10 p-4 text-sm">
          <CheckCircle2 className="size-5 text-[#5fd39b]" />
          Tous les points sont renseignés. Relisez si besoin, puis terminez la fiche.
        </div>
      )}

      <PointDetail key={pt.id} inspection={inspection} equipment={equipment} pointId={pt.id} help={pt.help} point={pt} onObservation={() => onObservation(pt.id)} />

      {/* Espace réservé sous la barre d'action (téléphone et tablette) */}
      <div aria-hidden className="lg:hidden" style={{ height: barH }} />

      {/* Barre d'action : fixée au-dessus du menu sur téléphone, collée en bas de la zone sur ordinateur */}
      <div
        ref={bar}
        className="fixed inset-x-0 z-30 bottom-[calc(4rem+env(safe-area-inset-bottom))] px-3 pt-2 pb-2 bg-bg/95 backdrop-blur border-t border-line-soft lg:sticky lg:bottom-0 lg:px-0 lg:pt-3 lg:border-t-0"
      >
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`État : ${pt.label}`}>
          {STATE_UI.filter((u) => u.state !== "a_controler").map((u) => {
            const on = r?.state === u.state;
            return (
              <button
                key={u.state}
                role="radio"
                aria-checked={on}
                onClick={() => void choose(u.state)}
                className={cx(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 font-semibold transition-colors",
                  big ? "h-[4.25rem] text-base" : "h-14 text-sm",
                  on ? u.active : "border-line bg-card/60 text-fg hover:border-fg-3",
                )}
              >
                <u.icon className={big ? "size-6" : "size-5"} />
                {u.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] gap-2 mt-2">
          <button disabled={i === 0} onClick={() => go(i - 1)} className="flex items-center justify-center gap-1.5 h-11 rounded-lg border border-line text-sm font-medium text-fg-2 hover:text-fg disabled:opacity-40">
            <ArrowLeft className="size-4" /> Précédent
          </button>
          {last ? (
            <button onClick={() => void undo()} aria-label={`Annuler « ${POINT_STATES[last.state]} »`} title={points.find((x) => x.id === last.pointId)?.label} className="flex items-center justify-center gap-1.5 h-11 px-3 rounded-lg bg-card-2 border border-line text-sm font-medium text-fg">
              <Undo2 className="size-4" /> Annuler
            </button>
          ) : (
            <span />
          )}
          <button disabled={i === points.length - 1} onClick={() => go(i + 1)} className="flex items-center justify-center gap-1.5 h-11 rounded-lg border border-line text-sm font-medium text-fg-2 hover:text-fg disabled:opacity-40">
            Suivant <ArrowRight className="size-4" />
          </button>
        </div>
        <p className="hidden lg:block text-[11px] text-fg-3 mt-2 text-center">Clavier : C conforme · A anomalie · N non applicable · ← → naviguer</p>
      </div>
    </div>
  );
}
