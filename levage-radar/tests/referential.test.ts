import { describe, expect, it } from "vitest";
import { COMPONENTS, COMPONENT_BY_ID } from "@/modules/referential/components";
import { OPTION_BY_ID, REF_FAMILIES, REF_TYPES, TYPE_BY_ID } from "@/modules/referential/catalog";
import { REGULATORY_BY_ID } from "@/modules/referential/regulatory";
import { composeChecklist, presence } from "@/modules/referential/compose";
import { FAMILIES } from "@/db/types";

const conf = (v: Record<string, string>, status: "confirme" | "a_confirmer" = "confirme") =>
  Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value, status, updatedAt: "2026-01-01" }]));

describe("référentiel technique : intégrité", () => {
  it("identifiants uniques, références existantes", () => {
    expect(new Set(COMPONENTS.map((c) => c.id)).size).toBe(COMPONENTS.length);
    expect(new Set(REF_TYPES.map((t) => t.id)).size).toBe(REF_TYPES.length);
    const pointIds = COMPONENTS.flatMap((c) => c.points.map((p) => p.id));
    expect(new Set(pointIds).size).toBe(pointIds.length);
    for (const t of REF_TYPES) {
      expect(REF_FAMILIES.some((f) => f.id === t.family), t.id).toBe(true);
      expect(t.legacy in FAMILIES, t.id).toBe(true);
      for (const c of t.components) expect(COMPONENT_BY_ID.has(c), `${t.id} → ${c}`).toBe(true);
      for (const o of t.options) expect(OPTION_BY_ID.has(o), `${t.id} option ${o}`).toBe(true);
      for (const r of t.regulatory ?? []) expect(REGULATORY_BY_ID.has(r), `${t.id} règl. ${r}`).toBe(true);
    }
  });

  it("toute option conditionnant un organe d'un type est renseignable ou imposée", () => {
    const gaps: string[] = [];
    for (const t of REF_TYPES)
      for (const cid of t.components) {
        const c = COMPONENT_BY_ID.get(cid)!;
        const conds = [...(c.when ?? []), ...c.points.flatMap((p) => p.when ?? [])];
        for (const cond of conds) if (!t.options.includes(cond.option) && !t.fixed?.[cond.option]) gaps.push(`${t.id}/${cid}: ${cond.option}`);
      }
    expect([...new Set(gaps)]).toEqual([]);
  });

  it("les valeurs imposées et conditions utilisent des choix existants", () => {
    for (const t of REF_TYPES)
      for (const [o, v] of Object.entries(t.fixed ?? {})) expect(OPTION_BY_ID.get(o)?.choices.some((c) => c.id === v), `${t.id} ${o}=${v}`).toBe(true);
    for (const c of COMPONENTS)
      for (const cond of [...(c.when ?? []), ...c.points.flatMap((p) => p.when ?? [])])
        for (const v of cond.in) expect(OPTION_BY_ID.get(cond.option)?.choices.some((x) => x.id === v), `${c.id} ${cond.option}=${v}`).toBe(true);
  });

  it("aucun point préchargé n'est présenté comme réglementaire", () => {
    expect(COMPONENTS.flatMap((c) => c.points).filter((p) => p.nature === "reglementaire")).toEqual([]);
  });

  it("volumétrie : familles A–G, types, organes et points", () => {
    expect(REF_FAMILIES.length).toBe(7);
    expect(REF_TYPES.length).toBeGreaterThanOrEqual(90);
    expect(COMPONENTS.flatMap((c) => c.points).length).toBeGreaterThanOrEqual(200);
  });
});

describe("composition de la fiche selon la configuration", () => {
  const palanCable = TYPE_BY_ID.get("palan_cable")!;
  const pelle = TYPE_BY_ID.get("pelle_pneus")!;

  it("palan à câble : pas de chaîne de levage (imposé par le type)", () => {
    const { sections, excluded } = composeChecklist(palanCable, undefined);
    expect(sections.some((s) => s.componentId === "lv_chaine")).toBe(false);
    expect(excluded.map((e) => e.id)).toContain("lv_chaine");
    expect(sections.some((s) => s.componentId === "lv_cable")).toBe(true);
  });

  it("radiocommande : organe « à confirmer » tant que la commande n'est pas confirmée", () => {
    const unknown = composeChecklist(palanCable, undefined);
    expect(unknown.sections.find((s) => s.componentId === "sc_radio")?.uncertain).toBe(true);
    const pendentif = composeChecklist(palanCable, conf({ commande: "pendentif" }));
    expect(pendentif.sections.some((s) => s.componentId === "sc_radio")).toBe(false);
    const nonConfirme = composeChecklist(palanCable, conf({ commande: "pendentif" }, "a_confirmer"));
    expect(nonConfirme.sections.find((s) => s.componentId === "sc_radio")?.uncertain).toBe(true);
  });

  it("pelle sur pneus : pneumatiques présents, chenilles écartées ; levage seulement si utilisé en manutention", () => {
    const sans = composeChecklist(pelle, conf({ manutention: "non", stabilisateurs: "oui" }));
    expect(sans.sections.some((s) => s.componentId === "mo_roues")).toBe(true);
    expect(sans.sections.some((s) => s.componentId === "mo_chenilles")).toBe(false);
    expect(sans.sections.some((s) => s.componentId === "str_levage_engin")).toBe(false);
    const avec = composeChecklist(pelle, conf({ manutention: "oui", stabilisateurs: "oui" }));
    expect(avec.sections.some((s) => s.componentId === "str_levage_engin")).toBe(true);
  });

  it("aucun état n'est prérempli ; points perso ajoutés à leur organe", () => {
    const { sections } = composeChecklist(palanCable, undefined, [
      { id: "x1", createdAt: "", updatedAt: "", componentId: "lv_crochet", label: "Point constructeur", method: "visuel", nature: "constructeur", status: "validee" },
    ]);
    const crochet = sections.find((s) => s.componentId === "lv_crochet")!;
    expect(crochet.points.at(-1)?.label).toBe("Point constructeur");
    expect(JSON.stringify(sections)).not.toMatch(/"state"/);
  });

  it("presence : sans condition = présent", () => {
    expect(presence(palanCable, undefined)).toBe("present");
  });
});
