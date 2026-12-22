import type { DataStatus, EquipmentConfig, Method, Nature } from "@/modules/referential/model";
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
  span: "Portée",
  liftHeight: "Hauteur de levage",
  mass: "Masse",
  other: "Autres caractéristiques",
} as const;
export type IdFieldKey = keyof typeof ID_FIELDS;

export interface FieldHistoryEntry {
  key: IdFieldKey;
  value: string;
  source: FieldSource;
  status: FieldStatus;
  sourceRef?: string;
  /** Date à laquelle la valeur avait été enregistrée, et date de son remplacement. */
  since: string;
  replacedAt: string;
}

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
  /** Type du référentiel technique (ex. « pont_bipoutre »). */
  typeId?: string;
  /** Configuration : chaque option porte sa valeur et son statut (confirmée / à confirmer). */
  config?: EquipmentConfig;
  /** Fabricant et modèle du catalogue (identifiants), quand la correspondance est établie. */
  manufacturerId?: string;
  modelId?: string;
  modelMatch?: "exact" | "probable" | "a_confirmer";
  /** Anciennes valeurs d'identification : rien n'est écrasé sans trace. */
  fieldHistory?: FieldHistoryEntry[];
}

// ---------------------------------------------------------------------------
// Checklists et fiches individuelles
// ---------------------------------------------------------------------------

export interface ChecklistPoint {
  id: string;
  label: string;
  help?: string;
  /** Champs issus du référentiel technique (fiches générées). */
  method?: Method;
  nature?: Nature;
  anomalies?: string[];
  /** Présence de l'organe ou du point à confirmer (configuration non confirmée). */
  uncertain?: boolean;
  refId?: string;
  reference?: string;
}
export interface ChecklistSection {
  id: string;
  title: string;
  points: ChecklistPoint[];
  componentId?: string;
  group?: string;
  uncertain?: boolean;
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
  /** Fiche générée à partir du référentiel : type et configuration au moment de la génération. */
  generated?: { typeId: string; config: EquipmentConfig; at: string; excluded: { id: string; label: string }[] };
  /** Antécédents de l'équipement (inspection précédente) : historique, jamais constats du jour. */
  antecedents?: { inspectionId: string; missionRef: string; date: string; items: { label: string; comment?: string }[]; observations: string[] };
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
  manuel_operateur: "Manuel opérateur",
  manuel_service: "Manuel de service / réparation",
  pieces: "Catalogue de pièces détachées",
  schema_hydraulique: "Schéma hydraulique",
  schema_electrique: "Schéma électrique",
  abaque: "Tableau de charges / diagramme de capacité",
  reglage: "Instructions de réglage",
  bulletin: "Bulletin technique / note de service",
  catalogue_commercial: "Catalogue commercial (non technique)",
  autre: "Autre document",
} as const;
/** Documents directement utiles à la vérification (mis en avant). */
export const DOC_KINDS_VERIFICATION: DocKind[] = ["notice_utilisation", "manuel_operateur", "notice_maintenance", "abaque", "securite", "reglage", "bulletin"];

export const DOC_ACCESS = {
  enregistre: "Enregistré sur l'appareil",
  lien: "Lien seulement (non téléchargé)",
  compte_requis: "Accès sur compte constructeur",
  inaccessible: "Inaccessible",
  trop_volumineux: "Trop volumineux pour le téléchargement automatique",
} as const;
export type DocAccess = keyof typeof DOC_ACCESS;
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
  // --- Bibliothèque documentaire enrichie --------------------------------------------
  manufacturerId?: string;
  modelId?: string;
  variant?: string;
  language?: string;
  revision?: string;
  publishedAt?: string;
  downloadedAt?: string;
  /** Empreinte SHA-256 du fichier original (détection des doublons). */
  sha256?: string;
  size?: number;
  format?: string;
  access?: DocAccess;
  accessReason?: string;
  /** Pages utiles repérées (automatiquement ou par l'inspecteur). */
  usefulPages?: { page: number; label: string; auto?: boolean }[];
  /** Regroupe les versions d'un même document ; aucune version n'est supprimée automatiquement. */
  versionGroup?: string;
  supersededBy?: string;
  /** Trouvé par la recherche automatique : requête et score de correspondance. */
  autoFound?: { query: string; score: number; reasons: string[]; provider: string; at: string };
  /** Pages sans texte (scannées) lues par OCR. */
  ocrPages?: number[];
}

// ---------------------------------------------------------------------------
// Catalogue technique : fabricants, modèles, extractions, journal
// ---------------------------------------------------------------------------

export interface Manufacturer extends Base {
  name: string;
  aliases: string[];
  brands: string[];
  /** Familles du référentiel (A–G) où le fabricant est présent. */
  families: string[];
  website?: string;
  portals?: { label: string; url: string; account: boolean }[];
  status: DataStatus;
  source?: string;
  builtin?: boolean;
}

export interface SpecValue {
  key: string;
  label: string;
  value: string;
  unit?: string;
  source: string;
  documentId?: string;
  page?: number;
  quote?: string;
  status: DataStatus;
  at: string;
}

export interface EquipmentModel extends Base {
  manufacturerId: string;
  brand?: string;
  name: string;
  reference?: string;
  typeId?: string;
  variant?: string;
  period?: string;
  aliases?: string[];
  specs: SpecValue[];
  status: DataStatus;
  sources: { label: string; url?: string; at: string }[];
  /** Dernière recherche documentaire automatique. */
  docSearchAt?: string;
}

export const EXTRACTION_KINDS = {
  caracteristique: "Caractéristique technique",
  limite: "Limite d'utilisation",
  securite: "Dispositif de sécurité",
  maintenance: "Instruction de maintenance",
  controle: "Contrôle recommandé",
  usure: "Critère d'usure / remplacement",
  essai: "Condition d'essai",
  reglage: "Instruction de réglage",
  attention: "Point d'attention",
} as const;
export type ExtractionKind = keyof typeof EXTRACTION_KINDS;

export interface Extraction extends Base {
  documentId: string;
  modelId?: string;
  kind: ExtractionKind;
  label: string;
  value?: string;
  unit?: string;
  page: number;
  /** Passage d'origine, cité mot pour mot. */
  quote: string;
  confidence: number;
  /** « verifiee_texte » : le passage a été retrouvé tel quel à la page indiquée. */
  status: "proposee" | "verifiee_texte" | "validee" | "rejetee";
  provider: string;
}

export interface RefPointCustom extends Base {
  typeId?: string;
  /** Point propre à un modèle (issu de sa notice) : ajouté aux seules fiches de ce modèle. */
  modelId?: string;
  componentId: string;
  label: string;
  method: Method;
  nature: Nature;
  anomalies?: string[];
  reference?: string;
  documentId?: string;
  page?: number;
  status: DataStatus;
}

export const JOURNAL_KINDS = {
  recherche: "Recherche",
  telechargement: "Téléchargement",
  extraction: "Extraction",
  classement: "Classement",
  enrichissement: "Enrichissement",
  doublon: "Doublon",
  version: "Nouvelle version",
  migration: "Migration",
  erreur: "Erreur",
} as const;

export interface JournalEntry extends Base {
  at: string;
  kind: keyof typeof JOURNAL_KINDS;
  summary: string;
  detail?: string;
  entity?: string;
  entityId?: string;
  url?: string;
  result: "ok" | "a_confirmer" | "echec" | "ignore";
}

/** Tâche de la file d'automatisation (propre à l'appareil, non synchronisée). */
export interface Job {
  id: string;
  kind: "catalog_match" | "doc_search" | "doc_fetch" | "doc_text" | "doc_analyze" | "version_check";
  /** Clé d'unicité : une même tâche n'est jamais empilée deux fois. */
  key: string;
  payload: Record<string, unknown>;
  status: "en_attente" | "en_cours" | "termine" | "echec";
  attempts: number;
  notBefore?: string;
  createdAt: string;
  updatedAt: string;
  error?: string;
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
