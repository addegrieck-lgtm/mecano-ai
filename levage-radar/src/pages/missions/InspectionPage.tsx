import { useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ArrowRight, ClipboardCheck, IdCard, MessageSquare, Camera, Gauge, BookOpen, History, CheckCheck, RotateCcw } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { FAMILIES, type Inspection } from "@/db/types";
import { EmptyState, PageHeader, ProgressBar, Tabs } from "@/components/ui/surface";
import { Button, LinkButton } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/overlay";
import { DemoBadge, InspectionStatusBadge } from "@/components/domain/badges";
import { IdentificationPanel } from "@/components/domain/Identification";
import { PhotoGallery } from "@/components/domain/photos";
import { EquipmentHistory } from "@/components/domain/EquipmentHistory";
import { inspectionProgress } from "@/modules/inspection";
import { nowIso } from "@/lib/util";
import { ChecklistTab } from "./inspection/ChecklistTab";
import { ObservationsTab } from "./inspection/ObservationsTab";
import { TestsTab } from "./inspection/TestsTab";
import { DocsTab } from "./inspection/DocsTab";

const TABS = ["controle", "identification", "observations", "photos", "essais", "documentation", "historique"] as const;
type Tab = (typeof TABS)[number];

/** Fiche individuelle d'un équipement dans une mission. */
export default function InspectionPage() {
  const { id = "", inspectionId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const tab = (TABS as readonly string[]).includes(params.get("onglet") ?? "") ? (params.get("onglet") as Tab) : "controle";

  const inspection = useLiveQuery(() => db.inspections.get(inspectionId), [inspectionId]);
  const mission = useLiveQuery(() => db.missions.get(id), [id]);
  const equipment = useLiveQuery(() => (inspection ? db.equipment.get(inspection.equipmentId) : undefined), [inspection?.equipmentId]);
  const siblings = useLiveQuery(async () => (await db.inspections.where("missionId").equals(id).toArray()).filter((i) => !i.deleted).sort((a, b) => a.order - b.order), [id]);
  const counts = useLiveQuery(async () => {
    const [o, p, t, d] = await Promise.all([
      db.observations.where("inspectionId").equals(inspectionId).filter((x) => !x.deleted).count(),
      db.photos.where("inspectionId").equals(inspectionId).filter((x) => !x.deleted).count(),
      db.tests.where("inspectionId").equals(inspectionId).filter((x) => !x.deleted).count(),
      inspection ? db.documents.where("equipmentIds").equals(inspection.equipmentId).filter((x) => !x.deleted).count() : 0,
    ]);
    return { o, p, t, d };
  }, [inspectionId, inspection?.equipmentId]);

  // Mémorise la dernière fiche ouverte pour « Reprendre l'inspection ».
  useEffect(() => {
    if (mission && inspectionId && mission.lastInspectionId !== inspectionId) void db.missions.update(mission.id, { lastInspectionId: inspectionId });
  }, [mission?.id, inspectionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (inspection === undefined || mission === undefined) return null;
  if (!inspection || !mission || inspection.deleted)
    return (
      <EmptyState icon={ClipboardCheck} title="Fiche introuvable" action={<LinkButton to={`/missions/${id}`}>Retour à la mission</LinkButton>}>
        Cette fiche a peut-être été retirée de la mission.
      </EmptyState>
    );
  if (!equipment) return null;

  const p = inspectionProgress(inspection);
  const idx = siblings?.findIndex((s) => s.id === inspection.id) ?? -1;
  const prev = idx > 0 ? siblings![idx - 1] : undefined;
  const next = siblings && idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : undefined;
  const setTab = (t: Tab) => setParams((sp) => (sp.set("onglet", t), sp), { replace: true });

  const finish = async () => {
    if (p.pending > 0 && !(await confirm({ title: "Points non renseignés", message: `${p.pending} point(s) restent « à contrôler ». Ils resteront non renseignés : rien n'est déclaré conforme automatiquement. Terminer la fiche quand même ?`, confirmLabel: "Terminer la fiche" }))) return;
    await update<Inspection>("inspections", inspection.id, { status: "terminee", finishedAt: nowIso() }, { action: "statut", summary: `Fiche terminée : ${equipment.label}` });
    await db.equipment.update(equipment.id, { lastInspectedAt: nowIso() });
    toast("Fiche terminée");
    if (next) nav(`/missions/${mission.id}/fiche/${next.id}`);
  };

  return (
    <>
      <PageHeader
        back={
          <Link to={`/missions/${mission.id}`} className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> {mission.ref}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {equipment.label} {equipment.demo && <DemoBadge />}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{FAMILIES[equipment.family]}</span>
            {equipment.fields.serial?.value && <span>N° {equipment.fields.serial.value}</span>}
            {equipment.location && <span>{equipment.location}</span>}
            <InspectionStatusBadge status={inspection.status} />
          </span>
        }
        actions={
          inspection.status === "terminee" ? (
            <Button icon={RotateCcw} onClick={() => update<Inspection>("inspections", inspection.id, { status: "en_cours" }, { action: "statut", summary: "Fiche rouverte" })}>
              Rouvrir la fiche
            </Button>
          ) : (
            <Button variant="primary" icon={CheckCheck} onClick={finish}>
              Terminer la fiche
            </Button>
          )
        }
      />

      <div className="flex items-center gap-3 mb-4">
        <ProgressBar value={p.pct} className="flex-1" label="Progression de la fiche" />
        <span className="text-xs tabular text-fg-2">
          {p.done}/{p.total} · {p.pct}&nbsp;%
        </span>
      </div>

      <div className="sticky top-14 md:top-16 z-20 -mx-4 md:mx-0 px-4 md:px-0 bg-bg/95 backdrop-blur mb-5">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "controle", label: "Contrôle", icon: ClipboardCheck, count: p.pending || undefined },
            { id: "identification", label: "Identification", icon: IdCard },
            { id: "observations", label: "Observations", icon: MessageSquare, count: counts?.o || undefined },
            { id: "photos", label: "Photos", icon: Camera, count: counts?.p || undefined },
            { id: "essais", label: "Essais", icon: Gauge, count: counts?.t || undefined },
            { id: "documentation", label: "Documentation", icon: BookOpen, count: counts?.d || undefined },
            { id: "historique", label: "Historique", icon: History },
          ]}
        />
      </div>

      {tab === "controle" && <ChecklistTab inspection={inspection} equipment={equipment} />}
      {tab === "identification" && <IdentificationPanel equipment={equipment} missionId={mission.id} inspectionId={inspection.id} />}
      {tab === "observations" && <ObservationsTab inspection={inspection} equipment={equipment} />}
      {tab === "photos" && (
        <div className="grid gap-5">
          <section>
            <h3 className="text-sm font-semibold mb-3">Photos de la fiche</h3>
            <PhotoGallery link={{ inspectionId: inspection.id }} emptyText="Aucune photo. Prenez des photos de constat, de l'équipement ou de la plaque." />
          </section>
          <section>
            <h3 className="text-sm font-semibold mb-3">Toutes les photos de l'équipement</h3>
            <PhotoGallery link={{ equipmentId: equipment.id }} showInput={false} emptyText="—" />
          </section>
        </div>
      )}
      {tab === "essais" && <TestsTab inspection={inspection} equipment={equipment} mission={mission} />}
      {tab === "documentation" && <DocsTab equipment={equipment} />}
      {tab === "historique" && <EquipmentHistory equipmentId={equipment.id} currentInspectionId={inspection.id} />}

      <div className="flex justify-between gap-3 mt-8 pt-5 border-t border-line-soft">
        {prev ? (
          <LinkButton to={`/missions/${mission.id}/fiche/${prev.id}?onglet=${tab}`} icon={ArrowLeft} variant="ghost">
            Équipement précédent
          </LinkButton>
        ) : (
          <span />
        )}
        {next && (
          <LinkButton to={`/missions/${mission.id}/fiche/${next.id}?onglet=${tab}`} variant="ghost">
            Équipement suivant <ArrowRight className="size-4" />
          </LinkButton>
        )}
      </div>
    </>
  );
}
