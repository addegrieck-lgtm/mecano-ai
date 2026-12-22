import { describe, expect, it } from "vitest";
import { detectUsefulPages, guessKind, guessLanguage, matchManufacturer, matchModel, quoteOnPage, scoreResult } from "@/modules/referential/matching";
import { MANUFACTURERS } from "@/modules/referential/manufacturers";

const ctx = { manufacturer: "JLG", website: "https://www.jlg.com", model: "450AJ" };

describe("rapprochement fabricant / modèle", () => {
  it("fabricant par nom, alias, faute légère", () => {
    expect(matchManufacturer("JLG Industries", MANUFACTURERS)[0]?.item.id).toBe("jlg");
    expect(matchManufacturer("DOOSAN", MANUFACTURERS)[0]?.item.id).toBe("develon");
    expect(matchManufacturer("Konecrane", MANUFACTURERS)[0]?.item.id).toBe("konecranes");
    expect(matchManufacturer("xx", MANUFACTURERS)).toEqual([]);
  });
  it("modèle exact malgré la ponctuation, variante seulement probable", () => {
    const list = [{ id: "a", name: "450AJ" }, { id: "b", name: "450AJ Series II" }, { id: "c", name: "600S" }];
    const r = matchModel("450 AJ", list);
    expect(r[0]).toMatchObject({ item: { id: "a" }, level: "exact" });
    expect(r.find((x) => x.item.id === "b")?.level).toBe("probable");
    expect(r.some((x) => x.item.id === "c")).toBe(false);
  });
});

describe("évaluation des documents trouvés", () => {
  it("exact : fabricant + référence entière ; site officiel reconnu", () => {
    const r = scoreResult({ title: "450AJ Operator's Manual", url: "https://csapps.jlg.com/manuals/450aj.pdf", description: "" }, ctx);
    expect(r.level).toBe("exact");
    expect(r.official).toBe(true);
    expect(r.kind).toBe("manuel_operateur");
  });
  it("forme « 450 AJ » acceptée, « 45 » dans 450AJ refusé", () => {
    expect(scoreResult({ title: "JLG 450 AJ service manual", url: "https://example.org/a.pdf", description: "" }, ctx).level).toBe("exact");
    const short = scoreResult({ title: "JLG 450AJ manual", url: "https://example.org/a.pdf", description: "" }, { ...ctx, model: "45" });
    expect(short.level).not.toBe("exact");
  });
  it("autre fabricant : non pertinent ; autre modèle de la marque : pas exact", () => {
    expect(scoreResult({ title: "Genie Z-45 manual", url: "https://www.genielift.com/z45.pdf", description: "" }, ctx).level).toBe("non_pertinent");
    expect(scoreResult({ title: "JLG 600S operator manual", url: "https://www.jlg.com/600s.pdf", description: "" }, ctx).level).not.toBe("exact");
  });
});

describe("lecture des documents", () => {
  it("type, langue, pages utiles, citation vérifiée", () => {
    expect(guessKind("Notice d'utilisation et d'entretien")).toBe("notice_utilisation");
    expect(guessKind("Parts Manual 450AJ")).toBe("pieces");
    expect(guessLanguage("Le palan est livré avec la notice et les instructions pour une utilisation sûre dans les ateliers. Les opérateurs doivent lire la notice avant la mise en service. La charge est indiquée sur la plaque et les crochets sont équipés de linguets pour une utilisation avec des élingues.")).toBe("fr");
    const pages = ["Sommaire", "Caractéristiques techniques\nCharge nominale 230 kg", "Inspection quotidienne"];
    expect(detectUsefulPages(pages).map((p) => p.page)).toEqual([2, 3]);
    expect(quoteOnPage(pages[1], "charge  nominale 230 KG")).toBe(true);
    expect(quoteOnPage(pages[1], "charge nominale 250 kg")).toBe(false);
  });
});
