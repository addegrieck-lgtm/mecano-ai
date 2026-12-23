import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/documents", () => ({
  extractPdfText: vi.fn(async () => ({
    pages: ["JLG 450AJ Operator's Manual", "Specifications\nMaximum platform capacity 230 kg\nMaximum working height 15.72 m", "Daily inspection: check the platform gate closes automatically."],
    pageCount: 3,
  })),
  ocrPdfPages: vi.fn(async () => ({})),
}));
vi.mock("@/services/ai", () => ({
  aiStatus: () => ({ available: true, reason: "", external: true, provider: "Test" }),
  extractFromDocument: vi.fn(async () => [
    { kind: "caracteristique", label: "Charge maximale de la plate-forme", value: "230", unit: "kg", page: 2, quote: "Maximum platform capacity 230 kg", confidence: 95, component: "" },
    { kind: "caracteristique", label: "Hauteur de travail", value: "16", unit: "m", page: 2, quote: "Maximum working height 16 m", confidence: 90, component: "" },
    { kind: "controle", label: "Fermeture automatique du portillon", value: "", unit: "", page: 3, quote: "check the platform gate closes automatically", confidence: 90, component: "pf_plateforme" },
  ]),
}));

import { db, useTestDb } from "@/db/db";
import { bootstrap } from "@/services/bootstrap";
import { createEquipment, addEquipmentToMission, createMission } from "@/services/actions";
import { setField } from "@/components/domain/Identification";
import { runPendingJobs, buildQueries, addDocumentFromLink } from "@/services/automation";
import { setSetting } from "@/db/repo";

const PDF = btoa("%PDF-1.4 notice");
let n = 0;
beforeEach(async () => {
  useTestDb(`auto${++n}`);
  Object.defineProperty(globalThis.navigator, "onLine", { value: true, configurable: true });
  await bootstrap();
  await setSetting("prefs", { aiProvider: "anthropic", anthropicKey: "x", aiExternalConsent: true });
});

function mockServer(results: { title: string; url: string; description?: string }[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (path: string, init: { body: string }) => {
    calls.push(path);
    const body = JSON.parse(init.body);
    if (path === "/api/docsearch") return new Response(JSON.stringify({ provider: "brave", results: results.map((r) => ({ description: "", ...r, isPdf: r.url.endsWith(".pdf"), host: new URL(r.url).hostname, query: body.queries[0] })) }), { status: 200 });
    if (path === "/api/docfetch") return new Response(JSON.stringify({ access: "enregistre", base64: PDF, sha256: body.url.includes("al200") ? "c".repeat(64) : "b".repeat(64), size: 15, finalUrl: body.url }), { status: 200 });
    return new Response("{}", { status: 404 });
  });
  return calls;
}

describe("bibliothèque automatique : de la plaque à la fiche enrichie", () => {
  it("rapproche, recherche, télécharge, lit, analyse, enrichit — sans confirmation, avec journal", async () => {
    mockServer([
      { title: "450AJ Operator's Manual", url: "https://www.jlg.com/manuals/450aj-operator.pdf" },
      { title: "JLG 600S Operator Manual", url: "https://www.jlg.com/manuals/600s.pdf" },
      { title: "Genie Z-45 manual", url: "https://www.genielift.com/z45.pdf" },
    ]);
    const eq = await createEquipment({ family: "levage", label: "Nacelle 1", typeId: "pemp_articulee" });
    await setField(eq, "manufacturer", { value: "JLG", source: "ocr", status: "a_confirmer" });
    await setField((await db.equipment.get(eq.id))!, "model", { value: "450 AJ", source: "saisie", status: "confirme" });
    await runPendingJobs();

    const fresh = (await db.equipment.get(eq.id))!;
    expect(fresh.manufacturerId).toBe("mfr-jlg");
    const model = (await db.models.get(fresh.modelId!))!;
    expect(model.name).toBe("450 AJ");
    expect(fresh.modelMatch).toBe("exact");

    const docs = (await db.documents.toArray()).filter((d) => !d.deleted);
    // Seul le document du bon modèle est retenu et rattaché ; autre modèle de la marque : gamme, non rattaché ; autre marque : ignoré.
    const exact = docs.find((d) => d.url?.includes("450aj"))!;
    expect(exact.matchLevel).toBe("exact");
    expect(exact.equipmentIds).toEqual([eq.id]);
    expect(exact.access).toBe("enregistre");
    expect(exact.sha256).toBe("b".repeat(64));
    expect(exact.kind).toBe("manuel_operateur");
    expect(exact.usefulPages?.map((u) => u.page)).toContain(2);
    expect(docs.some((d) => d.url?.includes("genielift"))).toBe(false);
    const other = docs.find((d) => d.url?.includes("600s"));
    if (other) expect(other.equipmentIds).toEqual([]);

    // Extraction : la citation inventée (16 m) est écartée, les autres vérifiées.
    const ex = await db.extractions.where("documentId").equals(exact.id).toArray();
    expect(ex.map((e) => e.quote)).toContain("Maximum platform capacity 230 kg");
    expect(ex.some((e) => e.value === "16")).toBe(false);
    expect(ex.every((e) => e.status === "verifiee_texte")).toBe(true);

    // Fiche modèle enrichie (source officielle + citation vérifiée), fiche équipement complétée « à confirmer » sans écrasement.
    const m2 = (await db.models.get(model.id))!;
    expect(m2.specs.find((s) => s.value === "230")?.status).toBe("officielle");
    const eq2 = (await db.equipment.get(eq.id))!;
    expect(eq2.fields.capacity).toMatchObject({ value: "230 kg", source: "documentation", status: "a_confirmer" });

    // Point constructeur ajouté aux fiches de ce modèle seulement.
    const pts = await db.refPoints.toArray();
    expect(pts[0]).toMatchObject({ modelId: model.id, nature: "constructeur", status: "a_confirmer", page: 3 });
    const m = await createMission({ type: "vgp", date: "2026-12-22" } as never);
    const insp = await addEquipmentToMission(m.id, eq.id);
    const all = insp.sections.flatMap((s) => s.points);
    expect(all.some((p) => p.label === "Fermeture automatique du portillon" && p.nature === "constructeur" && p.uncertain)).toBe(true);
    expect(insp.results).toEqual({});

    // Journal : recherches, téléchargements, extractions consultables.
    const kinds = new Set((await db.journal.toArray()).map((j) => j.kind));
    for (const k of ["recherche", "telechargement", "classement", "extraction", "enrichissement"]) expect(kinds.has(k as never), k).toBe(true);
  });

  it("doublon détecté par empreinte ; fabricant inconnu créé « à confirmer » ; recherche non configurée sans blocage", async () => {
    mockServer([
      { title: "Acmelift AL-200 operator manual", url: "https://acme.example/al200.pdf" },
      { title: "Acmelift AL-200 notice copie", url: "https://mirror.example/al200-copie.pdf" },
    ]);
    const eq = await createEquipment({ family: "levage", label: "Palan" });
    await setField(eq, "manufacturer", { value: "Acmelift", source: "saisie", status: "confirme" });
    await setField((await db.equipment.get(eq.id))!, "model", { value: "AL-200", source: "saisie", status: "confirme" });
    await runPendingJobs();
    const maker = (await db.manufacturers.toArray()).find((m) => m.name === "Acmelift")!;
    expect(maker.status).toBe("a_confirmer");
    const docs = await db.documents.toArray();
    expect(docs.length).toBe(2);
    expect(docs.filter((d) => d.access === "enregistre").length).toBe(1);
    expect((await db.journal.toArray()).some((j) => j.kind === "doublon")).toBe(true);
  });

  it("lien collé : rattaché à l'équipement, téléchargé, lu et analysé automatiquement", async () => {
    mockServer([]);
    const eq = await createEquipment({ family: "levage", label: "Nacelle 2", typeId: "pemp_articulee" });
    await setField(eq, "manufacturer", { value: "JLG", source: "saisie", status: "confirme" });
    await setField((await db.equipment.get(eq.id))!, "model", { value: "450AJ", source: "saisie", status: "confirme" });
    await runPendingJobs();
    await expect(addDocumentFromLink("http://x.example/a.pdf")).rejects.toThrow(/https/);
    const doc = await addDocumentFromLink("https://www.jlg.com/manuals/450AJ-operator.pdf", { equipmentId: eq.id });
    expect(doc.equipmentIds).toEqual([eq.id]);
    expect(doc.matchLevel).toBe("exact");
    await runPendingJobs();
    const fresh = (await db.documents.get(doc.id))!;
    expect(fresh.access).toBe("enregistre");
    expect(fresh.pagesText?.length).toBe(3);
    expect((await db.extractions.where("documentId").equals(doc.id).count()) > 0).toBe(true);
    const again = await addDocumentFromLink("https://www.jlg.com/manuals/450AJ-operator.pdf");
    expect(again.id).toBe(doc.id);
  });

  it("requêtes structurées incluant le site officiel", () => {
    const q = buildQueries({ name: "JLG", website: "https://www.jlg.com" }, "450AJ");
    expect(q.some((x) => x.startsWith("site:jlg.com"))).toBe(true);
    expect(q[0]).toContain('"450AJ"');
  });
});
