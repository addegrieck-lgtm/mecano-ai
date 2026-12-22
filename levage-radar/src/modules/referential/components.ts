import type { Condition, Method, RefComponent, RefPoint, ComponentGroup } from "./model";

/**
 * Bibliothèque des organes et points de contrôle préchargés.
 * Contenu technique général, rédigé pour l'aide à l'examen : nature « technique complémentaire »
 * tant qu'aucun texte ou notice n'est cité. Aucun critère chiffré (usure, tolérance) n'est donné :
 * ils relèvent de la notice du fabricant ou du texte applicable.
 */

type P = [label: string, method: Method, anomalies?: string[], when?: Condition[]];

const when = (option: string, ...values: string[]): Condition[] => [{ option, in: values }];

function C(id: string, label: string, group: ComponentGroup, points: P[], cond?: Condition[]): RefComponent {
  return {
    id,
    label,
    group,
    when: cond,
    points: points.map(([l, method, anomalies, w], i): RefPoint => ({ id: `${id}.${i + 1}`, label: l, method, anomalies, when: w })),
  };
}

const PNEUS = when("mobilite", "pneus");
const BANDAGES = when("mobilite", "bandages");
const THERMIQUE = when("energie", "thermique");
const ELECTRIQUE = when("energie", "electrique");

export const COMPONENTS: RefComponent[] = [
  // --- Identification et documents -------------------------------------------------------
  C("doc_marquage", "Plaque et marquages", "Identification et documents", [
    ["Plaque constructeur présente, fixée et lisible", "visuel", ["Plaque absente", "Plaque illisible", "Plaque non fixée"]],
    ["Marquage de conformité présent (CE ou ancien marquage selon l'année)", "documentaire", ["Marquage absent", "Marquage incohérent avec l'année"]],
    ["Concordance entre la plaque et l'équipement présenté (modèle, n° de série)", "documentaire", ["Plaque non concordante"]],
  ]),
  C("doc_cmu", "Charge maximale d'utilisation", "Identification et documents", [
    ["CMU affichée de façon visible et lisible sur l'appareil", "visuel", ["CMU non affichée", "CMU illisible", "CMU contradictoire avec la plaque"]],
    ["Concordance de la CMU affichée avec la plaque et la notice", "documentaire", ["Écart entre CMU affichée et plaque"]],
  ]),
  C("doc_abaque", "Abaque / tableau de charges", "Identification et documents", [
    ["Abaque de charges présent au poste de conduite et lisible", "visuel", ["Abaque absent", "Abaque illisible", "Abaque d'une autre configuration"]],
    ["Abaque correspondant à la configuration montée (flèche, contrepoids, équipement)", "documentaire", ["Abaque non adapté à la configuration"]],
  ]),
  C("doc_dossier", "Documents de l'équipement", "Identification et documents", [
    ["Notice d'instructions du fabricant disponible", "documentaire", ["Notice absente", "Notice d'un autre modèle"]],
    ["Carnet de maintenance / registre tenu à jour", "documentaire", ["Carnet absent", "Carnet non tenu à jour"]],
    ["Rapport de la vérification précédente disponible ; suites données aux observations", "documentaire", ["Rapport précédent absent", "Observations antérieures non levées"]],
  ]),

  // --- Structure --------------------------------------------------------------------------
  C("str_chassis", "Châssis / bâti", "Structure", [
    ["Déformation, choc, corrosion du châssis", "visuel", ["Déformation", "Trace de choc", "Corrosion avancée"]],
    ["Soudures : fissures ou reprises visibles", "detaille", ["Fissure de soudure", "Reprise de soudure non documentée"]],
    ["Boulonnerie et fixations : présence et serrage apparent", "montage", ["Boulon manquant", "Desserrage apparent"]],
  ]),
  C("str_poutres", "Poutres et sommiers", "Structure", [
    ["Poutre(s) : déformation, flèche apparente, chocs", "visuel", ["Déformation", "Flèche apparente", "Trace de choc"]],
    ["Assemblages poutres / sommiers : boulonnerie, soudures", "detaille", ["Boulonnerie desserrée", "Fissure"]],
    ["Passerelles, garde-corps et accès d'entretien", "visuel", ["Garde-corps absent ou détérioré", "Plancher dégradé"]],
  ]),
  C("str_chemin", "Chemin de roulement", "Structure", [
    ["Rails : fixation, alignement apparent, usure", "visuel", ["Fixation défaillante", "Usure", "Défaut d'alignement apparent"]],
    ["Jonctions de rails", "visuel", ["Décalage aux jonctions", "Éclisse défaillante"]],
    ["Butées d'extrémité présentes et fixées", "visuel", ["Butée absente", "Butée déformée"]],
    ["Structure porteuse du chemin (consoles, poteaux) : état apparent", "visuel", ["Déformation", "Fixation défaillante"]],
  ]),
  C("str_fut", "Fût, potence et ancrages", "Structure", [
    ["Fût ou fixation murale : état, ancrages, scellements", "visuel", ["Ancrage défaillant", "Fissure du support", "Corrosion"]],
    ["Bras de potence : déformation, soudures", "visuel", ["Déformation", "Fissure"]],
    ["Pivot / articulation d'orientation : jeu, butées de rotation", "fonctionnement", ["Jeu anormal", "Butée absente"]],
  ]),
  C("str_fleche", "Flèche / bras", "Structure", [
    ["Flèche ou bras : déformation, fissures, soudures", "detaille", ["Déformation", "Fissure", "Soudure reprise"]],
    ["Éléments télescopiques : patins de glissement, jeu, usure", "visuel", ["Jeu anormal", "Patins usés"], when("fleche", "telescopique")],
    ["Axes d'articulation de flèche : jeu, arrêts d'axe", "visuel", ["Jeu anormal", "Arrêt d'axe absent"]],
  ]),
  C("str_axes", "Axes, goupilles et articulations", "Structure", [
    ["Axes : jeu, usure, migration", "visuel", ["Jeu anormal", "Axe migré", "Usure"]],
    ["Arrêts d'axes, goupilles, circlips présents", "visuel", ["Goupille absente", "Arrêt d'axe absent"]],
    ["Graissage des articulations", "visuel", ["Défaut de graissage"]],
  ]),
  C("str_contrepoids", "Contrepoids / lest", "Structure", [
    ["Contrepoids : présence, fixation, intégrité", "visuel", ["Fixation défaillante", "Contrepoids incomplet"]],
  ]),
  C("str_tourelle", "Tourelle et couronne d'orientation", "Structure", [
    ["Couronne d'orientation : jeu, bruit, boulonnerie de fixation", "detaille", ["Jeu anormal", "Boulon manquant ou desserré"]],
    ["Frein ou blocage d'orientation", "fonctionnement", ["Blocage inefficace"]],
  ]),
  C("str_protection", "Structure de protection du conducteur", "Structure", [
    ["Protège-conducteur / cabine (ROPS / FOPS selon l'équipement) : intégrité, fixation", "visuel", ["Déformation", "Fixation défaillante", "Modification non documentée"]],
  ]),
  C("str_equipement_travail", "Équipement de travail (godet, attache rapide)", "Structure", [
    ["Godet / outil : fissures, usure des lames et dents", "visuel", ["Fissure", "Dent manquante"]],
    ["Attache rapide : verrouillage et sécurité de verrouillage", "securite", ["Verrouillage défaillant", "Indicateur de verrouillage absent"]],
    ["Crochet ou point de levage de l'équipement (si utilisé en manutention)", "visuel", ["Point de levage non marqué", "Déformation"], when("manutention", "oui")],
  ]),

  C("str_levage_engin", "Utilisation en levage de charges", "Structure", [
    ["Point d'accrochage / crochet de l'engin : CMU marquée, linguet", "visuel", ["CMU non marquée", "Linguet absent"]],
    ["Tableau des charges en manutention disponible au poste", "documentaire", ["Tableau absent"]],
    ["Dispositif d'alarme / limitation de surcharge en manutention (si prévu)", "securite", ["Inopérant"]],
    ["Clapets de sécurité sur les vérins de flèche et de balancier", "securite", ["Clapet absent"]],
  ], when("manutention", "oui")),

  // --- Mât et tablier -------------------------------------------------------------------------
  C("mat_montants", "Mât", "Mât et tablier", [
    ["Montants de mât : déformation, fissures, soudures", "detaille", ["Déformation", "Fissure"]],
    ["Galets et patins de mât : état, jeu", "visuel", ["Galet usé", "Jeu anormal"]],
    ["Chaînes de levage du mât : allongement apparent, lubrification, ancrages", "visuel", ["Allongement apparent", "Défaut de lubrification", "Ancrage défaillant"]],
    ["Inclinaison du mât : fonctionnement, maintien", "fonctionnement", ["Dérive d'inclinaison"]],
  ]),
  C("mat_fourches", "Tablier et fourches", "Mât et tablier", [
    ["Fourches : fissures au talon, déformation, usure de la lame", "detaille", ["Fissure au talon", "Fourche déformée", "Usure importante"]],
    ["Hauteur des pointes de fourches (écart entre les deux)", "mesure", ["Écart de hauteur entre fourches"]],
    ["Verrous de fourches présents et efficaces", "visuel", ["Verrou absent", "Verrou inefficace"]],
    ["Tablier et dosseret / grille de protection de charge", "visuel", ["Dosseret absent", "Déformation"]],
  ]),

  // --- Transmission -------------------------------------------------------------------------
  C("tr_moteur", "Moteur", "Transmission", [
    ["Moteur : fixation, bruits ou échauffement anormaux en fonctionnement", "fonctionnement", ["Bruit anormal", "Échauffement anormal"]],
    ["Fuites (huile, carburant, liquide de refroidissement)", "visuel", ["Fuite d'huile", "Fuite de carburant", "Fuite de liquide de refroidissement"], THERMIQUE],
    ["Échappement : état, fixation, protection contre le contact", "visuel", ["Échappement détérioré", "Protection absente"], THERMIQUE],
  ]),
  C("tr_reducteur", "Réducteur", "Transmission", [
    ["Réducteur : fuites, niveau apparent", "visuel", ["Fuite d'huile"]],
    ["Bruits et vibrations anormaux en fonctionnement", "fonctionnement", ["Bruit anormal", "Vibrations"]],
    ["Fixation du réducteur", "montage", ["Fixation desserrée"]],
  ]),
  C("tr_transmission", "Arbres, accouplements et roulements", "Transmission", [
    ["Accouplements : état, protection", "visuel", ["Accouplement détérioré", "Protection absente"]],
    ["Roulements : bruit, jeu", "fonctionnement", ["Bruit de roulement", "Jeu"]],
  ]),
  C("tr_chaine", "Chaînes et pignons de transmission", "Transmission", [
    ["Chaîne de transmission : tension, usure, lubrification", "visuel", ["Tension incorrecte", "Usure"]],
    ["Pignons / couronnes : usure des dents", "visuel", ["Dents usées ou cassées"]],
  ]),
  C("tr_courroies", "Courroies et poulies", "Transmission", [
    ["Courroies : usure, tension", "visuel", ["Courroie usée", "Tension incorrecte"]],
    ["Protecteurs de courroies en place", "securite", ["Protecteur absent"]],
  ]),

  // --- Hydraulique -----------------------------------------------------------------------------
  C("hy_groupe", "Groupe hydraulique", "Hydraulique", [
    ["Pompe et groupe : fuites, bruit anormal", "fonctionnement", ["Fuite", "Bruit de pompe"]],
    ["Réservoir : niveau, état, bouchon", "visuel", ["Niveau bas", "Réservoir détérioré"]],
  ]),
  C("hy_verins", "Vérins", "Hydraulique", [
    ["Tiges de vérins : rayures, corrosion, fuites", "visuel", ["Tige rayée", "Corrosion", "Fuite au joint"]],
    ["Fixations et axes de vérins", "visuel", ["Axe migré", "Fixation défaillante"]],
    ["Maintien en position sous charge (dérive)", "essai", ["Dérive constatée"]],
  ]),
  C("hy_flexibles", "Flexibles, tuyauteries et raccords", "Hydraulique", [
    ["Flexibles : usure, craquelures, gonflement, frottements", "visuel", ["Flexible usé", "Craquelures", "Frottement"]],
    ["Raccords : fuites", "visuel", ["Fuite au raccord"]],
    ["Tuyauteries rigides : fixation, déformation", "visuel", ["Tuyauterie déformée", "Fixation absente"]],
  ]),
  C("hy_securites", "Sécurités hydrauliques", "Hydraulique", [
    ["Clapets de sécurité / limiteurs de débit sur vérins de levage présents", "securite", ["Clapet absent", "Montage non conforme à la notice"]],
    ["Limiteur de pression : présence d'un scellé ou d'un réglage protégé", "visuel", ["Scellé absent"]],
  ]),

  // --- Levage -----------------------------------------------------------------------------------
  C("lv_treuil", "Treuil et tambour", "Levage", [
    ["Tambour : état, rainures, enroulement correct du câble", "visuel", ["Enroulement désordonné", "Rainures usées"]],
    ["Fixation du câble sur le tambour et spires mortes en position basse", "visuel", ["Fixation défaillante", "Spires mortes insuffisantes"]],
    ["Flasques du tambour : déformation", "visuel", ["Flasque déformé"]],
  ], when("organe_levage", "cable")),
  C("lv_cable", "Câble de levage", "Levage", [
    ["Câble : fils cassés, écrasement, corrosion, coques, cage d'oiseau", "detaille", ["Fils cassés", "Écrasement", "Corrosion", "Coque", "Cage d'oiseau"]],
    ["Diamètre du câble (mesure si une réduction est suspectée)", "mesure", ["Réduction de diamètre"]],
    ["Terminaisons : serre-câbles, manchons, cosses, boîte à coin", "visuel", ["Terminaison défaillante", "Serre-câbles mal montés"]],
  ], when("organe_levage", "cable")),
  C("lv_chaine", "Chaîne de levage", "Levage", [
    ["Maillons : usure, déformation, corrosion, entailles", "detaille", ["Usure", "Maillon déformé", "Corrosion"]],
    ["Allongement de la chaîne (mesure selon la méthode du fabricant)", "mesure", ["Allongement"]],
    ["Lubrification de la chaîne", "visuel", ["Défaut de lubrification"]],
    ["Arrêt de chaîne, butée et bac à chaîne", "visuel", ["Butée absente", "Bac à chaîne absent ou détérioré"]],
    ["Noix / pignon de chaîne et guide-chaîne", "visuel", ["Usure de la noix", "Guide détérioré"]],
  ], when("organe_levage", "chaine")),
  C("lv_poulies", "Poulies et moufle", "Levage", [
    ["Poulies : gorges, rotation, flasques", "visuel", ["Gorge usée", "Poulie grippée"]],
    ["Moufle : carter, dispositif anti-déraillement du câble", "visuel", ["Carter détérioré", "Anti-déraillement absent"]],
  ], when("organe_levage", "cable")),
  C("lv_crochet", "Crochet de levage", "Levage", [
    ["Crochet : déformation, ouverture du bec, usure au fond", "detaille", ["Déformation", "Ouverture du bec", "Usure"]],
    ["Linguet de sécurité présent et fonctionnel", "securite", ["Linguet absent", "Linguet inefficace"]],
    ["Rotation du crochet, écrou et arrêt de l'écrou", "visuel", ["Rotation bloquée", "Arrêt absent"]],
  ]),
  C("lv_frein", "Freins de levage et de mouvements", "Levage", [
    ["Frein de levage : maintien de la charge, absence de glissement", "fonctionnement", ["Glissement de charge"]],
    ["Freins des autres mouvements (direction, translation, orientation)", "fonctionnement", ["Freinage insuffisant"]],
  ]),
  C("lv_limiteur", "Limiteur de charge", "Levage", [
    ["Limiteur de charge (ou de moment) présent", "securite", ["Limiteur absent", "Limiteur neutralisé"]],
    ["Fonctionnement du limiteur selon la procédure applicable", "essai", ["Limiteur inopérant"]],
  ]),
  C("lv_fdc", "Fins de course", "Levage", [
    ["Fin de course haut de levage", "securite", ["Inopérant", "Mal réglé"]],
    ["Fin de course bas de levage", "securite", ["Inopérant"]],
    ["Fins de course de direction / translation", "securite", ["Inopérant"]],
  ]),
  C("lv_direction", "Chariot de direction", "Levage", [
    ["Galets du chariot : usure, roulement", "visuel", ["Galet usé"]],
    ["Butées et tampons du chariot", "visuel", ["Tampon absent"]],
  ]),
  C("lv_translation", "Translation", "Levage", [
    ["Galets de translation : usure, boudins", "visuel", ["Galet usé", "Boudin usé"]],
    ["Tampons / butoirs d'extrémité", "visuel", ["Tampon absent", "Tampon détérioré"]],
    ["Moteurs et freins de translation", "fonctionnement", ["Freinage insuffisant"]],
    ["Chasse-corps / protections des galets", "visuel", ["Chasse-corps absent"]],
  ]),

  // --- Mobilité ------------------------------------------------------------------------------------
  C("mo_roues", "Roues et pneumatiques", "Mobilité", [
    ["Pneumatiques : usure, coupures, déformation, pression apparente", "visuel", ["Usure", "Coupure", "Hernie"], PNEUS],
    ["Bandages : usure, décollement, morceaux manquants", "visuel", ["Usure", "Décollement"], BANDAGES],
    ["Jantes et écrous de roues", "visuel", ["Écrou manquant", "Jante déformée"]],
  ], when("mobilite", "pneus", "bandages")),
  C("mo_chenilles", "Chenilles et train de roulement", "Mobilité", [
    ["Patins / tuiles : usure, cassures", "visuel", ["Patin cassé", "Usure"]],
    ["Tension des chenilles", "visuel", ["Tension incorrecte"]],
    ["Galets, barbotins, roues folles", "visuel", ["Galet usé", "Barbotin usé", "Fuite de galet"]],
  ], when("mobilite", "chenilles")),
  C("mo_direction", "Direction", "Mobilité", [
    ["Jeu dans la direction", "fonctionnement", ["Jeu anormal"]],
    ["Fonctionnement de la direction sur toute la course", "fonctionnement", ["Point dur", "Direction inefficace"]],
  ]),
  C("mo_freinage", "Freinage", "Mobilité", [
    ["Frein de service : efficacité", "fonctionnement", ["Freinage insuffisant", "Déport au freinage"]],
    ["Frein de stationnement : maintien", "fonctionnement", ["Maintien insuffisant"]],
    ["Circuit de freinage : fuites, état", "visuel", ["Fuite"]],
  ]),
  C("mo_essieux", "Essieux et suspension", "Mobilité", [
    ["Essieux : fixation, jeu", "visuel", ["Jeu anormal", "Fixation défaillante"]],
    ["Blocage d'essieu oscillant (si équipé)", "fonctionnement", ["Blocage inopérant"]],
  ]),
  C("mo_stabilisateurs", "Stabilisateurs et calage", "Mobilité", [
    ["Stabilisateurs : poutres, vérins, patins, fixation", "visuel", ["Patin absent", "Fuite de vérin", "Déformation"]],
    ["Maintien des stabilisateurs en position (clapets)", "essai", ["Dérive"]],
    ["Indicateur de mise à niveau / inclinomètre", "fonctionnement", ["Indicateur absent ou inopérant"]],
    ["Interdiction des mouvements de travail hors stabilisation (si prévue par le fabricant)", "securite", ["Mouvements possibles sans stabilisation"]],
  ], when("stabilisateurs", "oui")),

  // --- Plate-forme de travail --------------------------------------------------------------------
  C("pf_plateforme", "Plate-forme de travail", "Plate-forme de travail", [
    ["Plancher : état, perforations, fixation", "visuel", ["Plancher détérioré"]],
    ["Garde-corps, lisses intermédiaires, plinthes", "visuel", ["Garde-corps déformé", "Plinthe absente"]],
    ["Portillon ou barre d'accès : fermeture automatique", "securite", ["Fermeture automatique inopérante"]],
    ["Points d'ancrage pour EPI : présence, état", "visuel", ["Point d'ancrage absent"]],
    ["Indication de la charge et du nombre de personnes admissibles", "visuel", ["Indication absente ou illisible"]],
    ["Extension de plate-forme : verrouillage", "fonctionnement", ["Verrouillage défaillant"], when("extension", "oui")],
  ]),
  C("pf_ciseaux", "Structure à ciseaux", "Plate-forme de travail", [
    ["Bras de ciseaux : déformation, fissures", "detaille", ["Déformation", "Fissure"]],
    ["Axes et bagues des ciseaux", "visuel", ["Jeu anormal"]],
    ["Patins / galets de glissement", "visuel", ["Usure"]],
    ["Protection anti-cisaillement / béquille de maintenance", "visuel", ["Béquille absente"]],
  ]),
  C("pf_controle_charge", "Contrôle de charge et de dévers", "Plate-forme de travail", [
    ["Système de contrôle de charge de la plate-forme (si équipé)", "essai", ["Inopérant"]],
    ["Contrôleur de dévers / inclinaison : alarme et limitation des mouvements", "securite", ["Inopérant"]],
    ["Protection contre l'écrasement de l'opérateur (si équipée)", "securite", ["Inopérant"]],
  ]),
  C("pf_secours", "Commandes de secours", "Plate-forme de travail", [
    ["Commandes au sol : fonctionnement et priorité", "fonctionnement", ["Inopérantes"]],
    ["Dispositif de descente / ramenée de secours fonctionnel", "fonctionnement", ["Inopérant", "Instructions absentes"]],
  ]),

  // --- Sécurité et commandes ----------------------------------------------------------------------
  C("sc_au", "Arrêt d'urgence", "Sécurité et commandes", [
    ["Arrêt(s) d'urgence présent(s), accessible(s), identifié(s)", "securite", ["Absent", "Inaccessible"]],
    ["Fonctionnement de l'arrêt d'urgence et réarmement volontaire", "securite", ["Inopérant", "Réarmement automatique"]],
  ]),
  C("sc_commandes", "Organes de service", "Sécurité et commandes", [
    ["Identification et marquage du sens des mouvements", "visuel", ["Marquage absent ou illisible"]],
    ["Retour automatique au neutre des commandes (action maintenue)", "fonctionnement", ["Commande restant enclenchée"]],
    ["Boîte à boutons : état du boîtier, du câble et du serre-câble", "visuel", ["Boîtier détérioré", "Câble endommagé"], when("commande", "pendentif")],
  ]),
  C("sc_radio", "Radiocommande", "Sécurité et commandes", [
    ["Radiocommande : état, identification de l'appareil commandé", "visuel", ["Identification absente"]],
    ["Arrêt des mouvements en cas de perte de liaison", "securite", ["Mouvement poursuivi"]],
  ], when("commande", "radio")),
  C("sc_avertisseurs", "Avertisseurs et signalisation", "Sécurité et commandes", [
    ["Avertisseur sonore", "fonctionnement", ["Inopérant"]],
    ["Feux / gyrophare", "fonctionnement", ["Inopérant"]],
    ["Alarme de recul (si prévue)", "fonctionnement", ["Inopérante"]],
  ]),
  C("sc_protecteurs", "Protecteurs", "Sécurité et commandes", [
    ["Protecteurs fixes en place et fixés", "securite", ["Protecteur absent", "Protecteur démonté"]],
    ["Protecteurs mobiles : dispositif de verrouillage fonctionnel", "securite", ["Verrouillage shunté", "Inopérant"]],
  ]),
  C("sc_detection", "Dispositifs de détection", "Sécurité et commandes", [
    ["Barrages immatériels, tapis, scrutateurs : fonctionnement", "securite", ["Inopérant", "Distance de sécurité insuffisante"]],
  ]),
  C("sc_anticollision", "Anticollision", "Sécurité et commandes", [
    ["Dispositif anticollision (si équipé) : fonctionnement", "securite", ["Inopérant"]],
  ]),
  C("sc_vent", "Anémomètre", "Sécurité et commandes", [
    ["Anémomètre et alarme de vent (si équipé)", "fonctionnement", ["Inopérant"]],
  ]),
  C("sc_retenue", "Retenue du conducteur", "Sécurité et commandes", [
    ["Ceinture de sécurité ou système de retenue (si prévu)", "visuel", ["Absente", "Détériorée"]],
    ["Portes / barres de cabine : fermeture", "visuel", ["Fermeture défaillante"]],
  ]),
  C("sc_bimanuelle", "Commande bimanuelle", "Sécurité et commandes", [
    ["Commande bimanuelle : synchronisme, impossibilité de neutralisation simple", "securite", ["Neutralisable", "Inopérante"]],
  ]),

  // --- Énergie et électricité ------------------------------------------------------------------
  C("el_alimentation", "Alimentation électrique", "Énergie et électricité", [
    ["Câble ou ligne d'alimentation : état, protection mécanique", "visuel", ["Câble endommagé", "Protection absente"]],
    ["Sectionneur / interrupteur général : accessible, condamnable", "visuel", ["Non condamnable", "Inaccessible"]],
    ["Gaine de ligne / collecteurs (si équipé)", "visuel", ["Gaine détériorée"]],
  ]),
  C("el_batterie", "Batterie de traction", "Énergie et électricité", [
    ["Batterie : fixation, bornes, coffre", "visuel", ["Fixation défaillante", "Bornes oxydées"]],
    ["Connecteur et dispositif de déconnexion d'urgence", "fonctionnement", ["Connecteur détérioré"]],
  ], ELECTRIQUE),
  C("el_armoire", "Armoire et équipement électrique", "Énergie et électricité", [
    ["Armoire électrique : fermeture, état", "visuel", ["Armoire ouverte", "Détérioration"]],
  ]),

  // --- Poste de conduite -------------------------------------------------------------------------
  C("pc_poste", "Poste de conduite", "Poste de conduite", [
    ["Accès au poste : marchepieds, poignées", "visuel", ["Marchepied détérioré", "Poignée absente"]],
    ["Siège : fixation, réglage", "visuel", ["Siège détérioré"]],
    ["Visibilité : vitres, rétroviseurs, caméras (si équipé)", "visuel", ["Vitre fissurée", "Rétroviseur absent"]],
    ["Instruments et voyants de contrôle", "fonctionnement", ["Voyant d'alerte allumé", "Instrument inopérant"]],
  ]),

  // --- Accessoires -----------------------------------------------------------------------------------
  C("ac_identification", "Identification de l'accessoire", "Accessoire", [
    ["Marquage de la CMU et du fabricant lisible", "visuel", ["Marquage absent", "Marquage illisible"]],
    ["Identification individuelle (n° ou repère) permettant le suivi", "documentaire", ["Identification absente"]],
  ]),
  C("ac_chaine", "Élingue chaîne", "Accessoire", [
    ["Maillons : usure, allongement apparent, déformation, entailles, corrosion", "detaille", ["Usure", "Maillon déformé", "Entaille"]],
    ["Maillon de tête, raccords et crochets d'extrémité", "visuel", ["Déformation", "Linguet absent"]],
    ["Plaque d'identification (grade, CMU selon l'angle)", "visuel", ["Plaque absente"]],
  ]),
  C("ac_cable", "Élingue câble", "Accessoire", [
    ["Câble : fils cassés, écrasement, coques, corrosion", "detaille", ["Fils cassés", "Coque", "Corrosion"]],
    ["Terminaisons : manchons, boucles, cosses", "visuel", ["Manchon fissuré", "Boucle déformée"]],
  ]),
  C("ac_textile", "Élingue textile / ronde", "Accessoire", [
    ["Étiquette lisible (matériau, CMU)", "visuel", ["Étiquette absente", "Illisible"]],
    ["Sangle ou gaine : coupures, abrasion, brûlures, attaques chimiques", "detaille", ["Coupure", "Abrasion", "Brûlure", "Attaque chimique"]],
    ["Coutures et boucles", "visuel", ["Couture défaite"]],
  ]),
  C("ac_manille", "Manille", "Accessoire", [
    ["Corps : déformation, usure, fissure", "detaille", ["Déformation", "Usure"]],
    ["Axe : filetage, déformation, arrêt (goupille / écrou)", "visuel", ["Axe non conforme", "Goupille absente"]],
  ]),
  C("ac_crochet", "Crochet / anneau / maillon", "Accessoire", [
    ["Déformation, ouverture, usure", "detaille", ["Déformation", "Usure"]],
    ["Linguet de sécurité (crochets)", "securite", ["Linguet absent"]],
    ["Filetage et appui des anneaux à visser", "visuel", ["Filetage détérioré"]],
  ]),
  C("ac_palonnier", "Palonnier", "Accessoire", [
    ["Structure : déformation, soudures", "detaille", ["Déformation", "Fissure"]],
    ["Points de suspente et d'accrochage", "visuel", ["Usure", "Déformation"]],
  ]),
  C("ac_prehension", "Organe de préhension (pince, ventouse, aimant)", "Accessoire", [
    ["Mâchoires / surfaces de contact : usure, état", "visuel", ["Usure"]],
    ["Verrouillage ou maintien de la prise", "fonctionnement", ["Verrouillage inopérant"]],
    ["Alarme de perte de vide ou d'alimentation et réserve d'énergie (ventouses, aimants)", "securite", ["Alarme inopérante", "Réserve absente"], when("prehension", "ventouse", "aimant")],
  ]),

  // --- Machines --------------------------------------------------------------------------------------
  C("mi_guidage", "Coulisseau / tablier et guidages", "Machine", [
    ["Guidages : jeu, usure, lubrification", "visuel", ["Jeu anormal"]],
    ["Fixation des outils", "montage", ["Fixation défaillante"]],
  ]),
  C("mi_embrayage", "Embrayage-frein", "Machine", [
    ["Embrayage-frein : fonctionnement, temps d'arrêt (mesure si prévu)", "mesure", ["Temps d'arrêt excessif"]],
    ["Dispositif de surveillance du frein / course", "securite", ["Inopérant"]],
  ]),
  C("mi_securite_hydraulique", "Bloc de sécurité hydraulique", "Machine", [
    ["Valve / bloc de sécurité : présence, fonctionnement", "securite", ["Inopérant"]],
    ["Dispositif anti-chute du coulisseau (si prévu)", "securite", ["Inopérant"]],
  ]),
  C("mi_outil_coupe", "Outil de coupe", "Machine", [
    ["Lame / outil : état, fixation", "visuel", ["Lame détériorée"]],
    ["Carter ou protecteur de l'outil", "securite", ["Protecteur absent", "Réglage incorrect"]],
  ]),
  C("mi_tremie", "Trémie et zone d'alimentation", "Machine", [
    ["Protecteurs d'accès à la zone dangereuse", "securite", ["Accès possible à la zone dangereuse"]],
    ["Arrêt en cas d'ouverture des accès", "securite", ["Inopérant"]],
  ]),

  // --- Élévateurs spécifiques --------------------------------------------------------------------
  C("mc_cabine", "Cabine / plateau", "Levage", [
    ["Cabine ou plateau : état, garde-corps, porte", "visuel", ["Garde-corps absent", "Porte défaillante"]],
    ["Guides et dispositif parachute (si prévu)", "securite", ["Parachute inopérant"]],
  ]),
  C("mc_portes", "Portes palières", "Sécurité et commandes", [
    ["Verrouillage des portes palières", "securite", ["Ouverture possible hors présence"]],
    ["Contact de porte : arrêt si porte ouverte", "securite", ["Inopérant"]],
  ]),
  C("pe_bras", "Colonnes et bras porteurs", "Levage", [
    ["Bras : verrouillage automatique en position", "securite", ["Verrouillage inopérant"]],
    ["Tampons / patins de prise", "visuel", ["Tampon usé ou absent"]],
    ["Écrous porteurs et écrous de sécurité (ponts à vis) : usure", "mesure", ["Usure de l'écrou porteur"], when("entrainement", "vis")],
    ["Câbles de synchronisation / égalisation (si équipé)", "visuel", ["Câble détérioré"]],
    ["Dispositifs anti-chute (crans, taquets)", "securite", ["Inopérant"]],
  ]),
  C("ha_plateau", "Plateau de hayon", "Levage", [
    ["Plateau : déformation, butées anti-roulement", "visuel", ["Butée absente"]],
    ["Maintien du plateau en position (dérive)", "essai", ["Dérive"]],
  ]),
  C("cv_convoyeur", "Convoyeur", "Machine", [
    ["Protections des points de rentrée (tambours, rouleaux)", "securite", ["Protecteur absent"]],
    ["Arrêt d'urgence à câble ou à bouton le long du convoyeur", "securite", ["Inopérant"]],
    ["Bande / chaîne : état, alignement", "visuel", ["Bande détériorée"]],
  ]),
];

export const COMPONENT_BY_ID = new Map(COMPONENTS.map((c) => [c.id, c]));
