import type { Family } from "@/db/types";

/**
 * Référentiel technique : Famille → Type → Configuration → Organes → Points de contrôle.
 * Le contenu préchargé est livré avec l'application (disponible hors connexion) ; les ajouts de
 * l'inspecteur sont enregistrés dans la base locale et synchronisés.
 */

export const METHODS = {
  visuel: "Examen visuel",
  detaille: "Examen détaillé",
  fonctionnement: "Essai de fonctionnement",
  mesure: "Mesure",
  essai: "Essai spécifique",
  documentaire: "Vérification documentaire",
  montage: "Contrôle de montage",
  securite: "Contrôle des dispositifs de sécurité",
} as const;
export type Method = keyof typeof METHODS;

/** Nature d'un point : jamais « réglementaire » sans texte cité. */
export const NATURES = {
  reglementaire: "Réglementaire",
  constructeur: "Constructeur",
  complementaire: "Technique complémentaire",
} as const;
export type Nature = keyof typeof NATURES;

/** Statut de toute donnée du référentiel. */
export const DATA_STATUSES = {
  officielle: "Confirmée par une source officielle",
  fiable: "Confirmée par une autre source fiable",
  a_confirmer: "À confirmer",
  probable: "Correspondance probable",
  non_disponible: "Non disponible",
  non_applicable: "Non applicable",
  saisie: "Saisie manuellement",
  validee: "Validée par l'inspecteur",
} as const;
export type DataStatus = keyof typeof DATA_STATUSES;

export const COMPONENT_GROUPS = [
  "Identification et documents",
  "Structure",
  "Mât et tablier",
  "Transmission",
  "Hydraulique",
  "Levage",
  "Mobilité",
  "Plate-forme de travail",
  "Sécurité et commandes",
  "Énergie et électricité",
  "Poste de conduite",
  "Accessoire",
  "Machine",
] as const;
export type ComponentGroup = (typeof COMPONENT_GROUPS)[number];

/** Condition de présence : l'option de configuration doit valoir l'une des valeurs listées. */
export interface Condition {
  option: string;
  in: string[];
}

export interface RefPoint {
  id: string;
  label: string;
  method: Method;
  description?: string;
  anomalies?: string[];
  /** Conditions de configuration (toutes doivent être vraies). */
  when?: Condition[];
  nature?: Nature;
  /** Référence documentaire éventuelle (texte, notice) : jamais déduite. */
  reference?: string;
}

export interface RefComponent {
  id: string;
  label: string;
  group: ComponentGroup;
  points: RefPoint[];
  when?: Condition[];
}

export interface RefOption {
  id: string;
  label: string;
  choices: { id: string; label: string }[];
}

export interface RefFamily {
  id: string;
  label: string;
  letter: string;
}

export interface RefType {
  id: string;
  family: string;
  label: string;
  /** Famille de l'application historique (compatibilité des fiches existantes). */
  legacy: Family;
  /** Options de configuration à renseigner pour ce type. */
  options: string[];
  /** Valeurs imposées par le type (considérées comme confirmées). */
  fixed?: Record<string, string>;
  components: string[];
  /** Références réglementaires susceptibles de s'appliquer — à vérifier par l'inspecteur. */
  regulatory?: string[];
  note?: string;
  /** Contenu livré avec l'application ou ajouté par l'inspecteur. */
  builtin?: boolean;
}

/** Valeur de configuration d'un équipement précis. */
export interface ConfigValue {
  value: string;
  status: "confirme" | "a_confirmer";
  updatedAt: string;
}
export type EquipmentConfig = Record<string, ConfigValue>;
