import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import type { Appointment, Company, Equipment, Inspection, Mission, Site } from "./types";

/** Requêtes réactives : l'interface se met à jour à chaque modification de la base locale. */

export const useCompanies = () => useLiveQuery(async () => (await db.companies.toArray()).filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name, "fr")), [], undefined);
export const useSites = (companyId?: string) =>
  useLiveQuery(async () => (companyId ? await db.sites.where("companyId").equals(companyId).toArray() : await db.sites.toArray()).filter((s) => !s.deleted).sort((a, b) => a.name.localeCompare(b.name, "fr")), [companyId], undefined);
export const useMissions = () => useLiveQuery(async () => (await db.missions.toArray()).filter((m) => !m.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)), [], undefined);
export const useEquipmentList = () => useLiveQuery(async () => (await db.equipment.toArray()).filter((e) => !e.deleted).sort((a, b) => a.label.localeCompare(b.label, "fr")), [], undefined);
export const useAppointments = () => useLiveQuery(async () => (await db.appointments.toArray()).filter((a) => !a.deleted), [], undefined);
export const useInspections = (missionId?: string) =>
  useLiveQuery(async () => (missionId ? await db.inspections.where("missionId").equals(missionId).toArray() : await db.inspections.toArray()).filter((i) => !i.deleted).sort((a, b) => a.order - b.order), [missionId], undefined);

export function useLookups() {
  return useLiveQuery(
    async () => {
      const [companies, sites, missions, equipment] = await Promise.all([db.companies.toArray(), db.sites.toArray(), db.missions.toArray(), db.equipment.toArray()]);
      return {
        company: new Map<string, Company>(companies.map((c) => [c.id, c])),
        site: new Map<string, Site>(sites.map((s) => [s.id, s])),
        mission: new Map<string, Mission>(missions.map((m) => [m.id, m])),
        equipment: new Map<string, Equipment>(equipment.map((e) => [e.id, e])),
      };
    },
    [],
    undefined,
  );
}

export type Lookups = NonNullable<ReturnType<typeof useLookups>>;
export type { Appointment, Inspection };
