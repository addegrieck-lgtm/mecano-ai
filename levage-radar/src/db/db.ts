import Dexie, { type EntityTable } from "dexie";
import type {
  Appointment,
  AuditEntry,
  ChecklistTemplate,
  Coefficient,
  Company,
  Conflict,
  DocumentRef,
  Equipment,
  Inspection,
  LibraryObservation,
  Mission,
  Observation,
  Photo,
  Setting,
  Site,
  TestRecord,
} from "./types";

/** Enregistrement modifié localement, en attente d'envoi au serveur de synchronisation. */
export interface OutboxEntry {
  key: string; // `${table}:${id}`
  table: SyncTable;
  id: string;
  at: string;
}

export class InspectorDB extends Dexie {
  companies!: EntityTable<Company, "id">;
  sites!: EntityTable<Site, "id">;
  missions!: EntityTable<Mission, "id">;
  equipment!: EntityTable<Equipment, "id">;
  inspections!: EntityTable<Inspection, "id">;
  observations!: EntityTable<Observation, "id">;
  library!: EntityTable<LibraryObservation, "id">;
  photos!: EntityTable<Photo, "id">;
  documents!: EntityTable<DocumentRef, "id">;
  tests!: EntityTable<TestRecord, "id">;
  coefficients!: EntityTable<Coefficient, "id">;
  templates!: EntityTable<ChecklistTemplate, "id">;
  appointments!: EntityTable<Appointment, "id">;
  audit!: EntityTable<AuditEntry, "id">;
  conflicts!: EntityTable<Conflict, "id">;
  settings!: EntityTable<Setting, "key">;
  outbox!: EntityTable<OutboxEntry, "key">;

  constructor(name = "mechanical-inspector") {
    super(name);
    this.version(1).stores({
      companies: "id, name, updatedAt, lastViewedAt",
      sites: "id, companyId, updatedAt",
      missions: "id, ref, companyId, siteId, date, status, appointmentId, updatedAt",
      equipment: "id, family, companyId, siteId, updatedAt, lastInspectedAt",
      inspections: "id, missionId, equipmentId, updatedAt",
      observations: "id, missionId, inspectionId, equipmentId, updatedAt",
      library: "id, family, organ, updatedAt, lastUsedAt",
      photos: "id, equipmentId, missionId, inspectionId, observationId, updatedAt",
      documents: "id, *equipmentIds, manufacturer, model, updatedAt",
      tests: "id, missionId, inspectionId, equipmentId, updatedAt",
      coefficients: "id, family, updatedAt",
      templates: "id, family, updatedAt",
      appointments: "id, date, companyId, siteId, missionId, status, updatedAt",
      audit: "id, at, entity, entityId",
      conflicts: "id, at, resolved",
      settings: "key",
      outbox: "key, table, at",
    });
  }
}

export const SYNC_TABLES = [
  "companies",
  "sites",
  "missions",
  "equipment",
  "inspections",
  "observations",
  "library",
  "photos",
  "documents",
  "tests",
  "coefficients",
  "templates",
  "appointments",
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export let db = new InspectorDB();

/** Réservé aux tests : base isolée. */
export function useTestDb(name: string) {
  db = new InspectorDB(name);
  return db;
}
