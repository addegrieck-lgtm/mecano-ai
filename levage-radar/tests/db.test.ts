import { describe, expect, it, beforeEach } from "vitest";
import { db, useTestDb } from "@/db/db";
import { create, update, remove, restore } from "@/db/repo";
import { bootstrap } from "@/services/bootstrap";
import { createMission, addEquipmentToMission, createEquipment, missionFromAppointment, markArrived, startInspection, pauseInspection, resumeInspection, finishAppointment } from "@/services/actions";
import { loadDemo, purgeDemo } from "@/services/demo";
import type { Appointment, Company } from "@/db/types";

let n = 0;
beforeEach(async () => {
  useTestDb(`t${++n}`);
  await bootstrap();
});

describe("stockage local", () => {
  it("installe les checklists et la bibliothèque intégrées hors file d'envoi", async () => {
    expect(await db.templates.count()).toBeGreaterThan(5);
    expect(await db.library.count()).toBeGreaterThan(10);
    expect(await db.outbox.count()).toBe(0);
  });
  it("journalise, met en file d'envoi et supprime de façon réversible", async () => {
    const c = await create<Company>("companies", { name: "ACME" }, "créée");
    await update<Company>("companies", c.id, { name: "ACME 2" });
    expect(await db.outbox.get(`companies:${c.id}`)).toBeTruthy();
    await remove("companies", c.id, "supprimée");
    expect((await db.companies.get(c.id))?.deleted).toBe(true);
    await restore("companies", c.id, "restaurée");
    expect((await db.companies.get(c.id))?.deleted).toBeFalsy();
    expect(await db.audit.where("entityId").equals(c.id).count()).toBeGreaterThanOrEqual(3);
  });
  it("crée la fiche individuelle avec la checklist de la famille, sans aucun point conforme", async () => {
    const c = await create<Company>("companies", { name: "ACME" });
    const m = await createMission({ companyId: c.id, date: "2026-02-02", type: "VGP" });
    expect(m.ref).toMatch(/^MI-20260202-\d{2}$/);
    const e = await createEquipment({ family: "pont_roulant", label: "PR1" });
    const i = await addEquipmentToMission(m.id, e.id);
    expect(i.sections.length).toBeGreaterThan(0);
    expect(Object.keys(i.results)).toEqual([]);
  });
  it("de l'intervention à la mission, avec les heures réelles", async () => {
    const c = await create<Company>("companies", { name: "ACME" });
    let a = await create<Appointment>("appointments", { companyId: c.id, missionType: "MES", status: "planifiee", date: "2026-02-02", start: "08:00", durationMin: 60, log: { pauses: [] } });
    const m = await missionFromAppointment(a);
    expect(m.type).toBe("MES");
    expect((await missionFromAppointment((await db.appointments.get(a.id))!)).id).toBe(m.id);
    a = (await db.appointments.get(a.id))!;
    await markArrived(a);
    await startInspection((await db.appointments.get(a.id))!);
    await pauseInspection((await db.appointments.get(a.id))!);
    await resumeInspection((await db.appointments.get(a.id))!);
    await finishAppointment((await db.appointments.get(a.id))!);
    const done = (await db.appointments.get(a.id))!;
    expect(done.status).toBe("terminee");
    expect(done.log.arrivedAt && done.log.startedAt && done.log.finishedAt).toBeTruthy();
    expect(done.log.pauses[0].to).toBeTruthy();
    expect((await db.missions.get(m.id))!.status).toBe("en_cours");
  });
  it("données de démonstration marquées et supprimables", async () => {
    await loadDemo();
    expect(await db.companies.filter((c) => !!c.demo).count()).toBe(2);
    expect((await db.companies.toArray()).every((c) => c.demo)).toBe(true);
    await purgeDemo();
    expect(await db.companies.filter((c) => !c.deleted).count()).toBe(0);
    expect(await db.inspections.filter((i) => !i.deleted).count()).toBe(0);
  });
});
