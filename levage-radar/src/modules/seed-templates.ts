import type { ChecklistSection, ChecklistTemplate, Family } from "@/db/types";

/**
 * Modèles de checklists GÉNÉRIQUES fournis comme point de départ.
 * Ils ne constituent pas un référentiel : l'inspecteur les adapte (Bibliothèque technique)
 * aux procédures et référentiels autorisés qui lui sont applicables.
 */

type Def = [title: string, points: string[]];

function build(prefix: string, defs: Def[]): ChecklistSection[] {
  return defs.map(([title, points], i) => ({
    id: `${prefix}-s${i + 1}`,
    title,
    points: points.map((label, j) => ({ id: `${prefix}-s${i + 1}-p${j + 1}`, label })),
  }));
}

const DOCS: Def = ["Documents et identification", ["Plaque signalétique présente et lisible", "Marquage de la charge maximale d'utilisation visible", "Notice / documentation disponible sur site", "Identification de l'équipement cohérente avec le dossier"]];

const TEMPLATES: { id: string; name: string; family: Family | "toutes"; defs: Def[] }[] = [
  {
    id: "tpl-pont-roulant",
    name: "Pont roulant — modèle générique",
    family: "pont_roulant",
    defs: [
      DOCS,
      ["Structure", ["Poutres : état général, déformation apparente", "Sommiers et liaisons poutres/sommiers", "Soudures visibles", "Boulonnerie et fixations", "Passerelles, garde-corps, accès"]],
      ["Chemin de roulement", ["Rails et fixations", "Butées de fin de course", "Galets de translation"]],
      ["Mécanismes de levage", ["Treuil / palan : état général", "Câble ou chaîne : état apparent", "Moufle et crochet", "Linguet de sécurité du crochet", "Tambour et enroulement"]],
      ["Freinage", ["Frein de levage", "Frein de direction", "Frein de translation"]],
      ["Commandes et sécurité", ["Boîte à boutons / radiocommande : état et marquage", "Arrêt d'urgence", "Fins de course de levage", "Limiteur de charge (si équipé)", "Avertisseur sonore / lumineux (si équipé)"]],
      ["Électricité (examen visuel)", ["Ligne d'alimentation", "Câblage apparent et presse-étoupes"]],
      ["Essais applicables", ["Essais de fonctionnement à vide", "Essais selon procédure applicable (à déterminer)"]],
    ],
  },
  {
    id: "tpl-palan",
    name: "Palan — modèle générique",
    family: "palan",
    defs: [
      DOCS,
      ["Fixation et suspension", ["Point d'ancrage / chariot", "Crochet de suspension et linguet", "Boulonnerie"]],
      ["Organes de levage", ["Chaîne ou câble : état apparent", "Guide-chaîne / bac à chaîne", "Crochet de charge et linguet", "Noix / tambour"]],
      ["Freinage", ["Frein de levage"]],
      ["Commandes et sécurité", ["Boîte à boutons : état et marquage", "Arrêt d'urgence", "Fins de course", "Limiteur de charge (si équipé)"]],
      ["Essais applicables", ["Essais de fonctionnement à vide", "Essais selon procédure applicable (à déterminer)"]],
    ],
  },
  {
    id: "tpl-chariot",
    name: "Chariot élévateur — modèle générique",
    family: "chariot",
    defs: [
      DOCS,
      ["Châssis et structure", ["Châssis : état général", "Contrepoids et fixations", "Protège-conducteur", "Soudures visibles"]],
      ["Mât et tablier", ["Montants de mât", "Chaînes de levage et ancrages", "Galets de mât", "Tablier et fourches", "Verrouillage des fourches"]],
      ["Hydraulique", ["Vérins de levage et d'inclinaison", "Flexibles et raccords", "Absence de fuite apparente"]],
      ["Roues et direction", ["Pneumatiques / bandages", "Direction"]],
      ["Freinage", ["Frein de service", "Frein de stationnement"]],
      ["Commandes et sécurité", ["Leviers de commande et repérage", "Ceinture / système de retenue", "Avertisseur sonore", "Éclairage et signalisation (si équipé)", "Arrêt d'urgence (si équipé)"]],
      ["Essais applicables", ["Essais de fonctionnement", "Essais selon procédure applicable (à déterminer)"]],
    ],
  },
  {
    id: "tpl-accessoire",
    name: "Accessoire de levage — modèle générique",
    family: "accessoire",
    defs: [
      ["Identification", ["Marquage (CMU, identification) présent et lisible", "Correspondance avec le registre / certificat"]],
      ["État", ["Usure", "Déformation apparente", "Corrosion", "Fissure visible", "Échauffement / altération", "Organes de fermeture (linguet, axe, goupille)"]],
    ],
  },
  {
    id: "tpl-elingue",
    name: "Élingue — modèle générique",
    family: "elingue",
    defs: [
      ["Identification", ["Étiquette / marquage présent et lisible", "CMU et angle d'utilisation indiqués"]],
      ["État", ["Coupures, entailles, abrasion", "Coutures / sertissage / épissure", "Brins cassés (câble)", "Déformation des embouts et cosses", "Altération chimique ou thermique"]],
    ],
  },
  {
    id: "tpl-chaine",
    name: "Chaîne de levage — modèle générique",
    family: "chaine",
    defs: [
      ["Identification", ["Plaque / médaille d'identification", "Grade et CMU lisibles"]],
      ["État", ["Usure des maillons (mesure si nécessaire)", "Allongement", "Déformation, torsion", "Fissure visible", "Crochets et linguets", "Anneau de tête"]],
    ],
  },
  {
    id: "tpl-manille",
    name: "Manille — modèle générique",
    family: "manille",
    defs: [["Identification", ["Marquage CMU et fabricant lisible"]], ["État", ["Corps : usure, déformation", "Axe : filetage, déformation", "Goupille / dispositif d'arrêt", "Corrosion"]]],
  },
  {
    id: "tpl-engin",
    name: "Engin de chantier — modèle générique",
    family: "engin",
    defs: [
      DOCS,
      ["Structure", ["Châssis et superstructure", "Flèche / bras : état apparent", "Soudures visibles", "Axes et articulations"]],
      ["Hydraulique", ["Vérins", "Flexibles et raccords", "Absence de fuite apparente"]],
      ["Translation", ["Pneumatiques / chenilles", "Direction", "Stabilisateurs (si équipé)"]],
      ["Freinage", ["Frein de service", "Frein de stationnement"]],
      ["Commandes et sécurité", ["Poste de conduite", "Dispositifs de sécurité et limiteurs (si équipé)", "Avertisseurs et éclairage", "Arrêt d'urgence (si équipé)"]],
      ["Essais applicables", ["Essais de fonctionnement", "Essais selon procédure applicable (à déterminer)"]],
    ],
  },
  {
    id: "tpl-machine",
    name: "Machine industrielle — modèle générique",
    family: "machine",
    defs: [
      DOCS,
      ["Structure et fixations", ["Bâti : état général", "Ancrage au sol", "Fixations"]],
      ["Organes mécaniques", ["Transmission (courroies, chaînes, engrenages)", "Protecteurs des éléments mobiles", "Paliers et guidages"]],
      ["Hydraulique / pneumatique", ["Circuits et raccords", "Absence de fuite apparente"]],
      ["Commandes et sécurité", ["Organes de commande et repérage", "Arrêt d'urgence", "Dispositifs de protection (barrières, interverrouillages)", "Signalisation"]],
      ["Essais applicables", ["Contrôle fonctionnel des sécurités"]],
    ],
  },
  {
    id: "tpl-generique",
    name: "Équipement mécanique — modèle générique",
    family: "toutes",
    defs: [
      DOCS,
      ["Structure", ["État général", "Déformation apparente", "Soudures visibles", "Fixations"]],
      ["Organes mécaniques", ["Transmission", "Usure apparente"]],
      ["Commandes et sécurité", ["Commandes", "Dispositifs de sécurité"]],
      ["Essais applicables", ["Essais selon procédure applicable (à déterminer)"]],
    ],
  },
];

export const BUILTIN_TEMPLATE_IDS = TEMPLATES.map((t) => t.id);

export function builtinTemplates(): Omit<ChecklistTemplate, "createdAt" | "updatedAt">[] {
  return TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    family: t.family,
    builtin: true,
    reference: "Modèle générique fourni avec l'application — à adapter aux référentiels et procédures autorisés.",
    sections: build(t.id, t.defs),
  }));
}

/** Modèle le plus adapté à une famille (repli sur le modèle générique). */
export function templateFor(templates: ChecklistTemplate[], family: Family): ChecklistTemplate | undefined {
  const live = templates.filter((t) => !t.deleted);
  const parent: Partial<Record<Family, Family>> = { elingue: "accessoire", chaine: "accessoire", manille: "accessoire", levage: "palan" };
  return (
    live.find((t) => t.family === family && !t.builtin) ??
    live.find((t) => t.family === family) ??
    (parent[family] ? live.find((t) => t.family === parent[family]) : undefined) ??
    live.find((t) => t.family === "toutes")
  );
}
