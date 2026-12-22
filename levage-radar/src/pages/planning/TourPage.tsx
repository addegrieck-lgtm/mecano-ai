import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, Route, Loader2, Info } from "lucide-react";
import { db } from "@/db/db";
import { update } from "@/db/repo";
import { MISSION_TYPES, type Appointment, type GeoPoint } from "@/db/types";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/surface";
import { Button, IconButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/overlay";
import { AppointmentStatusBadge } from "@/components/domain/badges";
import { NavigateButton } from "@/components/domain/NavigateButton";
import { tourSort, endOf } from "@/modules/planning";
import { appointmentAddress } from "@/services/actions";
import { haversineKm, pointFor, routeLegs } from "@/services/geo";
import { usePrefs } from "@/app/preferences";
import { addDays, formatLongDate, isoDate } from "@/lib/util";
import { MapView } from "./MapView";

/**
 * Mode tournée : interventions du jour dans l'ordre choisi par l'inspecteur.
 * L'optimisation n'est qu'une proposition d'ordre de visite ; les horaires ne sont jamais modifiés.
 * Les distances affichées sont celles réellement calculées (à vol d'oiseau ou routières, indiqué).
 */
export default function TourPage() {
  const [params, setParams] = useSearchParams();
  const date = params.get("date") || isoDate();
  const toast = useToast();
  const { prefs } = usePrefs();
  const [legs, setLegs] = useState<{ km: number; min: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<string[] | null>(null);
  const [geoTick, setGeoTick] = useState(0);
  useEffect(() => {
    const f = () => setGeoTick((t) => t + 1);
    window.addEventListener("mi-geo", f);
    return () => window.removeEventListener("mi-geo", f);
  }, []);

  const data = useLiveQuery(async () => {
    const appts = (await db.appointments.where("date").equals(date).toArray()).filter((a) => !a.deleted && a.status !== "annulee" && a.status !== "reportee");
    const companies = new Map((await db.companies.toArray()).map((c) => [c.id, c]));
    const sorted = tourSort(appts);
    const enriched: { a: Appointment; address: string; geo: GeoPoint | null }[] = [];
    for (const a of sorted) {
      const address = await appointmentAddress(a);
      enriched.push({ a, address, geo: address ? await pointFor(a, address) : null });
    }
    return { enriched, companies };
  }, [date, geoTick]);

  useEffect(() => setLegs(null), [data?.enriched.map((e) => e.a.id).join()]);

  const list = data?.enriched ?? [];
  const allGeo = list.length > 1 && list.every((x) => x.geo);
  const crowKm = useMemo(() => (allGeo ? list.slice(1).map((x, i) => haversineKm(list[i].geo!, x.geo!)) : null), [list, allGeo]);

  const saveOrder = async (ids: string[]) => {
    for (let i = 0; i < ids.length; i++) await update<Appointment>("appointments", ids[i], { tourOrder: i + 1 });
    setProposal(null);
  };
  const move = (i: number, dir: -1 | 1) => {
    const ids = list.map((x) => x.a.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void saveOrder(ids);
  };

  // Proposition d'ordre par plus proche voisin (à vol d'oiseau), à partir de la première étape.
  const propose = () => {
    if (!allGeo) return;
    const rest = list.slice(1);
    const order = [list[0]];
    while (rest.length) {
      const last = order[order.length - 1].geo!;
      rest.sort((x, y) => haversineKm(last, x.geo!) - haversineKm(last, y.geo!));
      order.push(rest.shift()!);
    }
    setProposal(order.map((x) => x.a.id));
  };

  const computeRoute = async () => {
    setBusy(true);
    try {
      setLegs(await routeLegs(list.map((x) => x.geo!)));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const name = (a: Appointment) => data?.companies.get(a.companyId ?? "")?.name ?? a.title ?? "Intervention";

  return (
    <>
      <PageHeader
        back={
          <Link to="/planning" className="inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" /> Planning
          </Link>
        }
        title="Tournée"
        subtitle={<span className="first-letter:uppercase inline-block">{formatLongDate(date)}</span>}
        actions={
          <div className="flex gap-1.5">
            <IconButton icon={ChevronLeft} label="Jour précédent" onClick={() => setParams({ date: addDays(date, -1) })} className="border border-line" />
            <Button onClick={() => setParams({ date: isoDate() })}>Aujourd'hui</Button>
            <IconButton icon={ChevronRight} label="Jour suivant" onClick={() => setParams({ date: addDays(date, 1) })} className="border border-line" />
          </div>
        }
      />
      {data && list.length === 0 ? (
        <Card>
          <EmptyState icon={Route} title="Aucune intervention ce jour" />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 content-start">
            {proposal && (
              <Card className="border-accent/40">
                <CardHeader title="Ordre proposé" subtitle="Basé sur les distances à vol d'oiseau · les horaires ne changent pas" />
                <ol className="grid gap-1 text-sm mb-3">
                  {proposal.map((id, i) => (
                    <li key={id}>
                      {i + 1}. {name(list.find((x) => x.a.id === id)!.a)}
                    </li>
                  ))}
                </ol>
                <div className="flex gap-2">
                  <Button variant="primary" onClick={() => saveOrder(proposal)}>
                    Appliquer cet ordre
                  </Button>
                  <Button variant="ghost" onClick={() => setProposal(null)}>
                    Garder mon ordre
                  </Button>
                </div>
              </Card>
            )}
            {list.map(({ a, address }, i) => (
              <div key={a.id}>
                {i > 0 && (
                  <div className="flex items-center gap-2 pl-6 py-1.5 text-xs text-fg-3">
                    <span className="h-5 border-l border-dashed border-line" />
                    {legs?.[i - 1] ? `${legs[i - 1].km.toLocaleString("fr-FR")} km par la route · ~${legs[i - 1].min} min (OSRM)` : crowKm ? `${crowKm[i - 1].toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km à vol d'oiseau` : "distance non calculée"}
                  </div>
                )}
                <Card>
                  <div className="flex gap-3">
                    <span className="size-8 shrink-0 rounded-full bg-accent text-white flex items-center justify-center text-sm font-bold tabular">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/planning/intervention/${a.id}`} className="text-sm font-semibold hover:text-accent">
                          {name(a)}
                        </Link>
                        <AppointmentStatusBadge status={a.status} />
                      </div>
                      <p className="text-xs text-fg-2 mt-0.5 tabular">
                        {a.start ?? "sans heure"}
                        {a.start ? `–${endOf(a) ?? "?"}` : ""} · {MISSION_TYPES[a.missionType]}
                      </p>
                      <p className="text-xs text-fg-3 mt-0.5">{address || "Adresse à compléter"}</p>
                      <div className="mt-3">
                        <NavigateButton address={address} appointment={a} size="md" />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <IconButton icon={ArrowUp} size="sm" label="Monter" onClick={() => move(i, -1)} disabled={i === 0} />
                      <IconButton icon={ArrowDown} size="sm" label="Descendre" onClick={() => move(i, 1)} disabled={i === list.length - 1} />
                    </div>
                  </div>
                </Card>
              </div>
            ))}
          </div>
          <div className="grid gap-4 content-start">
            <Card>
              <CardHeader title="Itinéraire" />
              <div className="grid gap-2">
                <Button icon={Route} onClick={propose} disabled={!allGeo}>
                  Proposer un ordre de visite
                </Button>
                <Button icon={busy ? Loader2 : Route} onClick={computeRoute} disabled={!allGeo || busy}>
                  Calculer les distances routières
                </Button>
              </div>
              <p className="flex gap-2 text-xs text-fg-3 mt-3">
                <Info className="size-3.5 mt-0.5 shrink-0" />
                {allGeo
                  ? "Les distances routières sont demandées au service public OSRM (coordonnées uniquement)."
                  : prefs.mapEnabled
                    ? "Localisez toutes les adresses (carte ci-dessous) pour proposer un ordre ou calculer les distances."
                    : "Activez la carte pour localiser les adresses ; sans cela, aucune distance n'est affichée."}
              </p>
            </Card>
            <MapView appts={list.map((x) => x.a)} companies={data?.companies ?? new Map()} ordered />
          </div>
        </div>
      )}
    </>
  );
}
