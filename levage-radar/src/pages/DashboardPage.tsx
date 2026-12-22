import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, CalendarPlus, ClipboardList, CalendarClock, AlertTriangle, Building2, Cog, FileClock, ChevronRight, Search, Bell } from "lucide-react";
import { db } from "@/db/db";
import { MISSION_TYPES, FAMILIES, type MissionStatus } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui/surface";
import { Button, LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { DemoBadge } from "@/components/domain/badges";
import { MissionTable } from "@/components/domain/MissionTable";
import { usePrefs } from "@/app/preferences";
import { computeAlerts } from "@/modules/alerts";
import { cx, formatDate, formatDateTime, formatLongDate, isoDate, matches } from "@/lib/util";
import { NewMissionSheet } from "./missions/NewMissionSheet";
import { AppointmentSheet } from "./planning/AppointmentSheet";

function greeting(name: string) {
  const h = new Date().getHours();
  const hello = h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
  return name ? `${hello}, ${name.split(" ")[0]}` : hello;
}

export default function DashboardPage() {
  const { prefs } = usePrefs();
  const nav = useNavigate();
  const [newMission, setNewMission] = useState(false);
  const [newAppt, setNewAppt] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<MissionStatus | "actives">("actives");
  const today = isoDate();

  const data = useLiveQuery(async () => {
    const [missions, inspections, companies, equipment, appointments] = await Promise.all([db.missions.toArray(), db.inspections.toArray(), db.companies.toArray(), db.equipment.toArray(), db.appointments.toArray()]);
    const hide = <T extends { deleted?: boolean; demo?: boolean }>(r: T[]) => r.filter((x) => !x.deleted && (prefs.showDemo || !x.demo));
    return { missions: hide(missions), inspections: hide(inspections), companies: hide(companies), equipment: hide(equipment), appointments: hide(appointments) };
  }, [prefs.showDemo]);

  const derived = useMemo(() => {
    if (!data) return null;
    const company = new Map(data.companies.map((c) => [c.id, c]));
    const inspByMission = new Map<string, typeof data.inspections>();
    for (const i of data.inspections) inspByMission.set(i.missionId, [...(inspByMission.get(i.missionId) ?? []), i]);
    const active = data.missions.filter((m) => m.status === "en_cours" || m.status === "preparation" || m.status === "suspendue");
    const toFinish = data.missions.filter((m) => (m.status === "en_cours" || m.status === "suspendue") && m.date <= today);
    const todayAppts = data.appointments.filter((a) => a.date === today && a.status !== "annulee").sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
    const alerts = computeAlerts(data.appointments, data.missions, company, new Date(), prefs.reminderMinutes);
    const recentCompanies = [...data.companies].filter((c) => c.lastViewedAt).sort((a, b) => b.lastViewedAt!.localeCompare(a.lastViewedAt!)).slice(0, 5);
    const recentEquipment = [...data.equipment].filter((e) => e.lastInspectedAt).sort((a, b) => b.lastInspectedAt!.localeCompare(a.lastInspectedAt!)).slice(0, 5);
    const recentFiles = [...data.missions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
    return { company, inspByMission, active, toFinish, todayAppts, alerts, recentCompanies, recentEquipment, recentFiles };
  }, [data, today, prefs.reminderMinutes]);

  if (!data || !derived) return null;

  const rows = data.missions
    .filter((m) => (status === "actives" ? ["preparation", "en_cours", "suspendue"].includes(m.status) : m.status === status))
    .filter((m) => matches([m.ref, derived.company.get(m.companyId)?.name, MISSION_TYPES[m.type]], q));

  return (
    <>
      <PageHeader
        title={greeting(prefs.inspectorName)}
        subtitle={<span className="first-letter:uppercase inline-block">{formatLongDate(today)}</span>}
        actions={
          <>
            <Button variant="secondary" icon={CalendarPlus} onClick={() => setNewAppt(true)}>
              Nouvelle intervention
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setNewMission(true)}>
              Nouvelle mission
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat label="Missions en cours" value={derived.active.length} icon={ClipboardList} tone="accent" />
        <Stat label="Interventions du jour" value={derived.todayAppts.length} icon={CalendarClock} />
        <Stat label="Missions à finaliser" value={derived.toFinish.length} icon={FileClock} tone={derived.toFinish.length ? "warn" : undefined} />
        <Stat label="Alertes" value={derived.alerts.length} icon={Bell} tone={derived.alerts.some((a) => a.level === "urgent") ? "danger" : undefined} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 min-w-0">
          {/* Journée */}
          <Card>
            <CardHeader title="Aujourd'hui" icon={CalendarClock} actions={<LinkButton to="/planning" size="sm" variant="ghost">Planning <ChevronRight className="size-4" /></LinkButton>} />
            {derived.todayAppts.length === 0 ? (
              <p className="text-sm text-fg-3">Aucune intervention prévue aujourd'hui.</p>
            ) : (
              <ul className="divide-y divide-line-soft -my-2">
                {derived.todayAppts.map((a) => (
                  <li key={a.id}>
                    <Link to={`/planning/intervention/${a.id}`} className="flex items-center gap-4 py-3 group">
                      <span className="w-14 shrink-0 text-sm font-semibold tabular text-fg">{a.start ?? "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium truncate">{derived.company.get(a.companyId ?? "")?.name ?? a.title ?? "Intervention"}</span>
                        <span className="block text-xs text-fg-3 truncate">{a.address || "Adresse à compléter"}</span>
                      </span>
                      <span className="hidden sm:block text-xs text-fg-2">{MISSION_TYPES[a.missionType]}</span>
                      <ChevronRight className="size-4 text-fg-3 group-hover:text-fg" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Missions en cours */}
          <Card padded={false}>
            <div className="p-4 md:p-5 pb-0 md:pb-0">
              <CardHeader title="Missions" icon={ClipboardList} actions={<LinkButton to="/missions" size="sm" variant="ghost">Toutes <ChevronRight className="size-4" /></LinkButton>} />
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer par entreprise, référence, type…" className="[&_input]:pl-9" aria-label="Filtrer les missions" />
                </div>
                <Select value={status} onChange={(e) => setStatus(e.target.value as MissionStatus | "actives")} aria-label="Statut" className="sm:w-48">
                  <option value="actives">Actives</option>
                  <option value="preparation">En préparation</option>
                  <option value="en_cours">En cours</option>
                  <option value="suspendue">Suspendues</option>
                  <option value="terminee">Terminées</option>
                  <option value="archivee">Archivées</option>
                </Select>
              </div>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={ClipboardList} title="Aucune mission" action={<Button variant="primary" icon={Plus} onClick={() => setNewMission(true)}>Nouvelle mission</Button>}>
                {q ? "Aucune mission ne correspond au filtre." : "Créez votre première mission ou générez-la depuis une intervention du planning."}
              </EmptyState>
            ) : (
              <MissionTable compact rows={rows} company={derived.company} inspByMission={derived.inspByMission} onOpen={(id) => nav(`/missions/${id}`)} />
            )}
          </Card>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start">
          <Card>
            <CardHeader title="Alertes" icon={AlertTriangle} />
            {derived.alerts.length === 0 ? (
              <p className="text-sm text-fg-3">Rien à signaler.</p>
            ) : (
              <ul className="grid gap-2">
                {derived.alerts.slice(0, 8).map((a) => (
                  <li key={a.key}>
                    <Link to={a.to} className="flex gap-3 rounded-lg p-2.5 -mx-2.5 hover:bg-card">
                      <span className={cx("mt-1.5 size-2 rounded-full shrink-0", a.level === "urgent" ? "bg-danger" : a.level === "attention" ? "bg-warn" : "bg-info")} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{a.title}</span>
                        <span className="block text-xs text-fg-2 truncate">{a.detail}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <RecentList title="Dernières entreprises consultées" icon={Building2} items={derived.recentCompanies.map((c) => ({ id: c.id, to: `/entreprises/${c.id}`, title: c.name, sub: formatDateTime(c.lastViewedAt), demo: c.demo }))} empty="Les entreprises consultées apparaîtront ici." />
          <RecentList title="Derniers équipements inspectés" icon={Cog} items={derived.recentEquipment.map((e) => ({ id: e.id, to: `/equipements/${e.id}`, title: e.label, sub: `${FAMILIES[e.family]} · ${formatDate(e.lastInspectedAt)}`, demo: e.demo }))} empty="Aucun équipement inspecté pour l'instant." />
          <RecentList title="Dossiers récemment modifiés" icon={FileClock} items={derived.recentFiles.map((m) => ({ id: m.id, to: `/missions/${m.id}`, title: `${m.ref} · ${derived.company.get(m.companyId)?.name ?? ""}`, sub: formatDateTime(m.updatedAt), demo: m.demo }))} empty="Aucun dossier." />
        </div>
      </div>

      <NewMissionSheet open={newMission} onClose={() => setNewMission(false)} />
      <AppointmentSheet open={newAppt} onClose={() => setNewAppt(false)} />
    </>
  );
}

function RecentList({ title, icon, items, empty }: { title: string; icon: typeof Cog; items: { id: string; to: string; title: string; sub: string; demo?: boolean }[]; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} icon={icon} />
      {items.length === 0 ? (
        <p className="text-sm text-fg-3">{empty}</p>
      ) : (
        <ul className="grid gap-0.5 -mx-2.5">
          {items.map((i) => (
            <li key={i.id}>
              <Link to={i.to} className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-card">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm min-w-0">
                    <span className="truncate">{i.title}</span> {i.demo && <DemoBadge />}
                  </span>
                  <span className="block text-xs text-fg-3 truncate">{i.sub}</span>
                </span>
                <ChevronRight className="size-4 text-fg-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
