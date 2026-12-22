import type { Appointment, GeoPoint, Site } from "@/db/types";
import { db } from "@/db/db";
import { update, getSetting, setSetting } from "@/db/repo";
import { nowIso, normalize } from "@/lib/util";

/**
 * Géocodage à la demande via le service public OpenStreetMap (Nominatim).
 * N'est appelé qu'après action explicite (« Localiser »), envoie uniquement l'adresse,
 * et le résultat est présenté comme « position estimée » tant qu'il n'est pas vérifié.
 */
export async function geocode(address: string): Promise<GeoPoint | null> {
  const cacheKey = `geo:${normalize(address)}`;
  const cached = await getSetting<GeoPoint | null>(cacheKey, null);
  if (cached) return cached;
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=fr,be,ch,lu&q=${encodeURIComponent(address)}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Service de localisation indisponible.");
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  if (!rows.length) return null;
  const g: GeoPoint = { lat: Number(rows[0].lat), lon: Number(rows[0].lon), source: "geocodage-osm", label: rows[0].display_name, at: nowIso() };
  await setSetting(cacheKey, g);
  return g;
}

export async function pointFor(a: Appointment, address: string): Promise<GeoPoint | null> {
  if (a.siteId) {
    const s = await db.sites.get(a.siteId);
    if (s?.geo) return s.geo;
  }
  return getSetting<GeoPoint | null>(`geo:${normalize(address)}`, null);
}

export async function locate(a: Appointment, address: string): Promise<GeoPoint | null> {
  const g = await geocode(address);
  if (g && a.siteId) {
    const s = await db.sites.get(a.siteId);
    if (s && !s.geo) await update<Site>("sites", s.id, { geo: g }, { summary: "Position estimée (OpenStreetMap)" });
  }
  return g;
}

/** Distance à vol d'oiseau (km) : affichée comme telle, jamais comme distance routière. */
export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Itinéraire routier réel via le service public OSRM (à la demande uniquement). */
export async function routeLegs(points: { lat: number; lon: number }[]): Promise<{ km: number; min: number }[]> {
  if (points.length < 2) return [];
  const coords = points.map((p) => `${p.lon},${p.lat}`).join(";");
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=false`);
  if (!res.ok) throw new Error("Service d'itinéraire indisponible.");
  const body = (await res.json()) as { code: string; routes?: { legs: { distance: number; duration: number }[] }[] };
  if (body.code !== "Ok" || !body.routes?.[0]) throw new Error("Itinéraire introuvable.");
  return body.routes[0].legs.map((l) => ({ km: Math.round(l.distance / 100) / 10, min: Math.round(l.duration / 60) }));
}

/** Position de l'appareil (optionnelle, sur demande). */
export function devicePosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Géolocalisation non disponible."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, source: "position-appareil", at: nowIso(), label: `± ${Math.round(p.coords.accuracy)} m` }),
      (e) => reject(new Error(e.code === 1 ? "Autorisation de localisation refusée." : "Position indisponible.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}
