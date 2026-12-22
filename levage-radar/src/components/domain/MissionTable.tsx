import { Link } from "react-router-dom";
import type { Company, Inspection, Mission } from "@/db/types";
import { MISSION_TYPES } from "@/db/types";
import { ProgressBar } from "@/components/ui/surface";
import { LinkButton } from "@/components/ui/button";
import { MissionStatusBadge, DemoBadge } from "./badges";
import { missionProgress } from "@/modules/inspection";
import { cx, formatDate } from "@/lib/util";

/** `compact` : colonne étroite (tableau de bord) → liste jusqu'aux grands écrans. */
export function MissionTable({ rows, company, inspByMission, onOpen, compact }: { rows: Mission[]; company: Map<string, Company>; inspByMission: Map<string, Inspection[]>; onOpen: (id: string) => void; compact?: boolean }) {
  return (
    <>
      {/* Ordinateur : tableau */}
      <div className={cx("hidden overflow-x-auto", compact ? "2xl:block" : "md:block")}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-line-soft text-left text-xs font-medium text-fg-3">
              <th className="px-5 py-2.5 font-medium">Entreprise</th>
              <th className="px-3 py-2.5 font-medium">Référence</th>
              <th className="px-3 py-2.5 font-medium">Type</th>
              <th className="px-3 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium text-right">Équip.</th>
              <th className="px-3 py-2.5 font-medium w-40">Progression</th>
              <th className="px-3 py-2.5 font-medium">Statut</th>
              <th className="px-5 py-2.5 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const insps = inspByMission.get(m.id) ?? [];
              const p = missionProgress(insps);
              return (
                <tr key={m.id} className="border-b border-line-soft last:border-0 hover:bg-card/60 cursor-pointer" onClick={() => onOpen(m.id)}>
                  <td className="px-5 py-3 font-medium min-w-[11rem]">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {company.get(m.companyId)?.name ?? "—"} {m.demo && <DemoBadge />}
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular text-fg-2 whitespace-nowrap">{m.ref}</td>
                  <td className="px-3 py-3 text-fg-2">{MISSION_TYPES[m.type]}</td>
                  <td className="px-3 py-3 tabular text-fg-2 whitespace-nowrap">{formatDate(m.date)}</td>
                  <td className="px-3 py-3 tabular text-right">{insps.length}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <ProgressBar value={p.pct} className="w-20" label={`Progression ${p.pct} %`} />
                      <span className="text-xs tabular text-fg-2">{p.pct}&nbsp;%</span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <MissionStatusBadge status={m.status} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <LinkButton to={`/missions/${m.id}`} size="sm" variant={m.status === "en_cours" ? "primary" : "secondary"} onClick={(e) => e.stopPropagation()}>
                      {m.status === "en_cours" || m.status === "suspendue" ? "Reprendre" : "Ouvrir"}
                    </LinkButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Téléphone : cartes */}
      <ul className={cx("divide-y divide-line-soft border-t border-line-soft", compact ? "2xl:hidden" : "md:hidden")}>
        {rows.map((m) => {
          const insps = inspByMission.get(m.id) ?? [];
          const p = missionProgress(insps);
          return (
            <li key={m.id}>
              <Link to={`/missions/${m.id}`} className="block px-4 py-3.5 active:bg-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium min-w-0">
                      <span className="truncate">{company.get(m.companyId)?.name ?? "—"}</span> {m.demo && <DemoBadge />}
                    </div>
                    <div className="text-xs text-fg-3 mt-0.5">
                      {m.ref} · {MISSION_TYPES[m.type]} · {formatDate(m.date)}
                    </div>
                  </div>
                  <MissionStatusBadge status={m.status} />
                </div>
                <div className="flex items-center gap-3 mt-2.5">
                  <ProgressBar value={p.pct} className="flex-1" />
                  <span className="text-xs tabular text-fg-2">
                    {insps.length} équip. · {p.pct}&nbsp;%
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
