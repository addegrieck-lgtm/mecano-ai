import type { Appointment, AppointmentStatus } from "@/db/types";
import { minToTime, timeToMin } from "@/lib/util";

/** Statuts qui n'occupent plus le créneau (pas de conflit possible). */
const INACTIVE: AppointmentStatus[] = ["annulee", "reportee", "a_planifier"];

export function endOf(a: Pick<Appointment, "start" | "end" | "durationMin">): string | undefined {
  if (a.end) return a.end;
  if (a.start && a.durationMin) return minToTime(timeToMin(a.start) + a.durationMin);
  return undefined;
}

export function durationOf(a: Pick<Appointment, "start" | "end" | "durationMin">): number | undefined {
  if (a.durationMin) return a.durationMin;
  if (a.start && a.end) return timeToMin(a.end) - timeToMin(a.start);
  return undefined;
}

/**
 * Détecte les interventions qui se chevauchent avec `candidate` le même jour.
 * Une intervention sans heure de début ne peut pas être en conflit.
 */
export function findConflicts(candidate: Pick<Appointment, "id" | "date" | "start" | "end" | "durationMin" | "status">, others: Appointment[]): Appointment[] {
  if (!candidate.date || !candidate.start || INACTIVE.includes(candidate.status)) return [];
  const s = timeToMin(candidate.start);
  const e = timeToMin(endOf(candidate) ?? minToTime(s + 1));
  return others.filter((o) => {
    if (o.id === candidate.id || o.deleted || o.date !== candidate.date || !o.start || INACTIVE.includes(o.status)) return false;
    const os = timeToMin(o.start);
    const oe = timeToMin(endOf(o) ?? minToTime(os + 1));
    return s < oe && os < e;
  });
}

/** Déplace une intervention vers un nouveau début en conservant sa durée. */
export function moveTo(a: Appointment, date: string, start: string): Pick<Appointment, "date" | "start" | "end"> {
  const d = durationOf(a);
  return { date, start, end: d ? minToTime(timeToMin(start) + d) : a.end };
}

// ---------------------------------------------------------------------------
// Navigation : liens officiels, adresse encodée. L'adresse n'est jamais déduite.
// ---------------------------------------------------------------------------

export function wazeUrl(address: string) {
  return `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;
}
export function googleMapsUrl(address: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}
export function appleMapsUrl(address: string) {
  return `https://maps.apple.com/?daddr=${encodeURIComponent(address)}`;
}

/** Ordre de tournée : ordre manuel s'il existe, sinon heure de début. */
export function tourSort(list: Appointment[]): Appointment[] {
  return [...list].sort((a, b) => {
    if (a.tourOrder !== undefined && b.tourOrder !== undefined) return a.tourOrder - b.tourOrder;
    if (a.tourOrder !== undefined) return -1;
    if (b.tourOrder !== undefined) return 1;
    return (a.start ?? "99:99").localeCompare(b.start ?? "99:99");
  });
}

export const STATUS_TONE: Record<AppointmentStatus, "neutral" | "accent" | "ok" | "warn" | "danger" | "info"> = {
  a_planifier: "neutral",
  planifiee: "info",
  confirmee: "info",
  en_deplacement: "accent",
  sur_place: "accent",
  en_cours: "accent",
  terminee: "ok",
  reportee: "warn",
  annulee: "danger",
};
