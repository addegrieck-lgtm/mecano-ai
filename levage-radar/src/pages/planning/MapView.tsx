import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Loader2, LocateFixed } from "lucide-react";
import type { Appointment, Company, GeoPoint } from "@/db/types";
import { Card } from "@/components/ui/surface";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/field";
import { useToast } from "@/components/ui/overlay";
import { usePrefs } from "@/app/preferences";
import { appointmentAddress } from "@/services/actions";
import { locate, pointFor } from "@/services/geo";
import { formatDate } from "@/lib/util";
import "leaflet/dist/leaflet.css";

interface Pin {
  a: Appointment;
  address: string;
  geo: GeoPoint | null;
}

/** Carte des interventions (OpenStreetMap). Activée seulement avec l'accord de l'utilisateur. */
export function MapView({ appts, companies, ordered }: { appts: Appointment[]; companies: Map<string, Company>; ordered?: boolean }) {
  const { prefs, set } = usePrefs();
  const toast = useToast();
  const [pins, setPins] = useState<Pin[]>([]);
  const [busy, setBusy] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const key = appts.map((a) => a.id + a.updatedAt).join();

  useEffect(() => {
    let live = true;
    void (async () => {
      const out: Pin[] = [];
      for (const a of appts) {
        const address = await appointmentAddress(a);
        out.push({ a, address, geo: address ? await pointFor(a, address) : null });
      }
      if (live) setPins(out);
    })();
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!prefs.mapEnabled || !el.current) return;
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !el.current) return;
      map = L.map(el.current, { zoomControl: true, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
      const located = pins.filter((p) => p.geo);
      located.forEach((p, i) => {
        const icon = L.divIcon({ className: "", html: `<div class="mi-pin"><span>${ordered ? i + 1 : ""}</span></div>`, iconSize: [28, 28], iconAnchor: [14, 28] });
        const name = companies.get(p.a.companyId ?? "")?.name ?? p.a.title ?? "Intervention";
        L.marker([p.geo!.lat, p.geo!.lon], { icon })
          .addTo(map!)
          .bindPopup(`<strong>${escapeHtml(name)}</strong><br>${escapeHtml(formatDate(p.a.date))} ${escapeHtml(p.a.start ?? "")}<br>${escapeHtml(p.address)}<br><a href="/planning/intervention/${p.a.id}">Ouvrir</a>`);
      });
      if (ordered && located.length > 1) L.polyline(located.map((p) => [p.geo!.lat, p.geo!.lon]), { color: "#E87932", weight: 3, opacity: 0.7, dashArray: "6 6" }).addTo(map);
      if (located.length) map.fitBounds(L.latLngBounds(located.map((p) => [p.geo!.lat, p.geo!.lon])), { padding: [40, 40], maxZoom: 13 });
      else map.setView([46.6, 2.4], 5);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [prefs.mapEnabled, pins, ordered, companies]);

  const missing = pins.filter((p) => p.address && !p.geo);
  const noAddress = pins.filter((p) => !p.address);

  const locateAll = async () => {
    setBusy(true);
    let n = 0;
    for (const p of missing) {
      try {
        if (await locate(p.a, p.address)) n++;
        await new Promise((r) => setTimeout(r, 1100)); // politique d'usage Nominatim : 1 requête / seconde
      } catch (e) {
        toast((e as Error).message, "error");
        break;
      }
    }
    setBusy(false);
    toast(`${n} adresse(s) localisée(s) — positions estimées`);
    setPins((x) => [...x]);
    window.dispatchEvent(new Event("mi-geo"));
  };

  if (!prefs.mapEnabled)
    return (
      <Card>
        <div className="flex flex-col items-center text-center py-8 gap-3">
          <MapPin className="size-8 text-fg-3" />
          <p className="text-sm font-medium">Carte désactivée</p>
          <p className="text-sm text-fg-2 max-w-md">L'affichage de la carte charge des fonds de carte OpenStreetMap et la localisation envoie les adresses au service public Nominatim. Activez-la si vous acceptez ces échanges.</p>
          <div className="w-full max-w-sm text-left">
            <Toggle checked={false} onChange={(v) => set("mapEnabled", v)} label="Activer la carte" />
          </div>
        </div>
      </Card>
    );

  return (
    <div className="grid gap-3">
      <Card padded={false} className="overflow-hidden">
        <div ref={el} className="h-[55vh] min-h-80 w-full bg-bg-2" key={String(pins.length)} />
      </Card>
      {(missing.length > 0 || noAddress.length > 0) && (
        <Card>
          {missing.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-fg-2 flex-1">{missing.length} intervention(s) non localisée(s).</p>
              <Button size="sm" icon={busy ? Loader2 : LocateFixed} onClick={locateAll} disabled={busy}>
                Localiser les adresses
              </Button>
            </div>
          )}
          {noAddress.length > 0 && (
            <div className="mt-3">
              <p className="text-sm text-fg-2 mb-1.5">Adresse à compléter :</p>
              <ul className="flex flex-wrap gap-2">
                {noAddress.map((p) => (
                  <li key={p.a.id}>
                    <Link to={`/planning/intervention/${p.a.id}`} className="text-sm text-accent underline">
                      {companies.get(p.a.companyId ?? "")?.name ?? p.a.title ?? "Intervention"}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-fg-3 mt-3">Positions estimées par géocodage OpenStreetMap, à vérifier sur place.</p>
        </Card>
      )}
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
