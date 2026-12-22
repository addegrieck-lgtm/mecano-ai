import type { LibraryObservation } from "@/db/types";

/**
 * Formulations préintégrées : constats types rédigés de façon neutre, à adapter.
 * Elles ne qualifient pas la conformité ; l'inspecteur décide de leur usage.
 */
type Row = [family: LibraryObservation["family"], organ: string, anomalyType: string, nature: LibraryObservation["nature"], text: string];

const ROWS: Row[] = [
  ["toutes", "Structure", "Corrosion", "attention", "Corrosion superficielle constatée sur [élément], sans perte de section apparente."],
  ["toutes", "Structure", "Corrosion", "anomalie", "Corrosion avancée constatée sur [élément], avec perte de matière apparente."],
  ["toutes", "Structure", "Déformation", "anomalie", "Déformation apparente constatée sur [élément]."],
  ["toutes", "Structure", "Fissure", "anomalie", "Fissure visible constatée sur [élément], au niveau de [localisation]."],
  ["toutes", "Fixations", "Desserrage", "anomalie", "Boulonnerie desserrée constatée sur [élément]."],
  ["toutes", "Fixations", "Manque", "anomalie", "Élément de fixation manquant sur [élément]."],
  ["toutes", "Documents et identification", "Marquage", "anomalie", "Plaque signalétique absente ou illisible."],
  ["toutes", "Documents et identification", "Marquage", "anomalie", "Marquage de la charge maximale d'utilisation absent ou illisible."],
  ["toutes", "Documents et identification", "Documentation", "attention", "Notice d'instructions non présentée lors de la vérification."],
  ["toutes", "Commandes et sécurité", "Fonctionnement", "anomalie", "Arrêt d'urgence inopérant lors de l'essai de fonctionnement."],
  ["toutes", "Commandes et sécurité", "Marquage", "attention", "Repérage des commandes partiellement effacé."],
  ["toutes", "Hydraulique", "Fuite", "anomalie", "Fuite d'huile constatée au niveau de [élément]."],
  ["toutes", "Hydraulique", "Usure", "attention", "Flexible hydraulique présentant des traces d'usure extérieure."],
  ["pont_roulant", "Mécanismes de levage", "Usure", "anomalie", "Câble de levage présentant des fils cassés visibles."],
  ["pont_roulant", "Mécanismes de levage", "Manque", "anomalie", "Linguet de sécurité du crochet absent ou inopérant."],
  ["pont_roulant", "Chemin de roulement", "Manque", "anomalie", "Butée de fin de course absente sur [côté]."],
  ["palan", "Organes de levage", "Usure", "attention", "Chaîne de levage présentant une usure apparente à mesurer."],
  ["palan", "Commandes et sécurité", "Fonctionnement", "anomalie", "Fin de course haut inopérant lors de l'essai de fonctionnement."],
  ["chariot", "Mât et tablier", "Usure", "attention", "Usure apparente du talon des fourches, mesure à réaliser."],
  ["chariot", "Mât et tablier", "Manque", "anomalie", "Dispositif de verrouillage d'une fourche absent ou inopérant."],
  ["chariot", "Roues et direction", "Usure", "attention", "Bandages présentant une usure prononcée."],
  ["chariot", "Freinage", "Fonctionnement", "anomalie", "Frein de stationnement n'assurant pas l'immobilisation lors de l'essai."],
  ["elingue", "État", "Coupure", "anomalie", "Élingue textile présentant une coupure de la gaine."],
  ["elingue", "Identification", "Marquage", "anomalie", "Étiquette d'identification de l'élingue absente ou illisible."],
  ["chaine", "État", "Déformation", "anomalie", "Maillon déformé constaté sur la chaîne."],
  ["manille", "État", "Manque", "anomalie", "Goupille de l'axe de manille absente."],
];

export function builtinLibrary(): Omit<LibraryObservation, "createdAt" | "updatedAt">[] {
  return ROWS.map(([family, organ, anomalyType, nature, text], i) => ({
    id: `lib-${i + 1}`,
    family,
    organ,
    anomalyType,
    nature,
    text,
    builtin: true,
  }));
}
