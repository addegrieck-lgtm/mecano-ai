import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Cog, Search, ChevronRight, Plus } from "lucide-react";
import { db } from "@/db/db";
import { FAMILIES, type Family } from "@/db/types";
import { Card, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/overlay";
import { FamilySelect, CompanySitePicker } from "@/components/domain/pickers";
import { DemoBadge, FieldStatusBadge } from "@/components/domain/badges";
import { createEquipment } from "@/services/actions";
import { usePrefs } from "@/app/preferences";
import { formatDate, matches } from "@/lib/util";
import { useNavigate } from "react-router-dom";

/** Catalogue permanent des équipements, consultable par n° de série, modèle, client… */
export default function EquipmentListPage() {
  const { prefs } = usePrefs();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [family, setFamily] = useState<Family | "toutes">("toutes");
  const [company, setCompany] = useState<string>(params.get("entreprise") ?? "");
  const [open, setOpen] = useState(false);
  const data = useLiveQuery(async () => {
    const [eq, companies, sites] = await Promise.all([db.equipment.toArray(), db.companies.toArray(), db.sites.toArray()]);
    return { eq: eq.filter((e) => !e.deleted && (prefs.showDemo || !e.demo)), companies: new Map(companies.map((c) => [c.id, c])), sites: new Map(sites.map((s) => [s.id, s])), companyList: companies.filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name, "fr")) };
  }, [prefs.showDemo]);

  const rows = (data?.eq ?? [])
    .filter((e) => family === "toutes" || e.family === family)
    .filter((e) => !company || e.companyId === company)
    .filter((e) => matches([e.label, e.internalRef, e.location, ...Object.values(e.fields).map((f) => f?.value), data?.companies.get(e.companyId ?? "")?.name, data?.sites.get(e.siteId ?? "")?.name], q))
    .sort((a, b) => (b.lastInspectedAt ?? "").localeCompare(a.lastInspectedAt ?? "") || a.label.localeCompare(b.label, "fr"));

  return (
    <>
      <PageHeader title="Équipements" subtitle="Catalogue et historique permanent par équipement" actions={<Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Nouvel équipement</Button>} />
      <Card padded={false}>
        <div className="flex flex-col md:flex-row gap-2 p-4 md:p-5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="N° de série, modèle, fabricant, repère…" className="[&_input]:pl-9" aria-label="Rechercher un équipement" />
          </div>
          <div className="md:w-56">
            <FamilySelect label="" value={family} onChange={setFamily} allowAll />
          </div>
          <Select value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Entreprise" className="md:w-56">
            <option value="">Toutes les entreprises</option>
            {data?.companyList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        {data && rows.length === 0 ? (
          <EmptyState icon={Cog} title="Aucun équipement">
            {q || family !== "toutes" || company ? "Aucun équipement ne correspond." : "Les équipements créés dans les missions sont conservés ici avec leur historique."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line-soft border-t border-line-soft">
            {rows.map((e) => (
              <li key={e.id}>
                <Link to={`/equipements/${e.id}`} className="flex items-center gap-4 px-4 md:px-5 py-3.5 hover:bg-card/60">
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2 text-sm font-medium min-w-0">
                      <span className="truncate">{e.label}</span> {e.demo && <DemoBadge />}
                    </span>
                    <span className="block text-xs text-fg-3 truncate">
                      {FAMILIES[e.family]} · {data?.companies.get(e.companyId ?? "")?.name ?? "sans client"}
                      {e.fields.manufacturer?.value ? ` · ${e.fields.manufacturer.value}` : ""}
                      {e.fields.model?.value ? ` ${e.fields.model.value}` : ""}
                    </span>
                  </span>
                  <span className="hidden md:flex items-center gap-2 text-xs text-fg-2">
                    {e.fields.serial?.value ? (
                      <>
                        N° {e.fields.serial.value} <FieldStatusBadge status={e.fields.serial.status} />
                      </>
                    ) : (
                      <span className="text-fg-3">N° de série non renseigné</span>
                    )}
                  </span>
                  <span className="hidden sm:block w-28 text-right text-xs text-fg-3">{e.lastInspectedAt ? `Insp. ${formatDate(e.lastInspectedAt)}` : "—"}</span>
                  <ChevronRight className="size-4 text-fg-3" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <NewEquipmentSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function NewEquipmentSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const [family, setFamily] = useState<Family>("palan");
  const [label, setLabel] = useState("");
  const [companyId, setCompanyId] = useState<string>();
  const [siteId, setSiteId] = useState<string>();
  const save = async () => {
    const e = await createEquipment({ family, label: label.trim() || FAMILIES[family], companyId, siteId });
    onClose();
    nav(`/equipements/${e.id}`);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nouvel équipement"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save}>
            Créer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FamilySelect value={family} onChange={(v) => setFamily(v as Family)} />
        <Input label="Désignation" optional value={label} onChange={(e) => setLabel(e.target.value)} />
        <CompanySitePicker
          companyId={companyId}
          siteId={siteId}
          onChange={(c, s) => {
            setCompanyId(c);
            setSiteId(s);
          }}
        />
      </div>
    </Sheet>
  );
}
