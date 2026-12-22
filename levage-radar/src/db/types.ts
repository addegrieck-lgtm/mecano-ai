/**
 * Modèle de données de MECHANICAL INSPECTOR.
 *
 * Toutes les entités synchronisables héritent de `Base` : identifiant stable, horodatages,
 * suppression logique (pierre tombale) pour que la suppression se propage aux autres appareils,
 * et marqueur `demo` pour isoler les données fictives.
 */

export interface Base {
  id: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
  /** Donnée de démonstration fictive. */
  demo?: boolean;
}

// ---------------------------------------------------------------------------
// Entreprises et établissements
// ---------------------------------------------------------------------------

export interface Company extends Base {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  info?: string;
  notes?: string;
  lastViewedAt?: string;
}

export interface GeoPoint {
  lat: number;
  lon: number;
  /** Origine des coordonnées : jamais inventées. */
  source: "geocodage-osm" | "saisie-manuelle" | "position-appareil";
  label?: string;
  at: string;
}

export interface Site extends Base {
  companyId: string;
  name: string;
  address?: string;
  postalCode?: string;
  city?: string;
  contact?: string;
  phone?: string;
  access?: string;
  notes?: string;
  geo?: GeoPoint;
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

export const MISSION_TYPES = {
  VGP: "VGP",
  MES: "Vérification de mise en service",
  RES: "Vérification de remise en service",
  INSPECTION: "Inspection mécanique",
  AUTRE: "Autre mission",
} as const;
export type MissionType = keyof typeof MISSION_TYPES;

export const MISSION_STATUSES = {
  preparation: "En préparation",
  en_cours: "En cours",
  suspendue: "Suspendue",
  terminee: "Terminée",
  archivee: "Archivée",
} as const;
export type MissionStatus = keyof typeof MISSION_STATUSES;

export interface Mission extends Base {
  ref: string;
  companyId: string;
  siteId?: string;
  date: string; // AAAA-MM-JJ
  type: MissionType;
  typeOther?: string;
  inspector?: string;
  notes?: string;
  status: MissionStatus;
  appointmentId?: string;
  startedAt?: string;
  suspendedAt?: string;
  finishedAt?: string;
  lastOpenedAt?: string;
  /** Dernière fiche ouverte : reprise immédiate. */
  lastInspectionId?: string;
}

// ---------------------------------------------------------------------------
// Équipements
// ---------------------------------------------------------------------------

export const FAMILIES = {
  levage: "Appareil de levage",
  pont_roulant: "Pont roulant",
  palan: "Palan",
  chariot: "Chariot élévateur",
  accessoire: "Accessoire de levage",
  elingue: "Élingue",
  chaine: "Chaîne",
  manille: "Manille",
  engin: "Engin de chantier",
  machine: "Machine industrielle",
  divers: "Équipement mécanique divers",
} as const;
export type Family = keyof typeof FAMILIES;

export type FieldStatus = "confirme" | "a_confirmer" | "indisponible";
export type FieldSource = "saisie" | "ocr" | "documentation" | "historique";

/** Donnée d'identification traçable : valeur, origine, confiance, validation. */
export interface IdField {
  value: string;
  source: FieldSource;
  /** 0–100, uniquement pour une extraction automatique. */
  confidence?: number;
  status: FieldStatus;
  /** Référence de la source (photo de plaque, document, page…). */
  sourceRef?: string;
  updatedAt: string;
}

export const ID_FIELDS = {
  manufacturer: "Fabricant",
  brand: "Marque",
  model: "Modèle",
  type: "Type",
  serial: "Numéro de série",
  year: "Année",
  capacity: "Capacité nominale",
  voltage: "Tension",
  power: "Puissance",
  speed: "Vitesse",
  other: "Autres caractéristiques",
} as const;
export type IdFieldKey = keyof typeof ID_FIELDS;

export interface Equipment extends Base {
  family: Family;
  label: string;
  companyId?: string;
  siteId?: string;
  internalRef?: string;
  location?: string;
  fields: Partial<Record<IdFieldKey, IdField>>;
  /** Configuration (options, accessoires, particularités) utile au guide de contrôle. */
  configuration?: string;
  notes?: string;
  platePhotoId?: string;
  lastInspectedAt?: string;
}

// ---------------------------------------------------------------------------
// Checklists et fiches individuelles
// ---------------------------------------------------------------------------

export interface ChecklistPoint {
  id: string;
  label: string;
  help?: string;
}
export interface ChecklistSection {
  id: string;
  title: string;
  points: ChecklistPoint[];
}

export interface ChecklistTemplate extends Base {
  name: string;
  family: Family | "toutes";
  missionTypes?: MissionType[];
  sections: ChecklistSection[];
  builtin?: boolean;
  /** Référentiel ou procédure dont découle la liste (renseigné par l'inspecteur). */
  reference?: string;
}

export const POINT_STATES = {
  conforme: "Conforme",
  anomalie: "Anomalie",
  na: "Non applicable",
  a_controler: "À contrôler",
} as const;
export type PointState = keyof typeof POINT_STATES;

export interface PointResult {
  state: PointState;
  comment?: string;
  measure?: string;
  reference?: string;
  updatedAt: string;
}

export const INSPECTION_STATUSES = {
  a_faire: "À faire",
  en_cours: "En cours",
  terminee: "Terminée",
} as const;
export type InspectionStatus = keyof typeof INSPECTION_STATUSES;

/** Fiche individuelle : un équipement dans une mission. */
export interface Inspection extends Base {
  missionId: string;
  equipmentId: string;
  order: number;
  templateId?: string;
  templateName?: string;
  /** Copie figée de la checklist au moment de la création de la fiche. */
  sections: ChecklistSection[];
  results: Record<string, PointResult>;
  status: InspectionStatus;
  notes?: string;
  openSection?: string;
  startedAt?: string;
  finishedAt?: string;
}

// ---------------------------------------------------------------------------
// Observations
// ---------------------------------------------------------------------------

export const SEVERITIES = {
  info: "Information",
  attention: "Point d'attention",
  anomalie: "Anomalie",
} as const;
export type Severity = keyof typeof SEVERITIES;

export interface Observation extends Base {
  missionId: string;
  inspectionId: string;
  equipmentId: string;
  sectionId?: string;
  organ?: string;
  pointId?: string;
  text: string;
  severity: Severity;
  origin: "saisie" | "dictee" | "bibliotheque" | "reformulee";
  photoIds?: string[];
  /** Validée par l'inspecteur (obligatoire pour une dictée ou une reformulation). */
  validated: boolean;
}

export interface LibraryObservation extends Base {
  text: string;
  family: Family | "toutes";
  organ: string;
  anomalyType: string;
  nature: Severity;
  builtin?: boolean;
  favorite?: boolean;
  useCount?: number;
  lastUsedAt?: string;
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export interface PhotoSuggestion {
  label: string;
  detail?: string;
  confidence?: number;
  status: "proposee" | "validee" | "rejetee";
  provider: string;
}

export interface Photo extends Base {
  kind: "plaque" | "constat" | "general";
  /** Image originale (jamais modifiée). */
  blob: Blob;
  thumb: Blob;
  /** Copie annotée, distincte de l'original. */
  annotated?: Blob;
  width: number;
  height: number;
  caption?: string;
  equipmentId?: string;
  missionId?: string;
  inspectionId?: string;
  observationId?: string;
  pointId?: string;
  suggestions?: PhotoSuggestion[];
  takenAt: string;
  /** Copie réduite reçue par synchronisation (l'original est sur l'appareil d'origine). */
  syncReduced?: boolean;
}

// ---------------------------------------------------------------------------
// Documentation
// ---------------------------------------------------------------------------

export const DOC_KINDS = {
  notice_utilisation: "Notice d'utilisation",
  notice_maintenance: "Notice de maintenance",
  fiche_technique: "Fiche technique",
  schema: "Schéma mécanique",
  plan: "Plan",
  securite: "Instructions de sécurité",
  certificat: "Certificat / déclaration",
  autre: "Autre document",
} as const;
export type DocKind = keyof typeof DOC_KINDS;

export const MATCH_LEVELS = {
  exact: "Modèle exact",
  variante: "Variante à vérifier",
  gamme: "Gamme / famille",
  incertain: "Correspondance incertaine",
} as const;
export type MatchLevel = keyof typeof MATCH_LEVELS;

export interface DocumentRef extends Base {
  title: string;
  kind: DocKind;
  manufacturer?: string;
  model?: string;
  equipmentIds: string[];
  /** Source déclarée : constructeur, distributeur, client… */
  source?: string;
  url?: string;
  consultedAt?: string;
  matchLevel: MatchLevel;
  variantNote?: string;
  file?: Blob;
  fileName?: string;
  pageCount?: number;
  /** Texte extrait page par page (recherche plein texte). */
  pagesText?: string[];
  notes?: string;
  /** Fichier trop volumineux pour la synchronisation : disponible sur l'appareil d'origine. */
  fileOnOtherDevice?: boolean;
}

// ---------------------------------------------------------------------------
// Essais
// ---------------------------------------------------------------------------

export const TEST_KINDS = {
  statique: "Essai statique",
  dynamique: "Essai dynamique",
  fonctionnement: "Essai de fonctionnement",
  controle_fonctionnel: "Contrôle fonctionnel",
} as const;
export type TestKind = keyof typeof TEST_KINDS;

export const TEST_STATUSES = {
  a_determiner: "Applicabilité à déterminer",
  applicable: "Applicable — à réaliser",
  realise: "Réalisé",
  non_realise: "Non réalisé",
  non_applicable: "Non applicable",
} as const;
export type TestStatus = keyof typeof TEST_STATUSES;

/** Coefficient d'essai documenté par l'inspecteur dans la bibliothèque technique. */
export interface Coefficient extends Base {
  label: string;
  value: number;
  family: Family | "toutes";
  missionType?: MissionType;
  testKind: TestKind;
  /** Texte, procédure ou notice dont il est issu. Obligatoire. */
  source: string;
  reference?: string;
  referenceDate?: string;
  status: "verifie" | "a_confirmer";
  notes?: string;
}

export interface TestCalculation {
  capacity: number;
  capacityUnit: string;
  coefficientId: string;
  coefficient: number;
  formula: string;
  result: number;
  unit: string;
  source: string;
  referenceDate?: string;
  /** Toujours « à confirmer » tant que l'inspecteur ne l'a pas validé. */
  validation: "a_confirmer" | "valide";
  computedAt: string;
}

export interface TestRecord extends Base {
  missionId: string;
  inspectionId: string;
  equipmentId: string;
  kind: TestKind;
  status: TestStatus;
  applicabilityNote?: string;
  calculation?: TestCalculation;
  appliedLoad?: string;
  appliedUnit?: string;
  observedResult?: string;
  conditions?: string;
  performedAt?: string;
  comments?: string;
  photoIds?: string[];
}

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

export const APPOINTMENT_STATUSES = {
  a_planifier: "À planifier",
  planifiee: "Planifiée",
  confirmee: "Confirmée",
  en_deplacement: "En déplacement",
  sur_place: "Sur place",
  en_cours: "En cours",
  terminee: "Terminée",
  reportee: "Reportée",
  annulee: "Annulée",
} as const;
export type AppointmentStatus = keyof typeof APPOINTMENT_STATUSES;

export interface TimeLog {
  departedAt?: string;
  arrivedAt?: string;
  startedAt?: string;
  pauses: { from: string; to?: string }[];
  finishedAt?: string;
}

export interface Appointment extends Base {
  companyId?: string;
  siteId?: string;
  title?: string;
  address?: string;
  contact?: string;
  phone?: string;
  date?: string; // AAAA-MM-JJ (absent si « à planifier »)
  start?: string; // HH:mm
  end?: string; // HH:mm
  durationMin?: number;
  missionType: MissionType;
  plannedEquipment?: string;
  plannedEquipmentIds?: string[];
  notes?: string;
  status: AppointmentStatus;
  missionId?: string;
  tourOrder?: number;
  log: TimeLog;
  remindersSent?: string[];
}

// ---------------------------------------------------------------------------
// Divers
// ---------------------------------------------------------------------------

export interface AuditEntry {
  id: string;
  at: string;
  entity: string;
  entityId: string;
  action: "creation" | "modification" | "suppression" | "restauration" | "statut" | "export" | "synchronisation" | "import";
  summary: string;
}

export interface Conflict {
  id: string;
  at: string;
  table: string;
  recordId: string;
  /** Version locale écartée lors de la synchronisation (conservée pour restauration). */
  localVersion: string;
  resolved?: boolean;
}

export interface Setting {
  key: string;
  value: unknown;
}
