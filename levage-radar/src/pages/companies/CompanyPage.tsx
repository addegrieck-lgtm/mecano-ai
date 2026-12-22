import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Building2, MapPin, Plus, Pencil, Trash2, Phone, Mail, ChevronRight, Cog, ClipboardList, CalendarPlus } from "lucide-react";
import { db } from "@/db/db";
import { create, remove, update } from "@/db/repo";
import { FAMILIES, type Company, type Site } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button, IconButton, LinkButton } from "@/components/ui/button";
import { AutoField, Input, Textarea } from "@/components/ui/field";
import { Sheet, useConfirm } from "@/components/ui/overlay";
import { DemoBadge, MissionStatusBadge } from "@/components/domain/badges";
import { NavigateButton } from "@/components/domain/NavigateButton";
import { NewMissionSheet } from "../missions/NewMissionSheet";
import { AppointmentSheet } from "../planning/AppointmentSheet";
import { CompanySheet } from "./CompaniesPage";
import { formatDate, siteAddress } from "@/lib/util";

export default function CompanyPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const confirm = useConfirm();
  const [edit, setEdit] = useState(false);
  const [site, setSite] = useState<Site | "new" | null>(null);
  const [mission, setMission] = useState<{ siteId?: string } | null>(null);
  const [appt, setAppt] = useState<{ siteId?: string } | null>(null);
  const company = useLiveQuery(() => db.companies.get(id), [id]);
  const sites = useLiveQuery(async () => (await db.sites.where("companyId").equals(id).toArray()).filter((s) => !s.deleted).sort((a, b) => a.name.localeCompare(b.name, "fr")), [id]);
  const equipment = useLiveQuery(async () => (await db.equipment.where("companyId").equals(id).toArray()).filter((e) => !e.deleted), [id]);
  const missions = useLiveQuery(async () => (await db.missions.where("companyId").equals(id).toArray()).filter((m) => !m.deleted).sort((a, b) => b.date.localeCompare(a.date)), [id]);

  useEffect(() => {
    if (company && !company.deleted) void db.companies.update(company.id, { lastViewedAt: new Date().toISOString() });
  }, [company?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (company === undefined) return null;
  if (!company || company.deleted)
    return (
      <EmptyState icon={Building2} title="Entreprise introuvable" action={<LinkButton to="/entreprises">Retour</LinkButton>}>
        Elle a peut-être été supprimée.
      </EmptyState>
    );

  return (
    <>
      <PageHeader
        back={
          <Link to="/entreprises" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> Entreprises
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {company.name} {company.demo && <DemoBadge />}
          </span>
        }
        subtitle={company.address}
        actions={
          <>
            <Button icon={CalendarPlus} onClick={() => setAppt({})}>
              Planifier
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setMission({})}>
              Nouvelle mission
            </Button>
            <IconButton icon={Pencil} label="Modifier" onClick={() => setEdit(true)} className="border border-line" />
            <IconButton
              icon={Trash2}
              label="Supprimer"
              className="border border-line"
              onClick={async () => {
                if (await confirm({ title: `Supprimer ${company.name} ?`, message: "Ses missions et équipements restent consultables dans l'Historique. Action réversible.", confirmLabel: "Supprimer", danger: true })) {
                  await remove("companies", company.id, `Entreprise supprimée : ${company.name}`);
                  nav("/entreprises");
                }
              }}
            />
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start min-w-0">
          <Card padded={false}>
            <div className="p-4 md:p-5 pb-3">
              <CardHeader title={`Établissements (${sites?.length ?? 0})`} icon={MapPin} actions={<Button size="sm" icon={Plus} onClick={() => setSite("new")}>Ajouter</Button>} />
            </div>
            {sites?.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-fg-3">Aucun établissement. Ajoutez les sites d'intervention avec leur adresse.</p>
            ) : (
              <ul className="divide-y divide-line-soft border-t border-line-soft">
                {sites?.map((s) => (
                  <li key={s.id} className="px-4 md:px-5 py-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <button className="flex-1 min-w-0 text-left" onClick={() => setSite(s)}>
                        <span className="block text-sm font-medium">{s.name}</span>
                        <span className="block text-xs text-fg-3">{siteAddress(s) || "Adresse à compléter"}</span>
                        {(s.contact || s.phone) && (
                          <span className="block text-xs text-fg-2 mt-0.5">
                            {s.contact} {s.phone}
                          </span>
                        )}
                      </button>
                      <div className="flex gap-2">
                        <NavigateButton address={siteAddress(s)} size="sm" />
                        <Button size="sm" onClick={() => setMission({ siteId: s.id })}>
                          Mission
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card padded={false}>
            <div className="p-4 md:p-5 pb-3">
              <CardHeader title={`Parc d'équipements (${equipment?.length ?? 0})`} icon={Cog} actions={<LinkButton size="sm" variant="ghost" to={`/equipements?entreprise=${company.id}`}>Tout voir</LinkButton>} />
            </div>
            {equipment?.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-fg-3">Les équipements ajoutés aux missions de ce client apparaissent ici.</p>
            ) : (
              <ul className="divide-y divide-line-soft border-t border-line-soft">
                {equipment?.slice(0, 12).map((e) => (
                  <li key={e.id}>
                    <Link to={`/equipements/${e.id}`} className="flex items-center gap-3 px-4 md:px-5 py-3 hover:bg-card/60">
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm truncate">{e.label}</span>
                        <span className="block text-xs text-fg-3 truncate">
                          {FAMILIES[e.family]}
                          {e.fields.serial?.value ? ` · N° ${e.fields.serial.value}` : ""} · {sites?.find((s) => s.id === e.siteId)?.name ?? "site non précisé"}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-fg-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card padded={false}>
            <div className="p-4 md:p-5 pb-3">
              <CardHeader title={`Missions (${missions?.length ?? 0})`} icon={ClipboardList} />
            </div>
            {missions?.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-fg-3">Aucune mission.</p>
            ) : (
              <ul className="divide-y divide-line-soft border-t border-line-soft">
                {missions?.map((m) => (
                  <li key={m.id}>
                    <Link to={`/missions/${m.id}`} className="flex items-center gap-3 px-4 md:px-5 py-3 hover:bg-card/60">
                      <span className="flex-1 min-w-0 text-sm">
                        {formatDate(m.date)} · {m.ref} <span className="text-fg-3">· {m.type}</span>
                      </span>
                      <MissionStatusBadge status={m.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 content-start">
          <Card>
            <CardHeader title="Coordonnées" />
            <div className="grid gap-2 text-sm">
              {company.phone && (
                <a href={`tel:${company.phone}`} className="flex items-center gap-2 text-accent">
                  <Phone className="size-4" /> {company.phone}
                </a>
              )}
              {company.email && (
                <a href={`mailto:${company.email}`} className="flex items-center gap-2 text-accent">
                  <Mail className="size-4" /> {company.email}
                </a>
              )}
              {!company.phone && !company.email && <p className="text-fg-3">Non renseignées.</p>}
              {company.info && <p className="text-fg-2 whitespace-pre-wrap mt-2">{company.info}</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Notes" />
            <AutoField multiline rows={5} value={company.notes} onSave={(v) => update<Company>("companies", company.id, { notes: v })} placeholder="Interlocuteurs, habitudes, consignes d'accès…" />
          </Card>
        </div>
      </div>
      <CompanySheet open={edit} onClose={() => setEdit(false)} company={company} />
      <SiteSheet open={!!site} onClose={() => setSite(null)} companyId={company.id} site={site === "new" ? undefined : site ?? undefined} />
      <NewMissionSheet key={`m-${mission?.siteId}`} open={!!mission} onClose={() => setMission(null)} companyId={company.id} siteId={mission?.siteId} />
      <AppointmentSheet open={!!appt} onClose={() => setAppt(null)} defaults={{ companyId: company.id, siteId: appt?.siteId }} />
    </>
  );
}

function SiteSheet({ open, onClose, companyId, site }: { open: boolean; onClose: () => void; companyId: string; site?: Site }) {
  const confirm = useConfirm();
  const empty = { name: "", address: "", postalCode: "", city: "", contact: "", phone: "", access: "", notes: "" };
  const [d, setD] = useState(empty);
  const openKey = open ? (site?.id ?? "new") : null;
  const [lastKey, setLastKey] = useState<string | null>(null);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (openKey) setD(site ? { ...empty, ...Object.fromEntries(Object.entries(site).filter(([k]) => k in empty)) } : empty);
  }
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    if (!d.name.trim()) return;
    const clean = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim() || undefined])) as Partial<Site>;
    if (site) await update<Site>("sites", site.id, { ...clean, geo: clean.address !== site.address || clean.city !== site.city ? undefined : site.geo }, { summary: "Établissement modifié" });
    else await create<Site>("sites", { ...clean, name: d.name.trim(), companyId }, `Établissement créé : ${d.name.trim()}`);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={site ? "Établissement" : "Nouvel établissement"}
      footer={
        <>
          {site && (
            <Button
              variant="ghost"
              icon={Trash2}
              className="mr-auto text-[#ff8b8b]"
              onClick={async () => {
                if (await confirm({ title: `Supprimer ${site.name} ?`, confirmLabel: "Supprimer", danger: true })) {
                  await remove("sites", site.id, `Établissement supprimé : ${site.name}`);
                  onClose();
                }
              }}
            >
              Supprimer
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!d.name.trim()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Input label="Nom de l'établissement" value={d.name} onChange={set("name")} placeholder="Ex. : Usine Nord" />
        <Input label="Adresse" value={d.address} onChange={set("address")} placeholder="N° et rue" />
        <div className="grid grid-cols-[120px_1fr] gap-3">
          <Input label="Code postal" inputMode="numeric" value={d.postalCode} onChange={set("postalCode")} />
          <Input label="Ville" value={d.city} onChange={set("city")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Contact sur place" optional value={d.contact} onChange={set("contact")} />
          <Input label="Téléphone" optional type="tel" value={d.phone} onChange={set("phone")} />
        </div>
        <Textarea label="Accès / consignes" optional rows={2} value={d.access} onChange={set("access")} placeholder="Portail, badge, EPI, horaires…" />
        <Textarea label="Notes" optional rows={2} value={d.notes} onChange={set("notes")} />
      </div>
    </Sheet>
  );
}
