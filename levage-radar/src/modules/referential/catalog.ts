import type { RefFamily, RefOption, RefType } from "./model";
import { COMPONENT_BY_ID } from "./components";

export const OPTIONS: RefOption[] = [
  { id: "energie", label: "Énergie", choices: [{ id: "electrique", label: "Électrique" }, { id: "thermique", label: "Thermique" }, { id: "manuelle", label: "Manuelle" }, { id: "hydraulique", label: "Hydraulique / pneumatique" }] },
  { id: "mobilite", label: "Mobilité", choices: [{ id: "pneus", label: "Roues à pneumatiques" }, { id: "bandages", label: "Roues à bandages" }, { id: "chenilles", label: "Chenilles" }, { id: "rails", label: "Sur rails" }, { id: "fixe", label: "Fixe" }] },
  { id: "commande", label: "Commande", choices: [{ id: "cabine", label: "Cabine / poste embarqué" }, { id: "pendentif", label: "Boîte à boutons" }, { id: "radio", label: "Radiocommande" }, { id: "manuelle", label: "Manuelle" }] },
  { id: "organe_levage", label: "Organe de levage", choices: [{ id: "cable", label: "Câble" }, { id: "chaine", label: "Chaîne" }, { id: "aucun", label: "Aucun (vérins, fourches…)" }] },
  { id: "fleche", label: "Flèche", choices: [{ id: "telescopique", label: "Télescopique" }, { id: "fixe", label: "Treillis / fixe" }, { id: "articulee", label: "Articulée" }] },
  { id: "stabilisateurs", label: "Stabilisateurs", choices: [{ id: "oui", label: "Oui" }, { id: "non", label: "Non" }] },
  { id: "extension", label: "Extension de plate-forme", choices: [{ id: "oui", label: "Oui" }, { id: "non", label: "Non" }] },
  { id: "manutention", label: "Utilisé pour le levage de charges", choices: [{ id: "oui", label: "Oui" }, { id: "non", label: "Non" }] },
  { id: "prehension", label: "Mode de préhension", choices: [{ id: "pince", label: "Pince / mâchoires" }, { id: "ventouse", label: "Ventouse" }, { id: "aimant", label: "Aimant" }] },
  { id: "entrainement", label: "Entraînement", choices: [{ id: "vis", label: "Vis / écrou" }, { id: "hydraulique", label: "Hydraulique" }, { id: "mecanique", label: "Mécanique" }, { id: "chaine", label: "Chaîne / câble" }] },
];
export const OPTION_BY_ID = new Map(OPTIONS.map((o) => [o.id, o]));

export const REF_FAMILIES: RefFamily[] = [
  { id: "levage", letter: "A", label: "Appareils de levage" },
  { id: "manutention", letter: "B", label: "Chariots de manutention" },
  { id: "pemp", letter: "C", label: "Plates-formes élévatrices et nacelles" },
  { id: "accessoires", letter: "D", label: "Accessoires de levage" },
  { id: "chantier", letter: "E", label: "Engins de chantier" },
  { id: "atelier", letter: "F", label: "Équipements de manutention et d'atelier" },
  { id: "machines", letter: "G", label: "Machines industrielles" },
];

// --- Ensembles d'organes réutilisés -----------------------------------------------------------
const DOC = ["doc_marquage", "doc_dossier"];
const LEV = [...DOC, "doc_cmu"];
const COMMANDES = ["sc_au", "sc_commandes", "sc_radio"];
const LEVAGE_CABLE_CHAINE = ["lv_treuil", "lv_cable", "lv_chaine", "lv_poulies", "lv_crochet", "lv_frein", "lv_limiteur", "lv_fdc", "tr_reducteur"];
const PONT = [...LEV, "str_poutres", "str_chemin", "lv_translation", "lv_direction", ...LEVAGE_CABLE_CHAINE, ...COMMANDES, "el_alimentation", "sc_anticollision"];
const PALAN = [...LEV, ...LEVAGE_CABLE_CHAINE, ...COMMANDES, "el_alimentation"];
const GRUE = [...LEV, "doc_abaque", "str_chassis", "str_fleche", "str_axes", "str_contrepoids", "str_tourelle", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "lv_treuil", "lv_cable", "lv_poulies", "lv_crochet", "lv_frein", "lv_limiteur", "lv_fdc", "mo_roues", "mo_chenilles", "mo_direction", "mo_freinage", "mo_stabilisateurs", "tr_moteur", "pc_poste", ...COMMANDES, "sc_avertisseurs", "sc_vent"];
const CHARIOT = [...LEV, "doc_abaque", "str_chassis", "str_protection", "mat_montants", "mat_fourches", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "mo_roues", "mo_direction", "mo_freinage", "tr_moteur", "el_batterie", "pc_poste", "sc_retenue", "sc_avertisseurs", "sc_au"];
const PEMP = [...LEV, "str_chassis", "str_axes", "pf_plateforme", "pf_controle_charge", "pf_secours", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "mo_roues", "mo_chenilles", "mo_direction", "mo_freinage", "mo_stabilisateurs", "tr_moteur", "el_batterie", "sc_au", "sc_commandes", "sc_avertisseurs"];
const ENGIN = [...DOC, "str_chassis", "str_axes", "str_protection", "str_equipement_travail", "str_levage_engin", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "mo_roues", "mo_chenilles", "mo_direction", "mo_freinage", "tr_moteur", "pc_poste", "sc_retenue", "sc_avertisseurs", "sc_au"];
const MACHINE = [...DOC, "str_chassis", "sc_au", "sc_commandes", "sc_protecteurs", "sc_detection", "el_alimentation", "el_armoire", "tr_transmission", "tr_courroies"];

const R_LEVAGE = ["ct-vgp", "arr-levage-2004", "arr-carnet-2004"];
const R_ACCESSOIRE = ["ct-vgp", "arr-levage-2004"];
const R_ENGIN = ["ct-vgp", "arr-levage-2004"];
const R_MACHINE = ["ct-vgp", "arr-vgp-1993"];

type T = Omit<RefType, "builtin" | "family" | "legacy" | "regulatory"> & Partial<Pick<RefType, "legacy" | "regulatory">>;
const fam = (family: string, legacy: RefType["legacy"], regulatory: string[], types: T[]): RefType[] =>
  types.map((t) => ({ legacy, regulatory, ...t, family, builtin: true }));

const OPT_PONT = ["commande", "organe_levage"];
const OPT_GRUE = ["energie", "mobilite", "commande", "fleche", "stabilisateurs"];
const OPT_CHARIOT = ["energie", "mobilite"];
const OPT_PEMP = ["energie", "mobilite", "stabilisateurs", "extension"];

const DECLARED_TYPES: RefType[] = [
  ...fam("levage", "levage", R_LEVAGE, [
    { id: "pont_monopoutre", label: "Pont roulant monopoutre", legacy: "pont_roulant", options: OPT_PONT, fixed: { mobilite: "rails", energie: "electrique" }, components: PONT },
    { id: "pont_bipoutre", label: "Pont roulant bipoutre", legacy: "pont_roulant", options: OPT_PONT, fixed: { mobilite: "rails", energie: "electrique" }, components: PONT },
    { id: "portique", label: "Portique", legacy: "pont_roulant", options: [...OPT_PONT, "mobilite"], fixed: { energie: "electrique" }, components: [...PONT, "str_chassis", "sc_vent"] },
    { id: "semi_portique", label: "Semi-portique", legacy: "pont_roulant", options: OPT_PONT, fixed: { mobilite: "rails", energie: "electrique" }, components: [...PONT, "str_chassis"] },
    { id: "potence_murale", label: "Potence murale", options: ["energie", "organe_levage", "commande"], fixed: { mobilite: "fixe" }, components: [...LEV, "str_fut", ...PALAN.filter((x) => !LEV.includes(x))] },
    { id: "potence_fut", label: "Potence sur fût", options: ["energie", "organe_levage", "commande"], fixed: { mobilite: "fixe" }, components: [...LEV, "str_fut", ...PALAN.filter((x) => !LEV.includes(x))] },
    { id: "palan_chaine", label: "Palan électrique à chaîne", legacy: "palan", options: ["commande"], fixed: { energie: "electrique", organe_levage: "chaine" }, components: PALAN },
    { id: "palan_cable", label: "Palan électrique à câble", legacy: "palan", options: ["commande"], fixed: { energie: "electrique", organe_levage: "cable" }, components: PALAN },
    { id: "palan_manuel", label: "Palan manuel", legacy: "palan", options: ["organe_levage"], fixed: { energie: "manuelle", commande: "manuelle" }, components: [...LEV, "lv_chaine", "lv_cable", "lv_crochet", "lv_frein"] },
    { id: "treuil", label: "Treuil", legacy: "levage", options: ["energie", "commande"], fixed: { organe_levage: "cable" }, components: [...LEV, "str_chassis", "lv_treuil", "lv_cable", "lv_crochet", "lv_frein", "lv_limiteur", "lv_fdc", "tr_reducteur", ...COMMANDES] },
    { id: "grue_mobile", label: "Grue mobile", options: OPT_GRUE, fixed: { organe_levage: "cable" }, components: GRUE },
    { id: "grue_chenilles", label: "Grue sur chenilles", options: ["energie", "commande", "fleche"], fixed: { mobilite: "chenilles", organe_levage: "cable" }, components: GRUE },
    { id: "grue_auxiliaire", label: "Grue auxiliaire de chargement", options: ["commande", "fleche", "organe_levage"], fixed: { stabilisateurs: "oui", energie: "hydraulique" }, components: [...LEV, "doc_abaque", "str_chassis", "str_fleche", "str_axes", "str_tourelle", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "lv_crochet", "lv_limiteur", "lv_treuil", "lv_cable", "mo_stabilisateurs", ...COMMANDES] },
    { id: "grue_tour", label: "Grue à tour", options: ["commande"], fixed: { organe_levage: "cable", energie: "electrique" }, components: [...LEV, "doc_abaque", "str_chassis", "str_fleche", "str_axes", "str_contrepoids", "str_tourelle", "lv_treuil", "lv_cable", "lv_poulies", "lv_crochet", "lv_frein", "lv_limiteur", "lv_fdc", "lv_direction", "tr_reducteur", ...COMMANDES, "sc_vent", "sc_anticollision", "el_alimentation"] },
    { id: "grue_montage_rapide", label: "Grue à montage rapide", options: ["commande", "mobilite"], fixed: { organe_levage: "cable", energie: "electrique" }, components: [...LEV, "doc_abaque", "str_chassis", "str_fleche", "str_axes", "str_contrepoids", "str_tourelle", "lv_treuil", "lv_cable", "lv_poulies", "lv_crochet", "lv_frein", "lv_limiteur", "lv_fdc", "lv_direction", ...COMMANDES, "sc_vent", "el_alimentation"] },
    { id: "grue_atelier", label: "Grue d'atelier", options: ["energie"], fixed: { mobilite: "bandages" }, components: [...LEV, "str_chassis", "str_fleche", "hy_verins", "lv_crochet", "mo_roues"] },
    { id: "monte_charge", label: "Monte-charge", options: ["entrainement", "commande"], fixed: { mobilite: "fixe" }, components: [...LEV, "str_chassis", "mc_cabine", "mc_portes", "lv_treuil", "lv_cable", "lv_chaine", "lv_frein", "lv_fdc", "tr_reducteur", "sc_au", "sc_commandes", "el_alimentation"] },
    { id: "elevateur_charges", label: "Élévateur de charges", options: ["energie", "entrainement"], components: [...LEV, "str_chassis", "mc_cabine", "lv_frein", "lv_fdc", "sc_au", "sc_commandes"] },
    { id: "levage_specifique", label: "Appareil de levage spécifique", options: ["energie", "mobilite", "commande", "organe_levage"], components: [...LEV, "str_chassis", ...LEVAGE_CABLE_CHAINE, ...COMMANDES, "el_alimentation"], note: "Organes à adapter à l'appareil réel." },
  ]),
  ...fam("manutention", "chariot", R_LEVAGE, [
    { id: "chariot_frontal_electrique", label: "Chariot élévateur frontal électrique", options: OPT_CHARIOT, fixed: { energie: "electrique", organe_levage: "aucun" }, components: CHARIOT },
    { id: "chariot_frontal_thermique", label: "Chariot élévateur thermique", options: ["mobilite"], fixed: { energie: "thermique", organe_levage: "aucun" }, components: CHARIOT },
    { id: "chariot_mat_retractable", label: "Chariot à mât rétractable", options: [], fixed: { energie: "electrique", mobilite: "bandages" }, components: CHARIOT },
    { id: "chariot_tridirectionnel", label: "Chariot tridirectionnel", options: [], fixed: { energie: "electrique", mobilite: "bandages" }, components: CHARIOT },
    { id: "preparateur_commandes", label: "Chariot préparateur de commandes", options: [], fixed: { energie: "electrique", mobilite: "bandages" }, components: [...CHARIOT, "pf_plateforme"] },
    { id: "transpalette_electrique", label: "Transpalette électrique", options: [], fixed: { energie: "electrique", mobilite: "bandages" }, components: [...LEV, "str_chassis", "mat_fourches", "hy_verins", "mo_roues", "mo_freinage", "el_batterie", "sc_au", "sc_commandes"] },
    { id: "transpalette_manuel", label: "Transpalette manuel", options: [], fixed: { energie: "manuelle", mobilite: "bandages" }, components: [...LEV, "str_chassis", "mat_fourches", "hy_verins", "mo_roues"] },
    { id: "gerbeur_electrique", label: "Gerbeur électrique", options: [], fixed: { energie: "electrique", mobilite: "bandages" }, components: [...LEV, "str_chassis", "mat_montants", "mat_fourches", "hy_groupe", "hy_verins", "hy_flexibles", "mo_roues", "mo_freinage", "el_batterie", "sc_au", "sc_commandes"] },
    { id: "gerbeur_manuel", label: "Gerbeur manuel", options: [], fixed: { energie: "manuelle", mobilite: "bandages" }, components: [...LEV, "str_chassis", "mat_montants", "mat_fourches", "hy_verins", "mo_roues", "mo_freinage"] },
    { id: "chariot_telescopique", label: "Chariot télescopique", options: ["energie", "stabilisateurs"], fixed: { mobilite: "pneus", fleche: "telescopique" }, components: [...CHARIOT.filter((c) => c !== "mat_montants"), "str_fleche", "str_axes", "str_equipement_travail", "mo_stabilisateurs", "mo_essieux", "lv_limiteur"] },
    { id: "chariot_bras_variable", label: "Chariot à bras variable (rotatif)", options: ["energie"], fixed: { mobilite: "pneus", fleche: "telescopique", stabilisateurs: "oui" }, components: [...CHARIOT.filter((c) => c !== "mat_montants"), "str_fleche", "str_axes", "str_tourelle", "str_equipement_travail", "mo_stabilisateurs", "lv_limiteur", "sc_radio"] },
    { id: "chariot_embarque", label: "Chariot embarqué", options: ["energie"], fixed: { mobilite: "pneus" }, components: CHARIOT },
    { id: "chariot_multidirectionnel", label: "Chariot multidirectionnel", options: ["energie", "mobilite"], components: CHARIOT },
  ]),
  ...fam("pemp", "levage", R_LEVAGE, [
    { id: "pemp_ciseaux", label: "PEMP à ciseaux", options: OPT_PEMP, components: [...PEMP, "pf_ciseaux"] },
    { id: "pemp_articulee", label: "PEMP articulée", options: OPT_PEMP, fixed: { fleche: "articulee" }, components: [...PEMP, "str_fleche", "str_tourelle", "str_contrepoids"] },
    { id: "pemp_telescopique", label: "PEMP télescopique", options: OPT_PEMP, fixed: { fleche: "telescopique" }, components: [...PEMP, "str_fleche", "str_tourelle", "str_contrepoids"] },
    { id: "pemp_verticale", label: "PEMP à mât vertical", options: OPT_PEMP, components: [...PEMP, "mat_montants"] },
    { id: "pemp_vehicule", label: "PEMP montée sur véhicule", options: ["fleche", "stabilisateurs"], fixed: { mobilite: "pneus", energie: "thermique" }, components: [...PEMP, "str_fleche", "str_tourelle", "pc_poste"] },
    { id: "nacelle_araignee", label: "Nacelle araignée", options: ["energie", "fleche"], fixed: { mobilite: "chenilles", stabilisateurs: "oui" }, components: [...PEMP, "str_fleche", "str_tourelle", "sc_radio"] },
    { id: "nacelle_chenilles", label: "Nacelle sur chenilles", options: ["energie", "fleche", "stabilisateurs"], fixed: { mobilite: "chenilles" }, components: [...PEMP, "str_fleche", "str_tourelle"] },
    { id: "nacelle_speciale", label: "Nacelle spéciale", options: OPT_PEMP, components: PEMP, note: "Organes à adapter à l'appareil réel." },
    { id: "plateforme_suspendue", label: "Plate-forme suspendue", options: ["energie"], fixed: { mobilite: "fixe", organe_levage: "cable" }, components: [...LEV, "pf_plateforme", "lv_treuil", "lv_cable", "lv_frein", "lv_fdc", "sc_au", "sc_commandes", "pf_secours"], note: "Réglementation applicable à vérifier selon le type de plate-forme." },
  ]),
  ...fam("accessoires", "accessoire", R_ACCESSOIRE, [
    { id: "elingue_chaine", label: "Élingue chaîne", legacy: "elingue", options: [], components: ["ac_identification", "ac_chaine", "doc_dossier"] },
    { id: "elingue_cable", label: "Élingue câble", legacy: "elingue", options: [], components: ["ac_identification", "ac_cable", "doc_dossier"] },
    { id: "elingue_textile", label: "Élingue textile (sangle)", legacy: "elingue", options: [], components: ["ac_identification", "ac_textile", "doc_dossier"] },
    { id: "elingue_ronde", label: "Élingue ronde", legacy: "elingue", options: [], components: ["ac_identification", "ac_textile", "doc_dossier"] },
    { id: "manille", label: "Manille", legacy: "manille", options: [], components: ["ac_identification", "ac_manille"] },
    { id: "crochet", label: "Crochet", options: [], components: ["ac_identification", "ac_crochet"] },
    { id: "anneau_levage", label: "Anneau de levage", options: [], components: ["ac_identification", "ac_crochet"] },
    { id: "maillon", label: "Maillon", legacy: "chaine", options: [], components: ["ac_identification", "ac_crochet"] },
    { id: "palonnier", label: "Palonnier", options: [], components: ["ac_identification", "ac_palonnier", "doc_dossier"] },
    { id: "pince_levage", label: "Pince de levage", options: [], fixed: { prehension: "pince" }, components: ["ac_identification", "ac_prehension", "doc_dossier"] },
    { id: "ventouse", label: "Ventouse de levage", options: ["energie"], fixed: { prehension: "ventouse" }, components: ["ac_identification", "ac_prehension", "doc_dossier", "sc_commandes"] },
    { id: "aimant_levage", label: "Aimant de levage", options: ["energie"], fixed: { prehension: "aimant" }, components: ["ac_identification", "ac_prehension", "doc_dossier", "sc_commandes"] },
    { id: "accessoire_specifique", label: "Accessoire de levage spécifique", options: [], components: ["ac_identification", "ac_crochet", "ac_palonnier", "doc_dossier"], note: "Organes à adapter à l'accessoire réel." },
  ]),
  ...fam("chantier", "engin", R_ENGIN, [
    { id: "pelle_chenilles", label: "Pelle hydraulique sur chenilles", options: ["manutention"], fixed: { mobilite: "chenilles", energie: "thermique" }, components: [...ENGIN, "str_tourelle", "str_fleche"] },
    { id: "pelle_pneus", label: "Pelle hydraulique sur pneus", options: ["manutention", "stabilisateurs"], fixed: { mobilite: "pneus", energie: "thermique" }, components: [...ENGIN, "str_tourelle", "str_fleche", "mo_stabilisateurs", "mo_essieux"] },
    { id: "mini_pelle", label: "Mini-pelle", options: ["energie", "manutention"], fixed: { mobilite: "chenilles" }, components: [...ENGIN, "str_tourelle", "str_fleche"] },
    { id: "pelle_manutention", label: "Pelle de manutention", options: ["mobilite", "energie", "stabilisateurs"], fixed: { manutention: "oui" }, components: [...ENGIN, "str_tourelle", "str_fleche", "mo_stabilisateurs", "lv_limiteur"] },
    { id: "chargeuse_pneus", label: "Chargeuse sur pneus", options: ["manutention"], fixed: { mobilite: "pneus", energie: "thermique" }, components: [...ENGIN, "mo_essieux"] },
    { id: "chargeuse_chenilles", label: "Chargeuse sur chenilles", options: ["manutention"], fixed: { mobilite: "chenilles", energie: "thermique" }, components: ENGIN },
    { id: "tractopelle", label: "Tractopelle", options: ["manutention"], fixed: { mobilite: "pneus", energie: "thermique", stabilisateurs: "oui" }, components: [...ENGIN, "str_fleche", "mo_stabilisateurs", "mo_essieux"] },
    { id: "bulldozer", label: "Bulldozer", options: [], fixed: { mobilite: "chenilles", energie: "thermique", manutention: "non" }, components: ENGIN },
    { id: "niveleuse", label: "Niveleuse", options: [], fixed: { mobilite: "pneus", energie: "thermique", manutention: "non" }, components: [...ENGIN, "mo_essieux"] },
    { id: "tombereau_articule", label: "Tombereau articulé", options: [], fixed: { mobilite: "pneus", energie: "thermique", manutention: "non" }, components: [...ENGIN, "mo_essieux"] },
    { id: "tombereau_rigide", label: "Tombereau rigide", options: [], fixed: { mobilite: "pneus", energie: "thermique", manutention: "non" }, components: [...ENGIN, "mo_essieux"] },
    { id: "compacteur_mono", label: "Compacteur monocylindre", options: [], fixed: { mobilite: "pneus", energie: "thermique", manutention: "non" }, components: ENGIN },
    { id: "compacteur_tandem", label: "Compacteur tandem", options: [], fixed: { mobilite: "fixe", energie: "thermique", manutention: "non" }, components: ENGIN },
    { id: "compacteur_pneus", label: "Compacteur à pneus", options: [], fixed: { mobilite: "pneus", energie: "thermique", manutention: "non" }, components: ENGIN },
    { id: "finisseur", label: "Finisseur", options: ["mobilite"], fixed: { energie: "thermique", manutention: "non" }, components: ENGIN },
    { id: "trancheuse", label: "Trancheuse", options: ["mobilite"], fixed: { energie: "thermique", manutention: "non" }, components: [...ENGIN, "mi_outil_coupe"] },
    { id: "foreuse", label: "Foreuse", options: ["mobilite", "stabilisateurs"], fixed: { energie: "thermique" }, components: [...ENGIN, "str_fleche", "mo_stabilisateurs", "lv_treuil", "lv_cable"] },
    { id: "engin_demolition", label: "Engin de démolition", options: ["mobilite", "energie"], components: [...ENGIN, "str_tourelle", "str_fleche", "sc_radio"] },
    { id: "engin_terrassement_specialise", label: "Engin de terrassement spécialisé", options: ["mobilite", "energie", "manutention"], components: ENGIN, note: "Organes à adapter à l'engin réel." },
  ]),
  ...fam("atelier", "machine", R_LEVAGE, [
    { id: "pont_elevateur_auto", label: "Pont élévateur automobile", options: ["entrainement"], fixed: { energie: "electrique", mobilite: "fixe" }, components: [...LEV, "str_chassis", "pe_bras", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "sc_au", "sc_commandes", "el_alimentation"] },
    { id: "pont_2_colonnes", label: "Pont deux colonnes", options: ["entrainement"], fixed: { energie: "electrique", mobilite: "fixe" }, components: [...LEV, "str_chassis", "pe_bras", "hy_groupe", "hy_verins", "hy_flexibles", "sc_au", "sc_commandes", "el_alimentation"] },
    { id: "pont_4_colonnes", label: "Pont quatre colonnes", options: ["entrainement"], fixed: { energie: "electrique", mobilite: "fixe" }, components: [...LEV, "str_chassis", "pe_bras", "hy_groupe", "hy_verins", "hy_flexibles", "lv_cable", "sc_au", "sc_commandes", "el_alimentation"] },
    { id: "pont_ciseaux", label: "Pont ciseaux", options: [], fixed: { energie: "electrique", mobilite: "fixe", entrainement: "hydraulique" }, components: [...LEV, "pf_ciseaux", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "sc_au", "sc_commandes", "el_alimentation"] },
    { id: "table_elevatrice", label: "Table élévatrice", options: ["energie"], fixed: { mobilite: "fixe" }, components: [...LEV, "pf_ciseaux", "hy_groupe", "hy_verins", "hy_flexibles", "hy_securites", "sc_au", "sc_commandes", "sc_protecteurs"] },
    { id: "hayon", label: "Hayon élévateur", options: [], fixed: { energie: "hydraulique" }, components: [...LEV, "ha_plateau", "hy_groupe", "hy_verins", "hy_flexibles", "sc_commandes"] },
    { id: "monte_materiaux", label: "Monte-matériaux", options: ["energie"], components: [...LEV, "str_chassis", "mc_cabine", "lv_treuil", "lv_cable", "lv_frein", "lv_fdc", "sc_au", "sc_commandes"] },
    { id: "monte_meubles", label: "Monte-meubles", options: ["energie"], fixed: { stabilisateurs: "oui" }, components: [...LEV, "doc_abaque", "str_chassis", "str_fleche", "mc_cabine", "lv_treuil", "lv_cable", "lv_frein", "lv_fdc", "mo_stabilisateurs", "sc_au", "sc_commandes"] },
    { id: "bras_levage", label: "Bras de levage / manipulateur", options: ["energie"], components: [...LEV, "str_fut", "str_axes", "ac_prehension", "sc_commandes"] },
    { id: "equipement_chargement", label: "Équipement de chargement", options: ["energie"], components: [...LEV, "str_chassis", "hy_verins", "sc_commandes"], note: "Organes à adapter à l'équipement réel." },
    { id: "transstockeur", label: "Transstockeur", options: [], fixed: { energie: "electrique", mobilite: "rails" }, components: [...LEV, "mat_montants", "lv_translation", "lv_cable", "lv_frein", "lv_fdc", "sc_au", "sc_detection", "el_alimentation"] },
    { id: "convoyeur", label: "Convoyeur", legacy: "machine", regulatory: R_MACHINE, options: [], fixed: { energie: "electrique" }, components: [...DOC, "cv_convoyeur", "tr_reducteur", "sc_protecteurs", "el_alimentation"] },
  ]),
  ...fam("machines", "machine", R_MACHINE, [
    { id: "presse_hydraulique", label: "Presse hydraulique", options: ["commande"], fixed: { entrainement: "hydraulique" }, components: [...MACHINE, "mi_guidage", "mi_securite_hydraulique", "hy_groupe", "hy_flexibles", "sc_bimanuelle"] },
    { id: "presse_mecanique", label: "Presse mécanique", options: ["commande"], fixed: { entrainement: "mecanique" }, components: [...MACHINE, "mi_guidage", "mi_embrayage", "sc_bimanuelle"] },
    { id: "presse_plieuse", label: "Presse plieuse", options: [], fixed: { entrainement: "hydraulique" }, components: [...MACHINE, "mi_guidage", "mi_securite_hydraulique", "hy_groupe", "hy_flexibles"] },
    { id: "cisaille", label: "Cisaille", options: ["entrainement"], components: [...MACHINE, "mi_outil_coupe"] },
    { id: "massicot", label: "Massicot", options: [], components: [...MACHINE, "mi_outil_coupe", "sc_bimanuelle"] },
    { id: "scie_industrielle", label: "Scie industrielle", options: [], components: [...MACHINE, "mi_outil_coupe"] },
    { id: "tour", label: "Tour", options: [], components: [...MACHINE, "mi_guidage"] },
    { id: "fraiseuse", label: "Fraiseuse", options: [], components: [...MACHINE, "mi_guidage"] },
    { id: "machine_outil", label: "Machine-outil", options: [], components: [...MACHINE, "mi_guidage"] },
    { id: "broyeur", label: "Broyeur", options: [], components: [...MACHINE, "mi_tremie"] },
    { id: "compacteur_dechets", label: "Compacteur à déchets", options: [], fixed: { entrainement: "hydraulique" }, components: [...MACHINE, "mi_tremie", "hy_groupe", "hy_verins", "hy_flexibles"] },
    { id: "machine_production", label: "Machine de production", options: ["energie"], components: MACHINE, note: "Organes à adapter à la machine réelle." },
    { id: "manutention_automatisee", label: "Machine de manutention automatisée", options: [], components: [...MACHINE, "cv_convoyeur"] },
  ]),
];
/**
 * Toute option dont dépend un organe du type devient renseignable (sauf si le type l'impose) :
 * sinon l'organe resterait indéfiniment « à confirmer ».
 */
export const REF_TYPES: RefType[] = DECLARED_TYPES.map((t) => {
  const needed = new Set(t.options);
  for (const cid of t.components) {
    const c = COMPONENT_BY_ID.get(cid);
    for (const cond of [...(c?.when ?? []), ...(c?.points.flatMap((p) => p.when ?? []) ?? [])]) if (!t.fixed?.[cond.option]) needed.add(cond.option);
  }
  return { ...t, components: [...new Set(t.components)], options: [...needed] };
});
export const TYPE_BY_ID = new Map(REF_TYPES.map((t) => [t.id, t]));
