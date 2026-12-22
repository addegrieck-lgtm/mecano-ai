import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useCompanies, useSites } from "@/db/hooks";
import { Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { create } from "@/db/repo";
import type { Company, Family, MissionType, Site } from "@/db/types";
import { FAMILIES, MISSION_TYPES } from "@/db/types";

/** Choix entreprise → établissement, avec création rapide sans quitter le formulaire. */
export function CompanySitePicker({ companyId, siteId, onChange, required, autoSelectSingleSite }: { companyId?: string; siteId?: string; onChange: (companyId: string | undefined, siteId: string | undefined) => void; required?: boolean; autoSelectSingleSite?: boolean }) {
  const companies = useCompanies();
  const sites = useSites(companyId);
  // Établissement unique : présélectionné une seule fois par entreprise (modifiable ensuite).
  const autoDone = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!autoSelectSingleSite || !companyId || siteId || autoDone.current === companyId) return;
    if (sites?.length !== 1 || sites[0].companyId !== companyId) return;
    autoDone.current = companyId;
    onChange(companyId, sites[0].id);
  }, [autoSelectSingleSite, companyId, siteId, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  const [newCompany, setNewCompany] = useState<string | null>(null);
  const [newSite, setNewSite] = useState<string | null>(null);

  const addCompany = async () => {
    if (!newCompany?.trim()) return;
    const c = await create<Company>("companies", { name: newCompany.trim() }, `Entreprise créée : ${newCompany.trim()}`);
    setNewCompany(null);
    onChange(c.id, undefined);
  };
  const addSite = async () => {
    if (!newSite?.trim() || !companyId) return;
    const s = await create<Site>("sites", { companyId, name: newSite.trim() }, `Établissement créé : ${newSite.trim()}`);
    setNewSite(null);
    onChange(companyId, s.id);
  };

  return (
    <div className="grid gap-4">
      {newCompany === null ? (
        <div className="flex items-end gap-2">
          <Select label="Entreprise" optional={!required} className="flex-1" value={companyId ?? ""} onChange={(e) => onChange(e.target.value || undefined, undefined)}>
            <option value="">— Choisir —</option>
            {companies?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.demo ? " (fictif)" : ""}
              </option>
            ))}
          </Select>
          <Button icon={Plus} onClick={() => setNewCompany("")} aria-label="Nouvelle entreprise" className="h-11 md:h-10" />
        </div>
      ) : (
        <div className="flex items-end gap-2">
          <Input label="Nouvelle entreprise" className="flex-1" autoFocus value={newCompany} onChange={(e) => setNewCompany(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void addCompany()} placeholder="Raison sociale" />
          <Button variant="primary" onClick={addCompany} disabled={!newCompany.trim()} className="h-11 md:h-10">
            Créer
          </Button>
          <Button variant="ghost" onClick={() => setNewCompany(null)} className="h-11 md:h-10">
            Annuler
          </Button>
        </div>
      )}
      {companyId &&
        (newSite === null ? (
          <div className="flex items-end gap-2">
            <Select label="Établissement" optional className="flex-1" value={siteId ?? ""} onChange={(e) => onChange(companyId, e.target.value || undefined)}>
              <option value="">— Aucun / siège —</option>
              {sites?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.city ? ` — ${s.city}` : ""}
                </option>
              ))}
            </Select>
            <Button icon={Plus} onClick={() => setNewSite("")} aria-label="Nouvel établissement" className="h-11 md:h-10" />
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <Input label="Nouvel établissement" className="flex-1" autoFocus value={newSite} onChange={(e) => setNewSite(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void addSite()} placeholder="Nom du site" />
            <Button variant="primary" onClick={addSite} disabled={!newSite.trim()} className="h-11 md:h-10">
              Créer
            </Button>
            <Button variant="ghost" onClick={() => setNewSite(null)} className="h-11 md:h-10">
              Annuler
            </Button>
          </div>
        ))}
    </div>
  );
}

export function MissionTypeSelect({ value, onChange, label = "Type de mission" }: { value: MissionType; onChange: (v: MissionType) => void; label?: string }) {
  return (
    <Select label={label} value={value} onChange={(e) => onChange(e.target.value as MissionType)}>
      {Object.entries(MISSION_TYPES).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </Select>
  );
}

export function FamilySelect({ value, onChange, label = "Famille", allowAll }: { value: Family | "toutes" | ""; onChange: (v: Family | "toutes") => void; label?: string; allowAll?: boolean }) {
  return (
    <Select label={label} value={value} onChange={(e) => onChange(e.target.value as Family)}>
      {allowAll && <option value="toutes">Toutes familles</option>}
      {Object.entries(FAMILIES).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </Select>
  );
}
