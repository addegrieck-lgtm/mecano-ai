import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, ClipboardList, Search } from "lucide-react";
import { db } from "@/db/db";
import { MISSION_TYPES, MISSION_STATUSES, type MissionStatus, type MissionType } from "@/db/types";
import { Card, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { MissionTable } from "@/components/domain/MissionTable";
import { usePrefs } from "@/app/preferences";
import { matches } from "@/lib/util";
import { NewMissionSheet } from "./NewMissionSheet";

export default function MissionsPage() {
  const { prefs } = usePrefs();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<MissionStatus | "toutes" | "actives">("actives");
  const [type, setType] = useState<MissionType | "tous">("tous");
  const [open, setOpen] = useState(false);

  const data = useLiveQuery(async () => {
    const [missions, inspections, companies, sites] = await Promise.all([db.missions.toArray(), db.inspections.toArray(), db.companies.toArray(), db.sites.toArray()]);
    return { missions: missions.filter((m) => !m.deleted && (prefs.showDemo || !m.demo)), inspections: inspections.filter((i) => !i.deleted), companies, sites };
  }, [prefs.showDemo]);

  const view = useMemo(() => {
    if (!data) return null;
    const company = new Map(data.companies.map((c) => [c.id, c]));
    const site = new Map(data.sites.map((s) => [s.id, s]));
    const inspByMission = new Map<string, typeof data.inspections>();
    for (const i of data.inspections) inspByMission.set(i.missionId, [...(inspByMission.get(i.missionId) ?? []), i]);
    const rows = data.missions
      .filter((m) => (status === "toutes" ? true : status === "actives" ? ["preparation", "en_cours", "suspendue"].includes(m.status) : m.status === status))
      .filter((m) => type === "tous" || m.type === type)
      .filter((m) => matches([m.ref, company.get(m.companyId)?.name, site.get(m.siteId ?? "")?.name, site.get(m.siteId ?? "")?.city, MISSION_TYPES[m.type], m.notes, m.inspector], q))
      .sort((a, b) => b.date.localeCompare(a.date));
    return { rows, company, inspByMission };
  }, [data, q, status, type]);

  return (
    <>
      <PageHeader title="Missions" subtitle="Entreprise › établissement › mission › équipements › fiches individuelles" actions={<Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Nouvelle mission</Button>} />
      <Card padded={false}>
        <div className="flex flex-col md:flex-row gap-2 p-4 md:p-5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher : entreprise, ville, référence, notes…" className="[&_input]:pl-9" aria-label="Rechercher" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Statut" className="md:w-48">
            <option value="actives">Actives</option>
            <option value="toutes">Toutes</option>
            {Object.entries(MISSION_STATUSES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Type" className="md:w-60">
            <option value="tous">Tous les types</option>
            {Object.entries(MISSION_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        {view && view.rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Aucune mission" action={<Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Nouvelle mission</Button>}>
            {q || status !== "actives" || type !== "tous" ? "Aucune mission ne correspond aux filtres." : "Aucune mission active."}
          </EmptyState>
        ) : (
          view && <MissionTable rows={view.rows} company={view.company} inspByMission={view.inspByMission} onOpen={(id) => nav(`/missions/${id}`)} />
        )}
      </Card>
      <NewMissionSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
