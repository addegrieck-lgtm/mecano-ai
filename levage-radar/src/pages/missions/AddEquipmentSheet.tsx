import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Plus, Search } from "lucide-react";
import { Sheet, useToast } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/surface";
import { REF_FAMILIES, REF_TYPES, TYPE_BY_ID } from "@/modules/referential/catalog";
import { key } from "@/modules/referential/matching";
import { identificationChanged } from "@/services/automation";
import { nowIso, formatDate } from "@/lib/util";
import type { IdField, IdFieldKey } from "@/db/types";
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
  const [typeId, setTypeId] = useState("");
  const [maker, setMaker] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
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

  // Fiche permanente : un équipement déjà connu (même n° de série) est repris plutôt que recréé.
  const known = useLiveQuery(async () => {
    const k = key(serial);
    if (k.length < 3) return [];
    const mk = key(maker);
    return (await db.equipment.toArray()).filter((e) => !e.deleted && key(e.fields.serial?.value) === k && (!mk || !e.fields.manufacturer?.value || key(e.fields.manufacturer.value).includes(mk) || mk.includes(key(e.fields.manufacturer.value))));
  }, [serial, maker], []);

  const reuse = async (id: string) => {
    const insp = await addEquipmentToMission(mission.id, id);
    toast("Fiche permanente reprise : antécédents et caractéristiques conservés");
    reset();
    onClose();
    nav(`/missions/${mission.id}/fiche/${insp.id}`);
  };

  const reset = () => {
    setTypeId("");
    setMaker("");
    setModel("");
    setSerial("");
    setLabel("");
    setLocation("");
    setPicked([]);
    setQ("");
  };

  const createNew = async (thenPlate: boolean) => {
    const type = typeId ? TYPE_BY_ID.get(typeId) : undefined;
    const name = label.trim() || `${type?.label ?? FAMILIES[family]} ${location.trim()}`.trim();
    const fields: Partial<Record<IdFieldKey, IdField>> = {};
    const put = (k: IdFieldKey, v: string) => v.trim() && (fields[k] = { value: v.trim(), source: "saisie", status: "confirme", updatedAt: nowIso() });
    put("manufacturer", maker);
    put("model", model);
    put("serial", serial);
    const eq = await createEquipment({ family: type?.legacy ?? family, typeId: type?.id, fields, label: name, location: location.trim() || undefined, companyId: mission.companyId, siteId: mission.siteId, demo: mission.demo });
    if (maker.trim()) identificationChanged(eq.id);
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
          <Select label="Type d'équipement" optional value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            <option value="">— Choisir plus tard —</option>
            {REF_FAMILIES.map((f) => (
              <optgroup key={f.id} label={`${f.letter}. ${f.label}`}>
                {REF_TYPES.filter((t) => t.family === f.id).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          {!typeId && <FamilySelect value={family} onChange={(v) => setFamily(v as Family)} />}
          <Input label="Désignation" optional hint="sinon le type ou la famille est utilisé" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. : Pont roulant atelier 2" />
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Fabricant" optional value={maker} onChange={(e) => setMaker(e.target.value)} placeholder="Ex. : Verlinde" />
            <Input label="Modèle" optional value={model} onChange={(e) => setModel(e.target.value)} />
            <Input label="N° de série" optional value={serial} onChange={(e) => setSerial(e.target.value)} />
          </div>
          {known.length > 0 && (
            <div className="rounded-xl border border-accent/50 bg-accent/10 p-3 grid gap-2" role="status">
              <p className="text-sm font-semibold">Équipement déjà connu avec ce n° de série</p>
              {known.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0">
                    {e.label}
                    <span className="text-xs text-fg-3">
                      {e.fields.manufacturer?.value ? ` · ${e.fields.manufacturer.value}` : ""}
                      {e.fields.model?.value ? ` ${e.fields.model.value}` : ""}
                      {e.lastInspectedAt ? ` · dernière inspection le ${formatDate(e.lastInspectedAt)}` : ""}
                      {already?.has(e.id) ? " · déjà dans la mission" : ""}
                    </span>
                  </span>
                  <Button size="sm" variant="primary" disabled={already?.has(e.id)} onClick={() => reuse(e.id)}>
                    Reprendre sa fiche
                  </Button>
                </div>
              ))}
              <p className="text-xs text-fg-3">Reprendre la fiche conserve l'historique, les anciennes valeurs et les antécédents. « Ajouter » créerait un second équipement.</p>
            </div>
          )}
          <Input label="Emplacement" optional value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Ex. : Hall B, travée 3" />
          <p className="text-xs text-fg-3">Avec un type, la fiche est composée selon ses organes et sa configuration. Fabricant et modèle déclenchent automatiquement la recherche de documentation.</p>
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
