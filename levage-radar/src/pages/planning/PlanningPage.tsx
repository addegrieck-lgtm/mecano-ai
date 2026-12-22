import { useMemo, useState, type DragEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, ChevronLeft, ChevronRight, Route, CalendarDays, List, Map as MapIcon, AlertTriangle, Rows3, LayoutGrid } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { MISSION_TYPES, type Appointment, type Company } from "@/db/types";
import { Card, PageHeader, Segmented, EmptyState } from "@/components/ui/surface";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/overlay";
import { AppointmentStatusBadge, DemoBadge } from "@/components/domain/badges";
import { findConflicts, moveTo, endOf } from "@/modules/planning";
import { usePrefs } from "@/app/preferences";
import { addDays, cx, formatDate, isoDate, parseIsoDate, startOfWeek, timeToMin } from "@/lib/util";
import { AppointmentSheet } from "./AppointmentSheet";
import { MapView } from "./MapView";

type View = "jour" | "semaine" | "mois" | "liste" | "carte";
const HOURS = Array.from({ length: 14 }, (_, i) => i + 6); // 06:00 → 19:00
const HOUR_PX = 56;

const dayLabel = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" });
const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export default function PlanningPage() {
  const { prefs } = usePrefs();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const view = (params.get("vue") as View) || (window.matchMedia?.("(max-width: 767px)").matches ? "liste" : "semaine");
  const date = params.get("date") || isoDate();
  const [sheet, setSheet] = useState<{ a?: Appointment; defaults?: Partial<Appointment> } | null>(params.get("nouvelle") ? { defaults: {} } : null);
  const setQ = (k: string, v: string) => setParams((p) => (p.set(k, v), p), { replace: true });

  const data = useLiveQuery(async () => {
    const [appts, companies] = await Promise.all([db.appointments.toArray(), db.companies.toArray()]);
    return { appts: appts.filter((a) => !a.deleted && (prefs.showDemo || !a.demo)), companies: new Map(companies.map((c) => [c.id, c])) };
  }, [prefs.showDemo]);

  const range = useMemo(() => {
    if (view === "jour") return [date];
    if (view === "semaine") {
      const s = startOfWeek(date);
      return Array.from({ length: 7 }, (_, i) => addDays(s, i));
    }
    if (view === "mois") {
      const d = parseIsoDate(date);
      const first = isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
      const s = startOfWeek(first);
      return Array.from({ length: 42 }, (_, i) => addDays(s, i));
    }
    return [];
  }, [view, date]);

  const step = (dir: 1 | -1) => {
    if (view === "jour") setQ("date", addDays(date, dir));
    else if (view === "semaine" || view === "liste" || view === "carte") setQ("date", addDays(date, 7 * dir));
    else {
      const d = parseIsoDate(date);
      setQ("date", isoDate(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    }
  };

  // Déplacement par glisser-déposer : jamais de résolution silencieuse d'un conflit.
  const moveAppt = async (a: Appointment, newDate: string, newStart?: string) => {
    const start = newStart ?? a.start ?? "08:00";
    const patch = moveTo(a, newDate, start);
    if (patch.date === a.date && patch.start === a.start) return;
    const conflicts = findConflicts({ ...a, ...patch }, data?.appts ?? []);
    if (conflicts.length) {
      const names = conflicts.map((c) => `${data?.companies.get(c.companyId ?? "")?.name ?? c.title ?? "Intervention"} (${c.start}–${endOf(c) ?? "?"})`).join(", ");
      if (!(await confirm({ title: "Conflit horaire", message: `Ce déplacement chevauche : ${names}. Confirmer ? Aucun autre rendez-vous ne sera modifié.`, confirmLabel: "Déplacer quand même" }))) return;
    }
    await update<Appointment>("appointments", a.id, { ...patch, status: a.status === "a_planifier" ? "planifiee" : a.status }, { summary: `Intervention déplacée au ${formatDate(newDate)} ${start}` });
    toast(`Déplacée au ${formatDate(newDate)} à ${start}`);
  };

  const onDrop = (e: DragEvent, day: string, hour?: number) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/appointment");
    const a = data?.appts.find((x) => x.id === id);
    if (!a) return;
    let start: string | undefined;
    if (hour !== undefined) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const min = Math.max(0, Math.round(((e.clientY - rect.top) / HOUR_PX) * 4) * 15);
      start = `${String(hour + Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
    }
    void moveAppt(a, day, start);
  };

  const title =
    view === "jour"
      ? longDay.format(parseIsoDate(date))
      : view === "mois"
        ? monthLabel.format(parseIsoDate(date))
        : `Semaine du ${formatDate(startOfWeek(date))}`;

  const unplanned = (data?.appts ?? []).filter((a) => a.status === "a_planifier" || !a.date);
  const allConflicts = useMemo(() => {
    const s = new Set<string>();
    for (const a of data?.appts ?? []) if (findConflicts(a, data!.appts).length) s.add(a.id);
    return s;
  }, [data]);

  return (
    <>
      <PageHeader
        title="Planning"
        actions={
          <>
            <LinkButton to={`/planning/tournee?date=${view === "jour" ? date : isoDate()}`} icon={Route}>
              Tournée
            </LinkButton>
            <Button variant="primary" icon={CalendarPlus} onClick={() => setSheet({ defaults: { date: view === "jour" ? date : undefined } })}>
              Nouvelle intervention
            </Button>
          </>
        }
      />
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-4">
        <div className="flex items-center gap-1.5">
          <IconButton icon={ChevronLeft} label="Précédent" onClick={() => step(-1)} className="border border-line" />
          <Button size="md" onClick={() => setQ("date", isoDate())}>
            Aujourd'hui
          </Button>
          <IconButton icon={ChevronRight} label="Suivant" onClick={() => step(1)} className="border border-line" />
          <h2 className="ml-2 text-base font-semibold first-letter:uppercase">{view === "liste" || view === "carte" ? `À partir du ${formatDate(date)}` : title}</h2>
        </div>
        <div className="lg:ml-auto overflow-x-auto">
          <Segmented<View>
            value={view}
            onChange={(v) => setQ("vue", v)}
            options={[
              { id: "jour", label: "Jour", icon: Rows3 },
              { id: "semaine", label: "Semaine", icon: CalendarDays },
              { id: "mois", label: "Mois", icon: LayoutGrid },
              { id: "liste", label: "Liste", icon: List },
              { id: "carte", label: "Carte", icon: MapIcon },
            ]}
          />
        </div>
      </div>

      {(view === "jour" || view === "semaine") && data && (
        <Card padded={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <div style={{ minWidth: view === "semaine" ? 820 : undefined }}>
              <div className="grid border-b border-line-soft" style={{ gridTemplateColumns: `56px repeat(${range.length}, 1fr)` }}>
                <div />
                {range.map((d) => (
                  <button key={d} onClick={() => setParams({ vue: "jour", date: d })} className={cx("py-2.5 text-xs font-medium text-center capitalize border-l border-line-soft", d === isoDate() ? "text-accent" : "text-fg-2")}>
                    {dayLabel.format(parseIsoDate(d))}
                  </button>
                ))}
              </div>
              <div className="grid relative" style={{ gridTemplateColumns: `56px repeat(${range.length}, 1fr)` }}>
                <div>
                  {HOURS.map((h) => (
                    <div key={h} style={{ height: HOUR_PX }} className="text-[11px] text-fg-3 text-right pr-2 -translate-y-2 tabular">
                      {h}:00
                    </div>
                  ))}
                </div>
                {range.map((d) => {
                  const dayAppts = data.appts.filter((a) => a.date === d && a.status !== "a_planifier");
                  return (
                    <div key={d} className="relative border-l border-line-soft">
                      {HOURS.map((h) => (
                        <div
                          key={h}
                          style={{ height: HOUR_PX }}
                          className="border-t border-line-soft/60"
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => onDrop(e, d, h)}
                          onDoubleClick={() => setSheet({ defaults: { date: d, start: `${String(h).padStart(2, "0")}:00` } })}
                        />
                      ))}
                      {dayAppts.map((a) => (
                        <ApptBlock key={a.id} a={a} company={data.companies.get(a.companyId ?? "")} conflict={allConflicts.has(a.id)} onOpen={() => nav(`/planning/intervention/${a.id}`)} />
                      ))}
                      {dayAppts.filter((a) => !a.start).length > 0 && <div className="absolute top-1 left-1 right-1 text-[10px] text-fg-3">+ sans heure</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <p className="px-4 py-2 text-[11px] text-fg-3 border-t border-line-soft">Glissez une intervention pour la déplacer · double-cliquez un créneau pour planifier.</p>
        </Card>
      )}

      {view === "mois" && data && (
        <Card padded={false} className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line-soft">
            {["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d) => (
              <div key={d} className="py-2 text-center text-xs text-fg-3">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {range.map((d) => {
              const inMonth = parseIsoDate(d).getMonth() === parseIsoDate(date).getMonth();
              const list = data.appts.filter((a) => a.date === d && a.status !== "a_planifier").sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
              return (
                <div key={d} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, d)} className={cx("min-h-16 md:min-h-28 border-b border-r border-line-soft p-1.5", !inMonth && "bg-bg-2/60")}>
                  <button onClick={() => setParams({ vue: "jour", date: d })} className={cx("text-xs tabular mb-1", d === isoDate() ? "text-accent font-bold" : inMonth ? "text-fg-2" : "text-fg-3")}>
                    {parseIsoDate(d).getDate()}
                  </button>
                  {list.length > 0 && (
                    // Mobile : pastilles (une par intervention) ; le détail s'ouvre dans la vue jour.
                    <button onClick={() => setParams({ vue: "jour", date: d })} aria-label={`${list.length} intervention(s) le ${formatDate(d)}`} className="md:hidden flex flex-wrap gap-1 pt-0.5">
                      {list.slice(0, 6).map((a) => (
                        <span key={a.id} className={cx("size-2 rounded-full", allConflicts.has(a.id) ? "bg-warn" : "bg-accent")} />
                      ))}
                      {list.length > 6 && <span className="text-[10px] leading-none text-fg-3">+{list.length - 6}</span>}
                    </button>
                  )}
                  <div className="hidden md:grid gap-1">
                    {list.slice(0, 3).map((a) => (
                      <Link
                        key={a.id}
                        to={`/planning/intervention/${a.id}`}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/appointment", a.id)}
                        className={cx("block truncate rounded px-1.5 py-0.5 text-[11px] bg-card-2 hover:bg-line", allConflicts.has(a.id) && "ring-1 ring-warn")}
                      >
                        <span className="tabular text-fg-3">{a.start}</span> {data.companies.get(a.companyId ?? "")?.name ?? a.title}
                      </Link>
                    ))}
                    {list.length > 3 && <span className="text-[10px] text-fg-3 px-1">+{list.length - 3}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {view === "liste" && data && <ListView appts={data.appts} companies={data.companies} from={date} conflicts={allConflicts} />}
      {view === "carte" && data && <MapView appts={data.appts.filter((a) => a.date && a.date >= startOfWeek(date) && a.date <= addDays(startOfWeek(date), 6))} companies={data.companies} />}

      {unplanned.length > 0 && view !== "liste" && (
        <Card className="mt-5">
          <h3 className="text-sm font-semibold mb-3">À planifier ({unplanned.length})</h3>
          <div className="flex flex-wrap gap-2">
            {unplanned.map((a) => (
              <Link key={a.id} to={`/planning/intervention/${a.id}`} draggable onDragStart={(e) => e.dataTransfer.setData("text/appointment", a.id)} className="rounded-lg border border-dashed border-line px-3 py-2 text-sm hover:border-accent/60">
                {data?.companies.get(a.companyId ?? "")?.name ?? a.title} <span className="text-fg-3 text-xs">· {MISSION_TYPES[a.missionType]}</span>
              </Link>
            ))}
          </div>
          <p className="text-[11px] text-fg-3 mt-2">Glissez-les sur un jour du calendrier pour les planifier.</p>
        </Card>
      )}
      <AppointmentSheet open={!!sheet} onClose={() => setSheet(null)} appointment={sheet?.a} defaults={sheet?.defaults} />
    </>
  );
}

function ApptBlock({ a, company, conflict, onOpen }: { a: Appointment; company?: Company; conflict: boolean; onOpen: () => void }) {
  if (!a.start) return null;
  const startMin = timeToMin(a.start) - HOURS[0] * 60;
  const end = endOf(a);
  const dur = end ? Math.max(30, timeToMin(end) - timeToMin(a.start)) : 60;
  const done = a.status === "terminee";
  const off = a.status === "annulee" || a.status === "reportee";
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/appointment", a.id)}
      onClick={onOpen}
      style={{ top: (startMin / 60) * HOUR_PX, height: (dur / 60) * HOUR_PX - 3 }}
      className={cx(
        "absolute left-1 right-1 rounded-lg border-l-[3px] px-2 py-1 text-left overflow-hidden text-[11px] leading-tight shadow-sm cursor-grab active:cursor-grabbing",
        off ? "bg-card/60 border-fg-3 text-fg-3 line-through" : done ? "bg-ok/15 border-ok" : a.status === "en_cours" || a.status === "sur_place" ? "bg-accent/25 border-accent" : "bg-card-2 border-accent/70",
        conflict && !off && "ring-1 ring-warn",
      )}
      title={`${a.start}–${end ?? "?"} ${company?.name ?? a.title ?? ""}`}
    >
      <span className="block font-semibold truncate">
        {conflict && !off && <AlertTriangle className="inline size-3 text-warn mr-0.5" />}
        {company?.name ?? a.title ?? "Intervention"}
      </span>
      <span className="block text-fg-2 tabular">
        {a.start}–{end ?? "?"} · {a.missionType}
      </span>
      {dur >= 75 && <span className="block text-fg-3 truncate">{a.address}</span>}
    </button>
  );
}

function ListView({ appts, companies, from, conflicts }: { appts: Appointment[]; companies: Map<string, Company>; from: string; conflicts: Set<string> }) {
  const rows = appts
    .filter((a) => !a.date || a.date >= from)
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.start ?? "").localeCompare(b.start ?? ""));
  if (!rows.length)
    return (
      <Card>
        <EmptyState icon={CalendarDays} title="Aucune intervention à venir" />
      </Card>
    );
  const groups = new Map<string, Appointment[]>();
  for (const a of rows) groups.set(a.date ?? "", [...(groups.get(a.date ?? "") ?? []), a]);
  return (
    <div className="grid gap-4">
      {[...groups.entries()].map(([d, list]) => (
        <section key={d}>
          <h3 className={cx("text-xs font-semibold uppercase tracking-wide mb-2", d === isoDate() ? "text-accent" : "text-fg-3")}>{d ? longDay.format(parseIsoDate(d)) : "À planifier"}</h3>
          <Card padded={false}>
            <ul className="divide-y divide-line-soft">
              {list.map((a) => (
                <li key={a.id}>
                  <Link to={`/planning/intervention/${a.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-card/60">
                    <span className="w-14 shrink-0 tabular">
                      <span className="block text-sm font-semibold">{a.start ?? "—"}</span>
                      <span className="block text-[11px] text-fg-3">{endOf(a) ?? ""}</span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 text-sm font-medium min-w-0">
                        <span className="truncate">{companies.get(a.companyId ?? "")?.name ?? a.title ?? "Intervention"}</span> {a.demo && <DemoBadge />}
                        {conflicts.has(a.id) && <AlertTriangle className="size-3.5 text-warn shrink-0" aria-label="Conflit horaire" />}
                      </span>
                      <span className="block text-xs text-fg-3 truncate">
                        {MISSION_TYPES[a.missionType]} · {a.address || "Adresse à compléter"}
                      </span>
                    </span>
                    <AppointmentStatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}
