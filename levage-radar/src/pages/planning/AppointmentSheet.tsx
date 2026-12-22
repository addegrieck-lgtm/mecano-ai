import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle } from "lucide-react";
import { Sheet, useConfirm, useToast } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { CompanySitePicker, MissionTypeSelect } from "@/components/domain/pickers";
import { db } from "@/db/db";
import { create, update } from "@/db/repo";
import { APPOINTMENT_STATUSES, type Appointment, type AppointmentStatus, type MissionType } from "@/db/types";
import { findConflicts } from "@/modules/planning";
import { usePrefs } from "@/app/preferences";
import { isoDate, minToTime, siteAddress, timeToMin } from "@/lib/util";

type Draft = Omit<Appointment, "id" | "createdAt" | "updatedAt">;

/** Création / modification d'une intervention, avec détection des conflits horaires. */
export function AppointmentSheet({ open, onClose, appointment, defaults }: { open: boolean; onClose: () => void; appointment?: Appointment; defaults?: Partial<Draft> }) {
  const { prefs } = usePrefs();
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();
  const blank = (): Draft => ({
    missionType: "VGP",
    status: "planifiee",
    date: isoDate(),
    start: "08:30",
    durationMin: prefs.defaultDuration,
    log: { pauses: [] },
    ...(Object.fromEntries(Object.entries(defaults ?? {}).filter(([, v]) => v !== undefined)) as Partial<Draft>),
  });
  const [d, setD] = useState<Draft>(appointment ?? blank());
  // Réinitialisation synchrone à l'ouverture (évite d'écraser une saisie déjà commencée).
  const openKey = open ? (appointment?.id ?? "new") : null;
  const [lastKey, setLastKey] = useState<string | null>(null);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (openKey) setD(appointment ?? blank());
  }

  const site = useLiveQuery(() => (d.siteId ? db.sites.get(d.siteId) : undefined), [d.siteId]);
  const company = useLiveQuery(() => (d.companyId ? db.companies.get(d.companyId) : undefined), [d.companyId]);
  const all = useLiveQuery(() => db.appointments.toArray(), [], []);
  const siteEquipment = useLiveQuery(async () => (d.siteId ? (await db.equipment.where("siteId").equals(d.siteId).toArray()).filter((e) => !e.deleted) : d.companyId ? (await db.equipment.where("companyId").equals(d.companyId).toArray()).filter((e) => !e.deleted) : []), [d.siteId, d.companyId], []);

  // Préremplissage depuis l'établissement (adresse, contact) sans écraser une saisie existante.
  useEffect(() => {
    if (!site) return;
    setD((x) => ({ ...x, address: x.address || siteAddress(site), contact: x.contact || site.contact, phone: x.phone || site.phone }));
  }, [site?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!company || site) return;
    setD((x) => ({ ...x, address: x.address || company.address, phone: x.phone || company.phone }));
  }, [company?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = d.start && d.durationMin ? minToTime(timeToMin(d.start) + d.durationMin) : d.end;
  const conflicts = useMemo(() => findConflicts({ ...d, id: appointment?.id ?? "nouveau", end }, all ?? []), [d, end, all, appointment?.id]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const save = async () => {
    if (conflicts.length) {
      const names = await Promise.all(conflicts.map(async (c) => `${(await db.companies.get(c.companyId ?? ""))?.name ?? c.title ?? "Intervention"} (${c.start}–${c.end ?? ""})`));
      const ok = await confirm({ title: "Conflit horaire", message: `Ce créneau chevauche : ${names.join(", ")}. Enregistrer quand même ? Les autres rendez-vous ne seront pas modifiés.`, confirmLabel: "Enregistrer malgré le conflit" });
      if (!ok) return;
    }
    const payload: Draft = { ...d, end, date: d.status === "a_planifier" && !d.date ? undefined : d.date };
    if (appointment) {
      await update<Appointment>("appointments", appointment.id, payload, { summary: "Intervention modifiée" });
      toast("Intervention mise à jour");
      onClose();
    } else {
      const a = await create<Appointment>("appointments", payload, "Intervention créée");
      toast("Intervention planifiée");
      onClose();
      nav(`/planning/intervention/${a.id}`);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={appointment ? "Modifier l'intervention" : "Nouvelle intervention"}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={save} disabled={!d.companyId && !d.title?.trim()}>
            {appointment ? "Enregistrer" : "Planifier"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <CompanySitePicker autoSelectSingleSite companyId={d.companyId} siteId={d.siteId} onChange={(c, s) => setD((x) => ({ ...x, companyId: c, siteId: s, address: s !== x.siteId || c !== x.companyId ? "" : x.address }))} />
        {!d.companyId && <Input label="Intitulé" hint="si aucune entreprise" value={d.title ?? ""} onChange={(e) => set("title", e.target.value)} placeholder="Ex. : visite de repérage" />}
        <Input label="Adresse d'intervention" hint={d.siteId ? "adresse de l'établissement" : undefined} value={d.address ?? ""} onChange={(e) => set("address", e.target.value)} placeholder="N°, rue, code postal, ville" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Contact" optional value={d.contact ?? ""} onChange={(e) => set("contact", e.target.value)} />
          <Input label="Téléphone" optional type="tel" value={d.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Input label="Date" type="date" value={d.date ?? ""} onChange={(e) => set("date", e.target.value || undefined)} className="col-span-2 sm:col-span-1" />
          <Input label="Début" type="time" value={d.start ?? ""} onChange={(e) => set("start", e.target.value || undefined)} />
          <Input label="Durée (min)" type="number" inputMode="numeric" min={15} step={15} value={d.durationMin ?? ""} onChange={(e) => set("durationMin", e.target.value ? Number(e.target.value) : undefined)} />
          <Input label="Fin estimée" value={end ?? "—"} readOnly tabIndex={-1} className="[&_input]:text-fg-2" />
        </div>
        {conflicts.length > 0 && (
          <div className="flex gap-2.5 rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm text-[#f0c264]">
            <AlertTriangle className="size-4 mt-0.5 shrink-0" />
            <span>Conflit horaire avec {conflicts.length} autre(s) intervention(s). Rien ne sera déplacé automatiquement.</span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <MissionTypeSelect value={d.missionType} onChange={(v: MissionType) => set("missionType", v)} />
          <Select label="Statut" value={d.status} onChange={(e) => set("status", e.target.value as AppointmentStatus)}>
            {Object.entries(APPOINTMENT_STATUSES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        {siteEquipment && siteEquipment.length > 0 && (
          <fieldset>
            <legend className="text-[13px] font-medium text-fg-2 mb-1.5">Équipements prévus</legend>
            <div className="grid sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
              {siteEquipment.map((e) => {
                const on = d.plannedEquipmentIds?.includes(e.id) ?? false;
                return (
                  <label key={e.id} className="flex items-center gap-2.5 rounded-lg border border-line px-3 h-11 text-sm cursor-pointer has-[:checked]:border-accent/60 has-[:checked]:bg-accent/8">
                    <input type="checkbox" className="accent-[var(--color-accent)] size-4" checked={on} onChange={() => set("plannedEquipmentIds", on ? d.plannedEquipmentIds!.filter((x) => x !== e.id) : [...(d.plannedEquipmentIds ?? []), e.id])} />
                    <span className="truncate">{e.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <Input label="Autres équipements prévus" optional value={d.plannedEquipment ?? ""} onChange={(e) => set("plannedEquipment", e.target.value)} placeholder="Ex. : 2 palans, 1 lot d'élingues" />
        <Textarea label="Notes" optional value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={2} />
      </div>
    </Sheet>
  );
}
