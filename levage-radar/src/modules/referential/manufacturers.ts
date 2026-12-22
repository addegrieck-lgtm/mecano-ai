import type { DataStatus } from "./model";

/**
 * Fabricants préchargés. Le site indiqué a été joint le 22/12/2026 :
 * - « fiable » : site joint et identité du fabricant reconnue (page ou redirection explicite) ;
 * - « a_confirmer » : site protégé contre les robots, injoignable ou identité non vérifiée.
 * Aucun modèle n'est préchargé : les modèles sont créés à partir des plaques et des documentations
 * réellement trouvées, avec leur source.
 */
export interface BuiltinManufacturer {
  id: string;
  name: string;
  aliases?: string[];
  brands?: string[];
  families: string[];
  website?: string;
  status: DataStatus;
  note?: string;
  portals?: { label: string; url: string; account: boolean }[];
}

const CHECK = "Site joint le 22/12/2026";
const BOT = "Site existant mais protégé contre la consultation automatique : identité à confirmer";
const KO = "Site non joignable lors de la vérification : à confirmer";

const m = (id: string, name: string, families: string[], website: string | undefined, status: DataStatus, extra: Partial<BuiltinManufacturer> = {}): BuiltinManufacturer => ({
  id,
  name,
  families,
  website,
  status,
  note: status === "fiable" ? CHECK : extra.note ?? KO,
  ...extra,
});

export const MANUFACTURERS: BuiltinManufacturer[] = [
  // Levage
  m("konecranes", "Konecranes", ["levage"], "https://www.konecranes.com", "fiable"),
  m("verlinde", "Verlinde", ["levage"], "https://www.verlinde.com", "fiable"),
  m("demag", "Demag", ["levage"], "https://www.demagcranes.com", "fiable", { aliases: ["Demag Cranes"] }),
  m("abus", "ABUS Kransysteme", ["levage"], "https://www.abus-kransysteme.de", "fiable", { aliases: ["ABUS"] }),
  m("stahl", "STAHL CraneSystems", ["levage"], "https://www.stahlcranes.com", "fiable", { aliases: ["STAHL", "Stahl"], note: "Site joint le 22/12/2026 (redirige vers Columbus McKinnon)" }),
  m("gis", "GIS AG", ["levage"], "https://www.gis-ag.ch", "fiable", { aliases: ["GIS"] }),
  m("swf", "SWF Krantechnik", ["levage"], "https://www.swfkrantechnik.com", "fiable", { aliases: ["SWF"] }),
  m("ghcranes", "GH Cranes & Components", ["levage"], "https://www.ghcranes.com", "a_confirmer", { aliases: ["GH", "GH Cranes"], note: "Site joint, identité non vérifiée automatiquement" }),
  m("donati", "Donati Sollevamenti", ["levage"], "https://www.donaticranes.com", "fiable", { aliases: ["Donati"] }),
  m("jaso", "JASO Industrial Cranes", ["levage"], "https://www.jaso.com", "a_confirmer", { aliases: ["JASO"], note: "Site joint, identité non vérifiée automatiquement" }),
  // Chariots
  m("fenwick", "Fenwick", ["manutention"], "https://www.fenwick-linde.fr", "fiable", { aliases: ["Fenwick-Linde", "Fenwick Linde"] }),
  m("linde", "Linde Material Handling", ["manutention"], "https://www.linde-mh.com", "fiable", { aliases: ["Linde"] }),
  m("still", "STILL", ["manutention"], "https://www.still.fr", "fiable"),
  m("toyota", "Toyota Material Handling", ["manutention"], "https://toyota-forklifts.eu", "fiable", { aliases: ["Toyota", "BT"] }),
  m("jungheinrich", "Jungheinrich", ["manutention"], "https://www.jungheinrich.fr", "fiable"),
  m("hyster", "Hyster", ["manutention"], "https://www.hyster.com", "fiable"),
  m("yale", "Yale", ["manutention"], "https://www.yale.com", "fiable"),
  m("mitsubishi", "Mitsubishi Logisnext (chariots)", ["manutention"], "https://www.mitforklift.com", "a_confirmer", { aliases: ["Mitsubishi"], note: BOT }),
  m("manitou", "Manitou", ["manutention", "pemp"], "https://www.manitou.com", "a_confirmer", { note: BOT }),
  m("merlo", "Merlo", ["manutention"], "https://www.merlo.com", "fiable"),
  m("jcb", "JCB", ["manutention", "chantier"], "https://www.jcb.com", "a_confirmer", { note: BOT }),
  m("cat_lift", "Cat Lift Trucks", ["manutention"], "https://www.catlifttruck.com", "fiable", { aliases: ["Cat chariots"] }),
  // Nacelles
  m("haulotte", "Haulotte", ["pemp"], "https://www.haulotte.fr", "fiable"),
  m("jlg", "JLG", ["pemp", "manutention"], "https://www.jlg.com", "fiable", {
    portals: [
      { label: "JLG — manuels service, opérateur et pièces", url: "https://www.jlg.com/en/technology-innovation/directaccess/service-operator-parts-manuals", account: false },
      { label: "JLG — manuels en ligne", url: "https://csapps.jlg.com/OnlineManuals/Browse.aspx", account: false },
    ],
  }),
  m("genie", "Genie", ["pemp"], "https://www.genielift.com", "fiable"),
  m("skyjack", "Skyjack", ["pemp"], "https://www.skyjack.com", "fiable"),
  m("dingli", "Dingli", ["pemp"], "https://www.cndingli.com", "fiable"),
  m("snorkel", "Snorkel", ["pemp"], "https://www.snorkellifts.com", "a_confirmer", { note: BOT }),
  m("niftylift", "Niftylift", ["pemp"], "https://www.niftylift.com", "fiable"),
  // Engins
  m("caterpillar", "Caterpillar", ["chantier"], "https://www.cat.com", "fiable", { aliases: ["CAT", "Cat"] }),
  m("komatsu", "Komatsu", ["chantier"], "https://www.komatsu.eu", "fiable"),
  m("volvo_ce", "Volvo CE", ["chantier"], "https://www.volvoce.com", "fiable", { aliases: ["Volvo", "Volvo Construction Equipment"] }),
  m("liebherr", "Liebherr", ["chantier", "levage", "manutention"], "https://www.liebherr.com", "fiable", {
    portals: [{ label: "MyLiebherr (compte client requis)", url: "https://www.liebherr.com/en-int/group/about-liebherr/services/myliebherr/myliebherr-3935397", account: true }],
  }),
  m("hitachi", "Hitachi Construction Machinery", ["chantier"], "https://www.hitachicm.eu", "a_confirmer", { aliases: ["Hitachi"], note: BOT }),
  m("develon", "Develon (ex-Doosan)", ["chantier"], "https://eu.develon-ce.com", "fiable", { aliases: ["Develon", "Doosan"] }),
  m("hyundai_ce", "HD Hyundai Construction Equipment", ["chantier"], "https://www.hd-hyundaice.com", "fiable", { aliases: ["Hyundai", "Hyundai CE"] }),
  m("kubota", "Kubota", ["chantier"], "https://www.kubota-eu.com", "fiable"),
  m("bobcat", "Bobcat", ["chantier", "manutention"], "https://www.bobcat.com", "fiable"),
  m("takeuchi", "Takeuchi", ["chantier"], "https://www.takeuchi-us.com", "fiable"),
  m("yanmar", "Yanmar", ["chantier"], "https://www.yanmar.com", "a_confirmer", { note: BOT }),
  m("case", "CASE Construction Equipment", ["chantier"], "https://www.casece.com", "fiable", { aliases: ["Case"] }),
  m("new_holland", "New Holland Construction", ["chantier"], "https://construction.newholland.com", "fiable", { aliases: ["New Holland"] }),
  m("wacker_neuson", "Wacker Neuson", ["chantier"], "https://www.wackerneuson.com", "fiable"),
  m("mecalac", "Mecalac", ["chantier"], "https://www.mecalac.com", "fiable"),
  // Grues
  m("tadano", "Tadano", ["levage"], "https://www.tadano.com", "a_confirmer", { note: BOT }),
  m("grove", "Grove (Manitowoc)", ["levage"], "https://www.manitowoc.com", "fiable", { aliases: ["Grove"] }),
  m("potain", "Potain (Manitowoc)", ["levage"], "https://www.manitowoc.com", "fiable", { aliases: ["Potain"] }),
  m("terex", "Terex", ["levage", "pemp"], "https://www.terex.com", "fiable"),
  m("palfinger", "Palfinger", ["levage"], "https://www.palfinger.com", "fiable"),
  m("hiab", "Hiab", ["levage"], "https://www.hiab.com", "fiable"),
  m("fassi", "Fassi", ["levage"], "https://www.fassi.com", "fiable"),
  m("effer", "Effer", ["levage"], "https://www.effer.com", "fiable", { note: "Site joint le 22/12/2026 (redirige vers Hiab)" }),
  m("sennebogen", "Sennebogen", ["levage", "chantier"], "https://www.sennebogen.com", "fiable"),
  // Industriel / atelier
  m("schuler", "Schuler", ["machines"], "https://www.schulergroup.com", "fiable"),
  m("haco", "Haco", ["machines"], "https://www.hacogroup.com", "a_confirmer", { note: "Site joint, identité non vérifiée automatiquement" }),
  m("amada", "Amada", ["machines"], "https://www.amada.eu", "fiable"),
  m("trumpf", "Trumpf", ["machines"], "https://www.trumpf.com", "a_confirmer", { note: BOT }),
  m("bystronic", "Bystronic", ["machines"], "https://www.bystronic.com", "fiable"),
  m("durma", "Durma", ["machines"], "https://www.durmazlar.com.tr", "fiable", { aliases: ["Durmazlar"] }),
  m("boschert", "Boschert", ["machines"], "https://www.boschert.de", "fiable"),
  m("nussbaum", "Nussbaum", ["atelier"], undefined, "a_confirmer"),
  m("ravaglioli", "Ravaglioli", ["atelier"], undefined, "a_confirmer"),
  m("rotary", "Rotary Lift", ["atelier"], "https://www.rotarylift.com", "a_confirmer", { aliases: ["Rotary"], note: BOT }),
  m("maha", "MAHA", ["atelier"], "https://www.maha.de", "fiable", { aliases: ["Maha"] }),
];
