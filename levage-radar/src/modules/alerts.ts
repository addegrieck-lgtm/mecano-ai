import type { Appointment, Company, Mission } from "@/db/types";
import { findConflicts } from "./planning";
import { isoDate, timeToMin } from "@/lib/util";

export interface Alert {
  key: string;
  kind: "rappel" | "depart" | "non_commencee" | "retard" | "mission_non_finalisee" | "conflit";
  level: "info" | "attention" | "urgent";
  title: string;
  detail: string;
  to: string;
}

const ACTIVE = ["planifiee", "confirmee"];

/**
 * Alertes calculées à partir du planning et des missions, à l'instant `now`.
 * Aucune estimation de trajet n'est faite : le rappel de départ s'appuie uniquement sur
 * le délai choisi par l'inspecteur dans ses paramètres.
 */
export function computeAlerts(appts: Appointment[], missions: Mission[], companies: Map<string, Company>, now: Date, reminderMinutes: number): Alert[] {
  const out: Alert[] = [];
  const today = isoDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const name = (a: Appointment) => companies.get(a.companyId ?? "")?.name ?? a.title ?? "Intervention";

  for (const a of appts) {
    if (a.deleted || !a.date || !a.start) continue;
    const to = `/planning/intervention/${a.id}`;
    if (a.date === today && ACTIVE.includes(a.status)) {
      const delta = timeToMin(a.start) - nowMin;
      // Rappel anticipé (double du délai choisi), puis rappel de départ au délai choisi.
      if (delta > reminderMinutes && delta <= reminderMinutes * 2)
        out.push({ key: `${a.id}:rappel`, kind: "rappel", level: "info", title: `Intervention dans ${delta} min`, detail: `${name(a)} à ${a.start}`, to });
      if (delta > 0 && delta <= reminderMinutes)
        out.push({ key: `${a.id}:depart`, kind: "depart", level: "attention", title: "Rappel de départ", detail: `${name(a)} — ${a.address ?? "adresse à compléter"}`, to });
      if (delta <= 0 && delta > -30) out.push({ key: `${a.id}:nc`, kind: "non_commencee", level: "attention", title: "Intervention non commencée", detail: `${name(a)} prévue à ${a.start}`, to });
      if (delta <= -30) out.push({ key: `${a.id}:retard`, kind: "retard", level: "urgent", title: "Retard", detail: `${name(a)} prévue à ${a.start}, non commencée`, to });
    }
    if (a.date >= today && !["annulee", "reportee", "terminee", "a_planifier"].includes(a.status)) {
      const c = findConflicts(a, appts);
      if (c.length && a.id < c[0].id) out.push({ key: `${a.id}:conflit:${c[0].id}`, kind: "conflit", level: "urgent", title: "Conflit de planning", detail: `${name(a)} (${a.start}) chevauche ${name(c[0])} (${c[0].start}) le ${a.date.split("-").reverse().join("/")}`, to });
    }
  }
  for (const m of missions) {
    if (m.deleted) continue;
    if ((m.status === "en_cours" || m.status === "suspendue") && m.date < today)
      out.push({ key: `${m.id}:nf`, kind: "mission_non_finalisee", level: "attention", title: "Mission non finalisée", detail: `${m.ref} · ${companies.get(m.companyId)?.name ?? ""}`, to: `/missions/${m.id}` });
  }
  return out;
}
