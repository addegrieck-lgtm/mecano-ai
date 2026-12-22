import type { DataStatus } from "./model";

/**
 * Référentiel réglementaire : textes cités par leur intitulé officiel, avec un lien de recherche
 * sur Légifrance. Les périodicités et contenus ne sont pas recopiés ici : ils se lisent dans le
 * texte en vigueur. Chaque entrée reste « à confirmer » tant que l'inspecteur ne l'a pas vérifiée,
 * et rien n'est extrapolé d'une famille d'équipements à une autre.
 */

export interface RegulatoryRef {
  id: string;
  title: string;
  kind: "code" | "arrete" | "europe" | "guide";
  /** Ce que couvre le texte, en termes généraux. */
  scope: string;
  /** Précaution d'application. */
  caution?: string;
  url: string;
  status: DataStatus;
  /** Date de dernière vérification du lien ou du contenu par l'inspecteur. */
  checkedAt?: string;
  builtin?: boolean;
}

const legifrance = (q: string) => `https://www.legifrance.gouv.fr/search/all?tab_selection=all&searchField=ALL&query=${encodeURIComponent(q)}`;

export const REGULATORY: RegulatoryRef[] = [
  {
    id: "ct-vgp",
    title: "Code du travail — vérifications générales périodiques des équipements de travail (articles R. 4323-23 et suivants)",
    kind: "code",
    scope: "Principe des vérifications générales périodiques des équipements de travail ; contenu et équipements concernés précisés par arrêtés.",
    caution: "Vérifier la rédaction en vigueur et l'arrêté applicable à l'équipement.",
    url: legifrance("R4323-23 code du travail vérifications générales périodiques"),
    status: "a_confirmer",
    builtin: true,
  },
  {
    id: "arr-levage-2004",
    title: "Arrêté du 1er mars 2004 relatif aux vérifications des appareils et accessoires de levage",
    kind: "arrete",
    scope: "Appareils et accessoires de levage : vérifications lors de la mise en service, de la remise en service et vérifications générales périodiques.",
    caution: "Le champ d'application, la périodicité et le contenu (dont les éventuels essais) se lisent dans le texte : ne pas l'appliquer à un équipement qui n'est pas utilisé pour le levage.",
    url: legifrance("arrêté du 1er mars 2004 vérifications des appareils et accessoires de levage"),
    status: "a_confirmer",
    builtin: true,
  },
  {
    id: "arr-carnet-2004",
    title: "Arrêté du 2 mars 2004 relatif au carnet de maintenance des appareils de levage",
    kind: "arrete",
    scope: "Tenue du carnet de maintenance pour les appareils de levage visés par le texte.",
    caution: "Vérifier si l'appareil entre dans le champ du texte.",
    url: legifrance("arrêté du 2 mars 2004 carnet de maintenance appareils de levage"),
    status: "a_confirmer",
    builtin: true,
  },
  {
    id: "arr-vgp-1993",
    title: "Arrêté du 5 mars 1993 soumettant certains équipements de travail à l'obligation de faire l'objet des vérifications générales périodiques",
    kind: "arrete",
    scope: "Liste d'équipements de travail (notamment certaines presses et machines) soumis à vérifications générales périodiques.",
    caution: "Vérifier que la machine figure dans la liste du texte en vigueur.",
    url: legifrance("arrêté du 5 mars 1993 vérifications générales périodiques équipements de travail"),
    status: "a_confirmer",
    builtin: true,
  },
  {
    id: "eu-machines",
    title: "Directive 2006/42/CE « Machines » et règlement (UE) 2023/1230 relatif aux machines",
    kind: "europe",
    scope: "Exigences de conception et de mise sur le marché des machines neuves (marquage CE, notice d'instructions).",
    caution: "Concerne la conception et la mise sur le marché, pas la vérification périodique en service. Vérifier la date d'application du règlement.",
    url: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32023R1230",
    status: "a_confirmer",
    builtin: true,
  },
  {
    id: "inrs",
    title: "INRS — publications sur les équipements de travail et leurs vérifications",
    kind: "guide",
    scope: "Guides et brochures techniques de référence (non réglementaires).",
    url: "https://www.inrs.fr/",
    status: "a_confirmer",
    builtin: true,
  },
];
export const REGULATORY_BY_ID = new Map(REGULATORY.map((r) => [r.id, r]));
