import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Building2, Plus, Search, ChevronRight } from "lucide-react";
import { db } from "@/db/db";
import { create } from "@/db/repo";
import type { Company } from "@/db/types";
import { Card, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/overlay";
import { DemoBadge } from "@/components/domain/badges";
import { usePrefs } from "@/app/preferences";
import { matches } from "@/lib/util";

export default function CompaniesPage() {
  const { prefs } = usePrefs();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const data = useLiveQuery(async () => {
    const [companies, sites, missions, equipment] = await Promise.all([db.companies.toArray(), db.sites.toArray(), db.missions.toArray(), db.equipment.toArray()]);
    const count = <T extends { companyId?: string; deleted?: boolean }>(rows: T[]) => {
      const m = new Map<string, number>();
      for (const r of rows) if (!r.deleted && r.companyId) m.set(r.companyId, (m.get(r.companyId) ?? 0) + 1);
      return m;
    };
    return {
      companies: companies.filter((c) => !c.deleted && (prefs.showDemo || !c.demo)).sort((a, b) => a.name.localeCompare(b.name, "fr")),
      sites: sites.filter((s) => !s.deleted),
      nSites: count(sites),
      nMissions: count(missions),
      nEquipment: count(equipment),
    };
  }, [prefs.showDemo]);

  const rows = (data?.companies ?? []).filter((c) => matches([c.name, c.address, c.notes, ...(data?.sites.filter((s) => s.companyId === c.id).flatMap((s) => [s.name, s.city]) ?? [])], q));

  return (
    <>
      <PageHeader title="Entreprises" subtitle="Clients et établissements" actions={<Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Nouvelle entreprise</Button>} />
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, ville, établissement…" className="[&_input]:pl-9" aria-label="Rechercher une entreprise" />
      </div>
      {data && rows.length === 0 ? (
        <Card>
          <EmptyState icon={Building2} title="Aucune entreprise" action={<Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>Nouvelle entreprise</Button>}>
            {q ? "Aucun résultat." : "Ajoutez vos clients et leurs établissements."}
          </EmptyState>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {rows.map((c) => (
            <Link key={c.id} to={`/entreprises/${c.id}`} className="group rounded-xl border border-line-soft bg-card/70 p-4 hover:border-line hover:bg-card">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold flex items-center gap-2 min-w-0">
                    <span className="truncate">{c.name}</span> {c.demo && <DemoBadge />}
                  </p>
                  <p className="text-xs text-fg-3 mt-0.5 truncate">{c.address || "Adresse non renseignée"}</p>
                </div>
                <ChevronRight className="size-4 text-fg-3 group-hover:text-fg" />
              </div>
              <div className="flex gap-4 mt-4 text-xs text-fg-2">
                <span>
                  <strong className="text-fg tabular">{data?.nSites.get(c.id) ?? 0}</strong> établ.
                </span>
                <span>
                  <strong className="text-fg tabular">{data?.nEquipment.get(c.id) ?? 0}</strong> équip.
                </span>
                <span>
                  <strong className="text-fg tabular">{data?.nMissions.get(c.id) ?? 0}</strong> missions
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
      <CompanySheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function CompanySheet({ open, onClose, company }: { open: boolean; onClose: () => void; company?: Company }) {
  const nav = useNavigate();
  const [name, setName] = useState(company?.name ?? "");
  const [address, setAddress] = useState(company?.address ?? "");
  const [phone, setPhone] = useState(company?.phone ?? "");
  const [email, setEmail] = useState(company?.email ?? "");
  const [info, setInfo] = useState(company?.info ?? "");
  const save = async () => {
    if (!name.trim()) return;
    if (company) {
      const { update } = await import("@/db/repo");
      await update<Company>("companies", company.id, { name: name.trim(), address, phone, email, info }, { summary: "Entreprise modifiée" });
      onClose();
    } else {
      const c = await create<Company>("companies", { name: name.trim(), address: address || undefined, phone: phone || undefined, email: email || undefined, info: info || undefined }, `Entreprise créée : ${name.trim()}`);
      onClose();
      nav(`/entreprises/${c.id}`);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={company ? "Modifier l'entreprise" : "Nouvelle entreprise"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Input label="Raison sociale" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Input label="Adresse du siège" optional value={address} onChange={(e) => setAddress(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Téléphone" optional type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="E-mail" optional type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Textarea label="Informations utiles" optional rows={3} value={info} onChange={(e) => setInfo(e.target.value)} />
      </div>
    </Sheet>
  );
}
