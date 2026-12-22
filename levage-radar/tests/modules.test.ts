import { describe, expect, it } from "vitest";
import { parseCapacity, computeReferenceLoad, candidateCoefficients } from "@/modules/test-engine";
import { parsePlate } from "@/modules/plate-parser";
import { punctuateDictation, professionalize, preservesFigures } from "@/modules/text";
import { findConflicts, moveTo, wazeUrl, googleMapsUrl, appleMapsUrl, endOf } from "@/modules/planning";
import { computeAlerts } from "@/modules/alerts";
import { antiOubli, inspectionProgress } from "@/modules/inspection";
import { builtinTemplates, templateFor } from "@/modules/seed-templates";
import type { Appointment, ChecklistTemplate, Coefficient, Equipment, IdField, Inspection, Mission } from "@/db/types";

const now = "2026-01-01T00:00:00.000Z";
const field = (value: string, status: IdField["status"] = "confirme"): IdField => ({ value, source: "saisie", status, updatedAt: now });
const coef = (p: Partial<Coefficient> = {}): Coefficient => ({ id: "c1", createdAt: now, updatedAt: now, label: "Statique", value: 1.25, family: "pont_roulant", testKind: "statique", source: "Référentiel X art. 1", status: "verifie", ...p });

describe("moteur d'essais", () => {
  it("lit les capacités usuelles", () => {
    expect(parseCapacity("3,2 t")).toMatchObject({ value: 3.2, unit: "t" });
    expect(parseCapacity("1 000 kg")).toMatchObject({ value: 1000, unit: "kg" });
    expect(parseCapacity("500kg")).toMatchObject({ value: 500, unit: "kg" });
  });
  it("refuse les valeurs ambiguës ou sans unité", () => {
    expect(parseCapacity("1.250 kg")).toBeNull();
    expect(parseCapacity("1250")).toBeNull();
    expect(parseCapacity("environ 2 t")).toBeNull();
    expect(parseCapacity("")).toBeNull();
  });
  it("calcule seulement avec capacité confirmée et coefficient vérifié sourcé", () => {
    const eq = { fields: { capacity: field("3,2 t") } } as Pick<Equipment, "fields">;
    const r = computeReferenceLoad(eq, coef());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.calc.result).toBe(4);
      expect(r.calc.unit).toBe("t");
      expect(r.calc.validation).toBe("a_confirmer");
      expect(r.calc.source).toContain("Référentiel X");
    }
  });
  it("bloque sans coefficient, avec coefficient non vérifié ou sans source", () => {
    const eq = { fields: { capacity: field("3,2 t") } } as Pick<Equipment, "fields">;
    expect(computeReferenceLoad(eq, undefined)).toEqual({ ok: false, blockers: ["coefficient_absent"] });
    const r = computeReferenceLoad(eq, coef({ status: "a_confirmer", source: " " }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.blockers).toEqual(["coefficient_non_verifie", "coefficient_sans_source"]);
  });
  it("bloque si la capacité est à confirmer, illisible ou absente", () => {
    const r1 = computeReferenceLoad({ fields: { capacity: field("3,2 t", "a_confirmer") } }, coef());
    expect(!r1.ok && r1.blockers).toContain("capacite_non_confirmee");
    const r2 = computeReferenceLoad({ fields: { capacity: field("3 tonnes env.") } }, coef());
    expect(!r2.ok && r2.blockers).toContain("capacite_illisible");
    const r3 = computeReferenceLoad({ fields: {} }, coef());
    expect(!r3.ok && r3.blockers).toContain("capacite_absente");
  });
  it("ne propose que les coefficients de la famille et de l'essai", () => {
    const list = [coef(), coef({ id: "c2", family: "chariot" }), coef({ id: "c3", testKind: "dynamique" }), coef({ id: "c4", family: "toutes" })];
    expect(candidateCoefficients(list, "pont_roulant", "VGP", "statique").map((c) => c.id).sort()).toEqual(["c1", "c4"]);
  });
});

describe("lecture de plaque", () => {
  it("extrait les valeurs après un libellé reconnu, avec la confiance OCR", () => {
    const c = parsePlate([
      { text: "Fabricant : ACME", confidence: 91 },
      { text: "Type: PR-200", confidence: 88 },
      { text: "N° de série : SN12345", confidence: 80 },
      { text: "Année 2015", confidence: 85 },
      { text: "CMU 3,2 t", confidence: 90 },
    ]);
    const get = (k: string) => c.find((x) => x.key === k);
    expect(get("manufacturer")?.value).toBe("ACME");
    expect(get("serial")?.value).toBe("SN12345");
    expect(get("year")?.value).toBe("2015");
    expect(get("capacity")?.value).toContain("3,2");
    expect(get("serial")!.confidence).toBeLessThanOrEqual(80);
  });
  it("n'invente rien sur un texte sans libellé", () => {
    expect(parsePlate([{ text: "XJ 7781 ### ~~", confidence: 40 }])).toEqual([]);
  });
  it("rejette une année hors plage", () => {
    expect(parsePlate([{ text: "Année 1850", confidence: 90 }]).find((x) => x.key === "year")).toBeUndefined();
  });
});

describe("texte", () => {
  it("applique la ponctuation dictée", () => {
    expect(punctuateDictation("usure du crochet virgule à surveiller point")).toBe("Usure du crochet, à surveiller.");
  });
  it("la mise en forme ne change pas les valeurs", () => {
    const src = "euh usure crochet 12 mm pb de linguet";
    const out = professionalize(src);
    expect(out).toContain("12 mm");
    expect(out).toContain("problème");
    expect(preservesFigures(src, out)).toBe(true);
  });
  it("détecte une valeur modifiée", () => {
    expect(preservesFigures("jeu de 12 mm", "jeu de 15 mm")).toBe(false);
  });
});

const appt = (p: Partial<Appointment>): Appointment => ({ id: "a", createdAt: now, updatedAt: now, missionType: "VGP", status: "planifiee", log: { pauses: [] }, ...p });

describe("planning", () => {
  it("détecte les chevauchements sans tenir compte des annulées", () => {
    const a = appt({ id: "a", date: "2026-02-02", start: "08:00", durationMin: 120 });
    const b = appt({ id: "b", date: "2026-02-02", start: "09:30", durationMin: 60 });
    const c = appt({ id: "c", date: "2026-02-02", start: "09:00", durationMin: 60, status: "annulee" });
    const d = appt({ id: "d", date: "2026-02-02", start: "10:00", durationMin: 60 });
    expect(findConflicts(a, [a, b, c, d]).map((x) => x.id)).toEqual(["b"]);
  });
  it("déplace en conservant la durée", () => {
    expect(moveTo(appt({ start: "08:00", durationMin: 90 }), "2026-02-03", "13:15")).toEqual({ date: "2026-02-03", start: "13:15", end: "14:45" });
    expect(endOf({ start: "08:00", durationMin: 30 })).toBe("08:30");
  });
  it("construit les liens de navigation avec l'adresse encodée", () => {
    const addr = "12 rue de l'Église, 75001 Paris";
    expect(wazeUrl(addr)).toBe(`https://waze.com/ul?q=${encodeURIComponent(addr)}&navigate=yes`);
    expect(googleMapsUrl(addr)).toContain(encodeURIComponent(addr));
    expect(appleMapsUrl(addr)).toContain(encodeURIComponent(addr));
  });
});

describe("alertes", () => {
  const companies = new Map();
  it("rappel, départ et retard sans doublon", () => {
    const at = (h: number, m: number) => new Date(2026, 1, 2, h, m);
    const a = appt({ id: "x", date: "2026-02-02", start: "10:00", durationMin: 60 });
    const kinds = (d: Date) => computeAlerts([a], [], companies, d, 30).map((x) => x.kind);
    expect(kinds(at(9, 15))).toEqual(["rappel"]);
    expect(kinds(at(9, 45))).toEqual(["depart"]);
    expect(kinds(at(10, 10))).toEqual(["non_commencee"]);
    expect(kinds(at(10, 45))).toEqual(["retard"]);
    expect(computeAlerts([{ ...a, status: "sur_place" }], [], companies, at(10, 45), 30).filter((x) => x.kind === "retard")).toEqual([]);
  });
});

describe("checklists et anti-oubli", () => {
  const tpls = builtinTemplates().map((t) => ({ ...t, createdAt: now, updatedAt: now })) as ChecklistTemplate[];
  it("choisit le modèle personnel avant le modèle intégré", () => {
    const own = { ...tpls.find((t) => t.family === "palan")!, id: "mine", builtin: false };
    expect(templateFor([...tpls, own], "palan")?.id).toBe("mine");
    expect(templateFor(tpls, "levage")?.family).toBe("palan");
    expect(templateFor(tpls, "divers")?.family).toBe("toutes");
  });
  it("ne compte jamais un point non renseigné comme conforme", () => {
    const t = tpls[0];
    const insp = { sections: t.sections, results: {} } as Pick<Inspection, "sections" | "results">;
    const p = inspectionProgress(insp);
    expect(p.done).toBe(0);
    expect(p.pending).toBe(p.total);
  });
  it("signale les oublis principaux", () => {
    const t = tpls[0];
    const pt = t.sections[0].points[0];
    const mission = { id: "m", createdAt: now, updatedAt: now, ref: "MI-1", companyId: "c", date: "2026-02-02", type: "VGP", status: "en_cours" } as Mission;
    const eq = { id: "e", createdAt: now, updatedAt: now, family: "pont_roulant", label: "PR", fields: {} } as Equipment;
    const insp = { id: "i", createdAt: now, updatedAt: now, missionId: "m", equipmentId: "e", order: 1, sections: t.sections, results: { [pt.id]: { state: "anomalie", updatedAt: now } }, status: "en_cours" } as Inspection;
    const f = antiOubli({ mission, inspections: [insp], equipment: new Map([["e", eq]]), observations: [], tests: [], photos: [], documents: [] });
    const text = f.map((x) => x.message).join(" | ");
    expect(f.some((x) => x.level === "bloquant")).toBe(true);
    expect(text).toMatch(/site|établissement/i);
    expect(text).toMatch(/série/i);
    expect(text).toMatch(/observation/i);
  });
});

describe("lecture de plaque : champs étendus", async () => {
  const { parsePlate } = await import("@/modules/plate-parser");
  it("hauteur de levage, portée, masse", () => {
    const r = parsePlate([
      { text: "Hauteur de levage : 6 m", confidence: 90 },
      { text: "Portée 12,5 m", confidence: 90 },
      { text: "Masse à vide 2450 kg", confidence: 85 },
      { text: "CMU 1000 kg", confidence: 92 },
    ]);
    const by = Object.fromEntries(r.map((c) => [c.key, c.value]));
    expect(by.liftHeight).toBe("6 m");
    expect(by.span).toBe("12,5 m");
    expect(by.mass).toMatch(/2450 kg/);
    expect(by.capacity).toBe("1000 kg");
  });
});
