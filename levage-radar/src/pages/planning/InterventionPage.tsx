import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, MapPinCheck, Play, Pause, RotateCcw, Square, ClipboardList, Plus, Pencil, Phone, CalendarX2, CalendarClock, Trash2, MoreHorizontal, LocateFixed, CheckCircle2, User } from "lucide-react";
import { db } from "@/db/db";
import { remove, update } from "@/db/repo";
import { APPOINTMENT_STATUSES, MISSION_TYPES, type Appointment, type AppointmentStatus } from "@/db/types";
import { Card, CardHeader, EmptyState, KeyValue, PageHeader } from "@/components/ui/surface";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { Menu, MenuItem, useConfirm, useToast } from "@/components/ui/overlay";
import { AppointmentStatusBadge, DemoBadge, MissionStatusBadge } from "@/components/domain/badges";
import { NavigateButton } from "@/components/domain/NavigateButton";
import { finishAppointment, markArrived, missionFromAppointment, pauseInspection, resumeInspection, setAppointmentStatus, startInspection, appointmentAddress } from "@/services/actions";
import { devicePosition } from "@/services/geo";
import { endOf, findConflicts } from "@/modules/planning";
import { usePrefs } from "@/app/preferences";
import { formatDate, formatDuration, formatTime, formatLongDate } from "@/lib/util";
import { AppointmentSheet } from "./AppointmentSheet";

/** Fiche d'intervention : navigation, arrivée, temps réels, accès ou création de la mission. */
export default function InterventionPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { prefs } = usePrefs();
  const [editing, setEditing] = useState(false);
  const a = useLiveQuery(() => db.appointments.get(id), [id]);
  const company = useLiveQuery(() => (a?.companyId ? db.companies.get(a.companyId) : undefined), [a?.companyId]);
  const site = useLiveQuery(() => (a?.siteId ? db.sites.get(a.siteId) : undefined), [a?.siteId]);
  const mission = useLiveQuery(() => (a?.missionId ? db.missions.get(a.missionId) : undefined), [a?.missionId]);
  const address = useLiveQuery(() => (a ? appointmentAddress(a) : ""), [a?.updatedAt, site?.updatedAt], "");
  const conflicts = useLiveQuery(async () => (a ? findConflicts(a, await db.appointments.toArray()) : []), [a?.updatedAt], []);
  const planned = useLiveQuery(async () => (a?.plannedEquipmentIds?.length ? (await db.equipment.bulkGet(a.plannedEquipmentIds)).filter(Boolean) : []), [a?.plannedEquipmentIds?.join()], []);

  if (a === undefined) return null;
  if (!a || a.deleted)
    return (
      <EmptyState icon={CalendarClock} title="Intervention introuvable" action={<LinkButton to="/planning">Planning</LinkButton>}>
        Elle a peut-être été supprimée.
      </EmptyState>
    );

  const name = company?.name ?? a.title ?? "Intervention";
  const paused = a.log.pauses.length > 0 && !a.log.pauses[a.log.pauses.length - 1].to;
  const pauseMin = a.log.pauses.reduce((s, p) => s + ((p.to ? new Date(p.to).getTime() : Date.now()) - new Date(p.from).getTime()) / 60000, 0);
  const workedMin = a.log.startedAt ? ((a.log.finishedAt ? new Date(a.log.finishedAt).getTime() : Date.now()) - new Date(a.log.startedAt).getTime()) / 60000 - pauseMin : 0;
  const active = !["terminee", "annulee", "reportee"].includes(a.status);

  const toMission = async () => {
    try {
      const m = await missionFromAppointment(a, prefs.inspectorName || undefined);
      if (!a.missionId) toast(`Mission ${m.ref} créée à partir de l'intervention`);
      nav(`/missions/${m.id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const arrived = async () => {
    await markArrived(a);
    toast("Arrivée enregistrée à " + formatTime(new Date().toISOString()));
  };

  const recordPosition = async () => {
    try {
      const g = await devicePosition();
      await update<Appointment>("appointments", a.id, { notes: `${a.notes ? a.notes + "\n" : ""}Position relevée à ${formatTime(g.at)} : ${g.lat.toFixed(5)}, ${g.lon.toFixed(5)} (${g.label})` }, { summary: "Position de l'appareil enregistrée" });
      toast("Position enregistrée dans les notes");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const status = async (s: AppointmentStatus) => {
    await setAppointmentStatus(a, s);
    toast(`Intervention : ${APPOINTMENT_STATUSES[s]}`);
  };

  return (
    <>
      <PageHeader
        back={
          <Link to="/planning" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> Planning
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {name} {a.demo && <DemoBadge />}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="first-letter:uppercase">{a.date ? formatLongDate(a.date) : "À planifier"}</span>
            {a.start && (
              <span className="tabular">
                {a.start}–{endOf(a) ?? "?"}
              </span>
            )}
            <span>{MISSION_TYPES[a.missionType]}</span>
            <AppointmentStatusBadge status={a.status} />
          </span>
        }
        actions={
          <>
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              Modifier
            </Button>
            <Menu trigger={({ toggle }) => <IconButton icon={MoreHorizontal} label="Plus d'actions" onClick={toggle} className="border border-line" />}>
              {(close) => (
                <>
                  {a.status !== "confirmee" && active && (
                    <MenuItem icon={CheckCircle2} onClick={() => (close(), void status("confirmee"))}>
                      Marquer confirmée
                    </MenuItem>
                  )}
                  <MenuItem icon={CalendarClock} onClick={() => (close(), void status("reportee"))}>
                    Reporter
                  </MenuItem>
                  <MenuItem icon={CalendarX2} onClick={() => (close(), void status("annulee"))}>
                    Annuler l'intervention
                  </MenuItem>
                  {!active && (
                    <MenuItem icon={RotateCcw} onClick={() => (close(), void status("planifiee"))}>
                      Replanifier
                    </MenuItem>
                  )}
                  <MenuItem
                    icon={Trash2}
                    danger
                    onClick={async () => {
                      close();
                      if (await confirm({ title: "Supprimer cette intervention ?", message: "La mission éventuellement créée est conservée.", confirmLabel: "Supprimer", danger: true })) {
                        await remove("appointments", a.id, `Intervention supprimée : ${name}`);
                        nav("/planning");
                      }
                    }}
                  >
                    Supprimer
                  </MenuItem>
                </>
              )}
            </Menu>
          </>
        }
      />

      {conflicts && conflicts.length > 0 && active && <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm text-[#f0c264]">Conflit horaire avec {conflicts.length} autre(s) intervention(s). Rien n'a été déplacé automatiquement.</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start min-w-0">
          {/* Actions principales, grandes et accessibles d'une main */}
          <Card>
            <div className="grid gap-3">
              {active && <NavigateButton address={address ?? ""} appointment={a} full />}
              {active && ["planifiee", "confirmee", "en_deplacement", "a_planifier"].includes(a.status) && (
                <Button size="lg" variant="ok" icon={MapPinCheck} onClick={arrived} className="w-full">
                  JE SUIS ARRIVÉ
                </Button>
              )}
              {a.status === "sur_place" && (
                <Button size="lg" variant="primary" icon={Play} onClick={() => startInspection(a)} className="w-full">
                  Démarrer l'inspection
                </Button>
              )}
              {a.status === "en_cours" && (
                <div className="grid grid-cols-2 gap-3">
                  {paused ? (
                    <Button size="lg" variant="primary" icon={RotateCcw} onClick={() => resumeInspection(a)}>
                      Reprendre
                    </Button>
                  ) : (
                    <Button size="lg" icon={Pause} onClick={() => pauseInspection(a)}>
                      Pause
                    </Button>
                  )}
                  <Button
                    size="lg"
                    variant="ok"
                    icon={Square}
                    onClick={async () => {
                      if (await confirm({ title: "Terminer l'intervention ?", message: "L'heure de fin réelle sera enregistrée. La mission reste à finaliser séparément.", confirmLabel: "Terminer" })) await finishAppointment(a);
                    }}
                  >
                    Terminer
                  </Button>
                </div>
              )}
              {mission ? (
                <Button size="lg" variant={a.status === "sur_place" || a.status === "en_cours" ? "primary" : "secondary"} icon={ClipboardList} onClick={() => nav(`/missions/${mission.id}`)} className="w-full">
                  ACCÉDER À MA MISSION
                </Button>
              ) : (
                <Button size="lg" variant={a.status === "sur_place" || a.status === "en_cours" ? "primary" : "secondary"} icon={Plus} onClick={toMission} className="w-full" disabled={!a.companyId}>
                  CRÉER LA MISSION À PARTIR DE CETTE INTERVENTION
                </Button>
              )}
              {!a.companyId && !mission && <p className="text-xs text-fg-3">Associez d'abord une entreprise à l'intervention pour créer la mission.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Lieu" />
            <p className="text-sm font-medium">{site?.name ?? name}</p>
            <p className="text-sm text-fg-2">{address || "Adresse à compléter"}</p>
            {site?.access && <p className="text-xs text-fg-3 mt-2">Accès : {site.access}</p>}
            <div className="flex flex-wrap gap-3 mt-3 text-sm">
              {(a.contact || site?.contact) && (
                <span className="inline-flex items-center gap-1.5 text-fg-2">
                  <User className="size-4" />
                  {a.contact || site?.contact}
                </span>
              )}
              {(a.phone || site?.phone) && (
                <a href={`tel:${a.phone || site?.phone}`} className="inline-flex items-center gap-1.5 text-accent">
                  <Phone className="size-4" />
                  {a.phone || site?.phone}
                </a>
              )}
            </div>
          </Card>

          {(planned?.length || a.plannedEquipment || a.notes) && (
            <Card>
              <CardHeader title="Préparation" />
              {planned && planned.length > 0 && (
                <ul className="grid gap-1 mb-3">
                  {planned.map((e) => (
                    <li key={e!.id} className="text-sm">
                      · {e!.label}
                    </li>
                  ))}
                </ul>
              )}
              {a.plannedEquipment && <p className="text-sm text-fg-2">{a.plannedEquipment}</p>}
              {a.notes && <p className="text-sm text-fg-2 whitespace-pre-wrap mt-2">{a.notes}</p>}
            </Card>
          )}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start">
          <Card>
            <CardHeader title="Temps réels" subtitle="Heures enregistrées par vos actions" />
            <KeyValue
              items={[
                ["Prévu", a.date ? `${formatDate(a.date)} ${a.start ?? ""}${a.start ? `–${endOf(a) ?? "?"}` : ""}` : "—"],
                ["Départ", formatTime(a.log.departedAt)],
                ["Arrivée", formatTime(a.log.arrivedAt)],
                ["Début", formatTime(a.log.startedAt)],
                ["Pauses", a.log.pauses.length ? `${a.log.pauses.length} · ${formatDuration(Math.round(pauseMin))}${paused ? " (en cours)" : ""}` : "—"],
                ["Fin", formatTime(a.log.finishedAt)],
                ["Durée effective", a.log.startedAt ? formatDuration(Math.max(0, Math.round(workedMin))) : "—"],
              ]}
            />
            <Button size="sm" variant="ghost" icon={LocateFixed} className="mt-3" onClick={recordPosition}>
              Enregistrer ma position (facultatif)
            </Button>
          </Card>
          {mission && (
            <Card>
              <CardHeader title="Mission liée" />
              <Link to={`/missions/${mission.id}`} className="flex items-center justify-between gap-2 text-sm hover:text-accent">
                <span>{mission.ref}</span>
                <MissionStatusBadge status={mission.status} />
              </Link>
            </Card>
          )}
        </div>
      </div>
      <AppointmentSheet open={editing} onClose={() => setEditing(false)} appointment={a} />
    </>
  );
}
