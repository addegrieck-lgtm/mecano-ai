import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Plus, Search } from "lucide-react";
import { Sheet, useToast } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/surface";
import { FamilySelect } from "@/components/domain/pickers";
import { db } from "@/db/db";
import { FAMILIES, type Family, type Mission } from "@/db/types";
import { addEquipmentToMission, createEquipment } from "@/services/actions";
import { cx, matches } from "@/lib/util";

/** Ajout d'équipements à une mission : nouveau, ou depuis le parc connu de l'entreprise. */
export function AddEquipmentSheet({ open, onClose, mission }: { open: boolean; onClose: () => void; mission: Mission }) {
  const [mode, setMode] = useState<"nouveau" | "parc">("nouveau");
  const [family, setFamily] = useState<Family>("pont_roulant");
  const [label, setLabel] = useState("");
  const [location, setLocation] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const toast = useToast();
  const nav = useNavigate();

  const already = useLiveQuery(async () => new Set((await db.inspections.where("missionId").equals(mission.id).toArray()).filter((i) => !i.deleted).map((i) => i.equipmentId)), [mission.id], new Set<string>());
  const fleet = useLiveQuery(async () => {
    const all = (await db.equipment.toArray()).filter((e) => !e.deleted);
    // Parc de l'entreprise en premier, puis le reste du catalogue.
    return all.sort((a, b) => Number(b.companyId === mission.companyId) - Number(a.companyId === mission.companyId) || a.label.localeCompare(b.label, "fr"));
  }, [mission.companyId], []);

  const reset = () => {
    setLabel("");
    setLocation("");
    setPicked([]);
    setQ("");
  };

  const createNew = async (thenPlate: boolean) => {
    const name = label.trim() || `${FAMILIES[family]} ${location.trim()}`.trim();
    const eq = await createEquipment({ family, label: name, location: location.trim() || undefined, companyId: mission.companyId, siteId: mission.siteId, demo: mission.demo });
    const insp = await addEquipmentToMission(mission.id, eq.id);
    toast(`${name} ajouté à la mission`);
    reset();
    onClose();
    if (thenPlate) nav(`/missions/${mission.id}/fiche/${insp.id}?onglet=identification`);
  };

  const addPicked = async () => {
    for (const id of picked) await addEquipmentToMission(mission.id, id);
    toast(`${picked.length} équipement(s) ajouté(s)`);
    reset();
    onClose();
  };

  const list = (fleet ?? []).filter((e) => matches([e.label, e.fields.serial?.value, e.fields.model?.value, e.fields.manufacturer?.value, e.internalRef, e.location], q));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ajouter des équipements"
      footer={
        mode === "nouveau" ? (
          <>
            <Button icon={Camera} onClick={() => createNew(true)}>
              Créer et lire la plaque
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => createNew(false)}>
              Ajouter
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={addPicked} disabled={!picked.length}>
            Ajouter {picked.length || ""} équipement(s)
          </Button>
        )
      }
    >
      <div className="mb-5">
        <Segmented
          options={[
            { id: "nouveau", label: "Nouvel équipement" },
            { id: "parc", label: "Parc existant" },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      {mode === "nouveau" ? (
        <div className="grid gap-4">
          <FamilySelect value={family} onChange={(v) => setFamily(v as Family)} />
          <Input label="Désignation" optional hint="sinon la famille est utilisée" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. : Pont roulant atelier 2" />
          <Input label="Emplacement" optional value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Ex. : Hall B, travée 3" />
          <p className="text-xs text-fg-3">La fiche individuelle est créée avec la checklist adaptée à la famille. Les caractéristiques (fabricant, modèle, n° de série, capacité…) se renseignent ensuite, manuellement ou par lecture de la plaque.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-fg-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Désignation, n° de série, modèle…" className="[&_input]:pl-9" aria-label="Rechercher un équipement" />
          </div>
          {list.length === 0 && <p className="text-sm text-fg-3 py-4">Aucun équipement dans le catalogue.</p>}
          <ul className="grid gap-1.5">
            {list.map((e) => {
              const isIn = already?.has(e.id);
              const on = picked.includes(e.id);
              return (
                <li key={e.id}>
                  <button
                    disabled={isIn}
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== e.id) : [...p, e.id]))}
                    className={cx("w-full text-left rounded-lg border px-3 py-2.5 transition-colors disabled:opacity-50", on ? "border-accent bg-accent/10" : "border-line hover:border-fg-3/60")}
                  >
                    <div className="text-sm font-medium">{e.label}</div>
                    <div className="text-xs text-fg-3">
                      {FAMILIES[e.family]}
                      {e.fields.serial?.value ? ` · N° ${e.fields.serial.value}` : ""}
                      {e.companyId === mission.companyId ? " · parc du client" : ""}
                      {isIn ? " · déjà dans la mission" : ""}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
