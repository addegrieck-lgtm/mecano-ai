import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, Building2, MapPin, ClipboardList, Cog, CalendarDays, MessageSquareText, BookOpen, CornerDownLeft } from "lucide-react";
import { db } from "@/db/db";
import { FAMILIES, MISSION_TYPES } from "@/db/types";
import { cx, formatDate, matches, siteAddress } from "@/lib/util";

interface Hit {
  id: string;
  group: string;
  icon: typeof Search;
  title: string;
  sub?: string;
  to: string;
}

/** Recherche globale (Ctrl/Cmd + K) dans toutes les données locales, hors connexion comprise. */
export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  const data = useLiveQuery(
    async () => {
      if (!open) return null;
      const [companies, sites, missions, equipment, appts, obs, docs] = await Promise.all([
        db.companies.toArray(),
        db.sites.toArray(),
        db.missions.toArray(),
        db.equipment.toArray(),
        db.appointments.toArray(),
        db.observations.toArray(),
        db.documents.toArray(),
      ]);
      return { companies, sites, missions, equipment, appts, obs, docs };
    },
    [open],
    null,
  );

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);

  const hits = useMemo<Hit[]>(() => {
    if (!data || q.trim().length < 2) return [];
    const company = new Map(data.companies.map((c) => [c.id, c]));
    const out: Hit[] = [];
    for (const c of data.companies) if (!c.deleted && matches([c.name, c.address, c.email, c.phone, c.notes], q)) out.push({ id: c.id, group: "Entreprises", icon: Building2, title: c.name, sub: c.address, to: `/entreprises/${c.id}` });
    for (const s of data.sites)
      if (!s.deleted && matches([s.name, s.address, s.city, s.postalCode, s.contact, company.get(s.companyId)?.name], q))
        out.push({ id: s.id, group: "Établissements", icon: MapPin, title: `${s.name} — ${company.get(s.companyId)?.name ?? ""}`, sub: siteAddress(s), to: `/entreprises/${s.companyId}?site=${s.id}` });
    for (const m of data.missions)
      if (!m.deleted && matches([m.ref, company.get(m.companyId)?.name, MISSION_TYPES[m.type], m.notes], q))
        out.push({ id: m.id, group: "Missions", icon: ClipboardList, title: `${m.ref} · ${company.get(m.companyId)?.name ?? ""}`, sub: `${MISSION_TYPES[m.type]} — ${formatDate(m.date)}`, to: `/missions/${m.id}` });
    for (const e of data.equipment)
      if (!e.deleted && matches([e.label, e.internalRef, e.fields.serial?.value, e.fields.model?.value, e.fields.manufacturer?.value, e.fields.brand?.value, FAMILIES[e.family]], q))
        out.push({ id: e.id, group: "Équipements", icon: Cog, title: e.label, sub: [e.fields.manufacturer?.value, e.fields.model?.value, e.fields.serial?.value && `N° ${e.fields.serial.value}`].filter(Boolean).join(" · "), to: `/equipements/${e.id}` });
    for (const a of data.appts)
      if (!a.deleted && matches([a.title, a.address, company.get(a.companyId ?? "")?.name, a.notes, a.contact], q))
        out.push({ id: a.id, group: "Planning", icon: CalendarDays, title: `${company.get(a.companyId ?? "")?.name ?? a.title ?? "Intervention"}`, sub: `${a.date ? formatDate(a.date) : "À planifier"} ${a.start ?? ""} — ${a.address ?? ""}`, to: `/planning/intervention/${a.id}` });
    for (const o of data.obs) if (!o.deleted && matches([o.text, o.organ], q)) out.push({ id: o.id, group: "Observations", icon: MessageSquareText, title: o.text.slice(0, 90), sub: o.organ, to: `/missions/${o.missionId}/fiche/${o.inspectionId}?onglet=observations` });
    for (const d of data.docs) if (!d.deleted && matches([d.title, d.manufacturer, d.model, d.fileName], q)) out.push({ id: d.id, group: "Documentation", icon: BookOpen, title: d.title, sub: [d.manufacturer, d.model].filter(Boolean).join(" · "), to: `/documentation?doc=${d.id}` });
    return out.slice(0, 40);
  }, [data, q]);

  useEffect(() => setSel(0), [q]);

  if (!open) return null;

  const go = (h?: Hit) => {
    if (!h) return;
    onClose();
    nav(h.to);
  };

  let lastGroup = "";
  return createPortal(
    <div className="fixed inset-0 z-[55] flex items-start justify-center p-3 pt-[8vh] md:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Recherche globale">
      <div className="absolute inset-0 bg-black/60 animate-in" onClick={onClose} />
      <div className="relative w-full max-w-xl rounded-2xl border border-line bg-bg-2 shadow-2xl overflow-hidden animate-up">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line-soft">
          <Search className="size-[18px] text-fg-2 shrink-0" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, hits.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              }
              if (e.key === "Enter") go(hits[sel]);
            }}
            placeholder="Entreprise, adresse, mission, n° de série, observation…"
            className="flex-1 bg-transparent text-[15px] text-fg placeholder:text-fg-3 focus:outline-none"
            aria-label="Rechercher"
          />
          <kbd className="text-[11px] text-fg-3 border border-line rounded px-1.5 py-0.5">Échap</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {q.trim().length < 2 ? (
            <p className="px-3 py-8 text-center text-sm text-fg-3">Saisissez au moins deux caractères.</p>
          ) : hits.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-fg-3">Aucun résultat pour « {q} ».</p>
          ) : (
            hits.map((h, i) => {
              const header = h.group !== lastGroup ? h.group : null;
              lastGroup = h.group;
              return (
                <div key={`${h.group}-${h.id}`}>
                  {header && <div className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{header}</div>}
                  <button onMouseEnter={() => setSel(i)} onClick={() => go(h)} className={cx("w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left", i === sel ? "bg-card" : "hover:bg-card/60")}>
                    <h.icon className="size-4 text-fg-2 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-fg truncate">{h.title}</span>
                      {h.sub && <span className="block text-xs text-fg-3 truncate">{h.sub}</span>}
                    </span>
                    {i === sel && <CornerDownLeft className="size-3.5 text-fg-3" />}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
