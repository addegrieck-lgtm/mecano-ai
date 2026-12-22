import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Cog, IdCard, History, BookOpen, Camera, Trash2, Building2 } from "lucide-react";
import { db } from "@/db/db";
import { remove, update } from "@/db/repo";
import { FAMILIES, type Equipment } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader, Tabs } from "@/components/ui/surface";
import { IconButton, LinkButton } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/overlay";
import { CompanySitePicker } from "@/components/domain/pickers";
import { DemoBadge } from "@/components/domain/badges";
import { IdentificationPanel } from "@/components/domain/Identification";
import { EquipmentHistory } from "@/components/domain/EquipmentHistory";
import { PhotoGallery } from "@/components/domain/photos";
import { DocsTab } from "../missions/inspection/DocsTab";

type Tab = "identification" | "historique" | "documentation" | "photos";

export default function EquipmentPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>("identification");
  const eq = useLiveQuery(() => db.equipment.get(id), [id]);
  const company = useLiveQuery(() => (eq?.companyId ? db.companies.get(eq.companyId) : undefined), [eq?.companyId]);
  if (eq === undefined) return null;
  if (!eq || eq.deleted)
    return (
      <EmptyState icon={Cog} title="Équipement introuvable" action={<LinkButton to="/equipements">Retour</LinkButton>}>
        Il a peut-être été supprimé.
      </EmptyState>
    );
  return (
    <>
      <PageHeader
        back={
          <Link to="/equipements" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> Équipements
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {eq.label} {eq.demo && <DemoBadge />}
          </span>
        }
        subtitle={`${FAMILIES[eq.family]}${eq.fields.serial?.value ? ` · N° ${eq.fields.serial.value}` : ""}${company ? ` · ${company.name}` : ""}`}
        actions={
          <IconButton
            icon={Trash2}
            label="Supprimer"
            className="border border-line"
            onClick={async () => {
              if (await confirm({ title: `Supprimer ${eq.label} ?`, message: "Les fiches d'inspection existantes sont conservées dans leurs missions. Action réversible depuis l'Historique.", confirmLabel: "Supprimer", danger: true })) {
                await remove("equipment", eq.id, `Équipement supprimé : ${eq.label}`);
                nav("/equipements");
              }
            }}
          />
        }
      />
      <div className="mb-5">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "identification", label: "Identification", icon: IdCard },
            { id: "historique", label: "Historique", icon: History },
            { id: "documentation", label: "Documentation", icon: BookOpen },
            { id: "photos", label: "Photos", icon: Camera },
          ]}
        />
      </div>
      {tab === "identification" && (
        <div className="grid gap-5">
          <Card>
            <CardHeader title="Rattachement" icon={Building2} />
            <CompanySitePicker companyId={eq.companyId} siteId={eq.siteId} onChange={(c, s) => update<Equipment>("equipment", eq.id, { companyId: c, siteId: s }, { summary: "Rattachement client modifié" })} />
          </Card>
          <IdentificationPanel equipment={eq} />
        </div>
      )}
      {tab === "historique" && <EquipmentHistory equipmentId={eq.id} />}
      {tab === "documentation" && <DocsTab equipment={eq} />}
      {tab === "photos" && <PhotoGallery link={{ equipmentId: eq.id }} emptyText="Aucune photo." />}
    </>
  );
}
