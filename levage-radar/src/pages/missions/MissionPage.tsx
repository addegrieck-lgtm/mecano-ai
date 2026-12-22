import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Plus, Play, Pause, CheckCheck, Archive, Copy, Trash2, MoreHorizontal, Download, CalendarClock, ChevronRight, ClipboardCheck, RotateCcw, Cog, MapPin, Phone } from "lucide-react";
import { db } from "@/db/db";
import { remove, update } from "@/db/repo";
import { FAMILIES, MISSION_TYPES, type Mission, type MissionStatus, type MissionType } from "@/db/types";
import { Badge, Card, CardHeader, EmptyState, KeyValue, PageHeader, ProgressBar } from "@/components/ui/surface";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { AutoField, Input } from "@/components/ui/field";
import { Menu, MenuItem, Sheet, useConfirm, useToast } from "@/components/ui/overlay";
import { DemoBadge, InspectionStatusBadge, MissionStatusBadge } from "@/components/domain/badges";
import { CompanySitePicker, MissionTypeSelect } from "@/components/domain/pickers";
import { NavigateButton } from "@/components/domain/NavigateButton";
import { FindingsList, useMissionFindings } from "@/components/domain/AntiOubli";
import { inspectionProgress, missionProgress } from "@/modules/inspection";
import { duplicateMission, setMissionStatus } from "@/services/actions";
import { exportMission } from "@/services/export";
import { formatDate, formatDateTime, siteAddress } from "@/lib/util";
import { AddEquipmentSheet } from "./AddEquipmentSheet";

export default function MissionPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);

  const mission = useLiveQuery(() => db.missions.get(id), [id]);
  const company = useLiveQuery(() => (mission ? db.companies.get(mission.companyId) : undefined), [mission?.companyId]);
  const site = useLiveQuery(() => (mission?.siteId ? db.sites.get(mission.siteId) : undefined), [mission?.siteId]);
  const appointment = useLiveQuery(async () => (mission ? ((mission.appointmentId ? await db.appointments.get(mission.appointmentId) : undefined) ?? (await db.appointments.where("missionId").equals(mission.id).first())) : undefined), [mission?.id, mission?.appointmentId]);
  const inspections = useLiveQuery(async () => (await db.inspections.where("missionId").equals(id).toArray()).filter((i) => !i.deleted).sort((a, b) => a.order - b.order), [id]);
  const equipment = useLiveQuery(async () => new Map((await db.equipment.bulkGet(inspections?.map((i) => i.equipmentId) ?? [])).filter(Boolean).map((e) => [e!.id, e!])), [inspections]);
  const findings = useMissionFindings(id);

  useEffect(() => {
    if (mission && !mission.deleted) void db.missions.update(mission.id, { lastOpenedAt: new Date().toISOString() });
  }, [mission?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (mission === undefined) return null;
  if (!mission || mission.deleted)
    return (
      <EmptyState icon={ClipboardCheck} title="Mission introuvable" action={<LinkButton to="/missions">Retour aux missions</LinkButton>}>
        Elle a peut-être été supprimée.
      </EmptyState>
    );

  const progress = missionProgress(inspections ?? []);
  const address = siteAddress(site) || appointment?.address || company?.address || "";
  const resume = mission.lastInspectionId && inspections?.find((i) => i.id === mission.lastInspectionId);
  const status = async (s: MissionStatus) => {
    await setMissionStatus(mission, s);
    toast(`Mission : ${s === "en_cours" ? "en cours" : s === "suspendue" ? "suspendue" : s === "archivee" ? "archivée" : s === "terminee" ? "terminée" : "en préparation"}`);
  };

  const del = async () => {
    if (await confirm({ title: `Supprimer la mission ${mission.ref} ?`, message: "Ses fiches restent dans l'historique des équipements mais la mission n'apparaîtra plus. Action réversible depuis l'Historique.", confirmLabel: "Supprimer", danger: true })) {
      await remove("missions", mission.id, `Mission ${mission.ref} supprimée`);
      nav("/missions");
    }
  };

  return (
    <>
      <PageHeader
        back={
          <Link to="/missions" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> Missions
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {company?.name ?? "Mission"} {mission.demo && <DemoBadge />}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="tabular">{mission.ref}</span>
            <span>{mission.type === "AUTRE" && mission.typeOther ? mission.typeOther : MISSION_TYPES[mission.type]}</span>
            <span>{formatDate(mission.date)}</span>
            <MissionStatusBadge status={mission.status} />
          </span>
        }
        actions={
          <>
            {(mission.status === "preparation" || mission.status === "suspendue") && (
              <Button variant="primary" icon={mission.status === "suspendue" ? RotateCcw : Play} onClick={() => status("en_cours")}>
                {mission.status === "suspendue" ? "Reprendre" : "Démarrer"}
              </Button>
            )}
            {mission.status === "en_cours" && (
              <>
                <Button icon={Pause} onClick={() => status("suspendue")}>
                  Suspendre
                </Button>
                <Button variant="primary" icon={CheckCheck} onClick={() => setClosing(true)}>
                  Terminer
                </Button>
              </>
            )}
            {mission.status === "terminee" && (
              <Button icon={RotateCcw} onClick={() => status("en_cours")}>
                Rouvrir
              </Button>
            )}
            <Menu trigger={({ toggle }) => <IconButton icon={MoreHorizontal} label="Plus d'actions" onClick={toggle} className="border border-line" />}>
              {(close) => (
                <>
                  <MenuItem icon={Download} onClick={() => (close(), void exportMission(mission.id, "pdf").then(() => toast("Dossier PDF généré")))}>
                    Exporter le dossier (PDF)
                  </MenuItem>
                  <MenuItem icon={Download} onClick={() => (close(), nav(`/exports?mission=${mission.id}`))}>
                    Autres formats d'export…
                  </MenuItem>
                  <MenuItem
                    icon={Copy}
                    onClick={async () => {
                      close();
                      const c = await duplicateMission(mission);
                      toast(`Mission dupliquée : ${c.ref}`);
                      nav(`/missions/${c.id}`);
                    }}
                  >
                    Dupliquer
                  </MenuItem>
                  {mission.status !== "archivee" ? (
                    <MenuItem icon={Archive} onClick={() => (close(), void status("archivee"))}>
                      Archiver
                    </MenuItem>
                  ) : (
                    <MenuItem icon={RotateCcw} onClick={() => (close(), void status("terminee"))}>
                      Désarchiver
                    </MenuItem>
                  )}
                  <MenuItem icon={Trash2} danger onClick={() => (close(), void del())}>
                    Supprimer
                  </MenuItem>
                </>
              )}
            </Menu>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 min-w-0 content-start">
          {resume && mission.status !== "terminee" && (
            <Link to={`/missions/${mission.id}/fiche/${resume.id}`} className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3.5 hover:bg-accent/15">
              <RotateCcw className="size-5 text-accent shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold">Reprendre l'inspection</span>
                <span className="block text-xs text-fg-2 truncate">{equipment?.get(resume.equipmentId)?.label}</span>
              </span>
              <ChevronRight className="size-5 text-accent" />
            </Link>
          )}

          <Card padded={false}>
            <div className="flex items-center justify-between gap-3 p-4 md:p-5">
              <div>
                <h2 className="text-[15px] font-semibold">Équipements</h2>
                <p className="text-[13px] text-fg-2 mt-0.5">
                  {inspections?.length ?? 0} fiche(s) · {progress.done}/{progress.total} points renseignés{progress.anomalies ? ` · ${progress.anomalies} anomalie(s)` : ""}
                </p>
              </div>
              <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
                Ajouter
              </Button>
            </div>
            <div className="px-4 md:px-5 pb-4">
              <ProgressBar value={progress.pct} label="Progression de la mission" />
            </div>
            {inspections && inspections.length === 0 ? (
              <EmptyState icon={Cog} title="Aucun équipement" action={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Ajouter un équipement</Button>}>
                Ajoutez les équipements à inspecter : une fiche individuelle est créée pour chacun.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line-soft border-t border-line-soft">
                {inspections?.map((i, n) => {
                  const e = equipment?.get(i.equipmentId);
                  const p = inspectionProgress(i);
                  return (
                    <li key={i.id}>
                      <Link to={`/missions/${mission.id}/fiche/${i.id}`} className="flex items-center gap-4 px-4 md:px-5 py-3.5 hover:bg-card/60 active:bg-card">
                        <span className="size-8 shrink-0 rounded-lg bg-card-2 border border-line flex items-center justify-center text-xs font-semibold tabular text-fg-2">{n + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium truncate">{e?.label ?? "Équipement"}</span>
                          <span className="block text-xs text-fg-3 truncate">
                            {e ? FAMILIES[e.family] : ""}
                            {e?.fields.serial?.value ? ` · N° ${e.fields.serial.value}` : ""}
                            {e?.location ? ` · ${e.location}` : ""}
                          </span>
                          <span className="flex items-center gap-2 mt-2 md:hidden">
                            <ProgressBar value={p.pct} className="flex-1" />
                            <span className="text-[11px] tabular text-fg-3">{p.pct}&nbsp;%</span>
                          </span>
                        </span>
                        <span className="hidden md:flex items-center gap-2 w-36">
                          <ProgressBar value={p.pct} />
                          <span className="text-xs tabular text-fg-2 w-10 text-right whitespace-nowrap">{p.pct}&nbsp;%</span>
                        </span>
                        {p.anomalies > 0 && <Badge tone="danger">{p.anomalies} anomalie(s)</Badge>}
                        <span className="hidden sm:block">
                          <InspectionStatusBadge status={i.status} />
                        </span>
                        <ChevronRight className="size-4 text-fg-3" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Notes de mission" />
            <AutoField multiline rows={4} value={mission.notes} onSave={(v) => update<Mission>("missions", mission.id, { notes: v })} placeholder="Consignes, interlocuteurs, éléments à préparer…" />
          </Card>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start">
          <Card>
            <CardHeader title="Lieu d'intervention" icon={MapPin} actions={<Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Modifier</Button>} />
            <p className="text-sm font-medium">{site?.name ?? company?.name}</p>
            <p className="text-sm text-fg-2 mt-0.5">{address || "Adresse non renseignée"}</p>
            {(site?.contact || site?.phone) && (
              <p className="text-sm text-fg-2 mt-2 flex items-center gap-2">
                {site?.contact}
                {site?.phone && (
                  <a href={`tel:${site.phone}`} className="inline-flex items-center gap-1 text-accent">
                    <Phone className="size-3.5" />
                    {site.phone}
                  </a>
                )}
              </p>
            )}
            {site?.access && <p className="text-xs text-fg-3 mt-2">Accès : {site.access}</p>}
            <div className="mt-4">
              <NavigateButton address={address} appointment={appointment ?? undefined} full />
            </div>
          </Card>
          <Card>
            <CardHeader title="Intervention liée" icon={CalendarClock} />
            {appointment ? (
              <Link to={`/planning/intervention/${appointment.id}`} className="flex items-center justify-between gap-2 text-sm hover:text-accent">
                <span>
                  {appointment.date ? formatDate(appointment.date) : "À planifier"} {appointment.start ? `· ${appointment.start}` : ""}
                </span>
                <ChevronRight className="size-4" />
              </Link>
            ) : (
              <LinkButton to={`/planning?nouvelle=1&mission=${mission.id}`} size="sm">
                Planifier une intervention
              </LinkButton>
            )}
          </Card>
          <Card>
            <CardHeader title="Avant de terminer" icon={ClipboardCheck} subtitle="Assistant anti-oubli" />
            {findings && <FindingsList findings={findings} missionId={mission.id} compact />}
          </Card>
          <Card>
            <KeyValue
              items={[
                ["Inspecteur", mission.inspector],
                ["Créée le", formatDateTime(mission.createdAt)],
                ["Démarrée", formatDateTime(mission.startedAt)],
                ["Terminée", formatDateTime(mission.finishedAt)],
              ]}
            />
          </Card>
        </div>
      </div>

      <AddEquipmentSheet open={adding} onClose={() => setAdding(false)} mission={mission} />
      <EditMissionSheet open={editing} onClose={() => setEditing(false)} mission={mission} />
      <Sheet
        open={closing}
        onClose={() => setClosing(false)}
        title="Terminer la mission"
        footer={
          <>
            <Button variant="ghost" onClick={() => setClosing(false)}>
              Continuer la mission
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await status("terminee");
                setClosing(false);
              }}
            >
              {findings?.some((f) => f.level === "bloquant") ? "Terminer malgré tout" : "Terminer"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg-2 mb-4">Vérification des informations avant clôture. Vous restez seul juge de la décision de terminer.</p>
        {findings && <FindingsList findings={findings} missionId={mission.id} />}
      </Sheet>
    </>
  );
}

function EditMissionSheet({ open, onClose, mission }: { open: boolean; onClose: () => void; mission: Mission }) {
  const [companyId, setCompanyId] = useState<string | undefined>(mission.companyId);
  const [siteId, setSiteId] = useState(mission.siteId);
  const [date, setDate] = useState(mission.date);
  const [type, setType] = useState<MissionType>(mission.type);
  const [typeOther, setTypeOther] = useState(mission.typeOther ?? "");
  const [inspector, setInspector] = useState(mission.inspector ?? "");
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCompanyId(mission.companyId);
      setSiteId(mission.siteId);
      setDate(mission.date);
      setType(mission.type);
      setTypeOther(mission.typeOther ?? "");
      setInspector(mission.inspector ?? "");
    }
  }
  const save = async () => {
    if (!companyId) return;
    await update<Mission>("missions", mission.id, { companyId, siteId, date, type, typeOther: typeOther || undefined, inspector: inspector || undefined }, { summary: "Mission modifiée" });
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Modifier la mission"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!companyId}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <CompanySitePicker
          required
          companyId={companyId}
          siteId={siteId}
          onChange={(c, s) => {
            setCompanyId(c);
            setSiteId(s);
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <MissionTypeSelect value={type} onChange={setType} />
        </div>
        {type === "AUTRE" && <Input label="Précisez le type" value={typeOther} onChange={(e) => setTypeOther(e.target.value)} />}
        <Input label="Inspecteur" optional value={inspector} onChange={(e) => setInspector(e.target.value)} />
      </div>
    </Sheet>
  );
}
