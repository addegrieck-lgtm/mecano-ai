import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, Search, X, Lock, MoreHorizontal, HardHat } from "lucide-react";
import { NAV, MOBILE_TABS } from "./nav";
import { SearchPalette } from "./SearchPalette";
import { StatusIndicator } from "./StatusIndicator";
import { usePrefs } from "@/app/preferences";
import { IconButton } from "@/components/ui/button";
import { cx } from "@/lib/util";
import { lockNow } from "@/services/lock";
import { Reminders } from "./Reminders";

function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <img src="/icon.svg" alt="" className="size-8 shrink-0" />
      {!collapsed && (
        <div className="leading-none min-w-0">
          <div className="text-[13px] font-bold tracking-[0.14em] text-fg">MECHANICAL</div>
          <div className="text-[11px] font-medium tracking-[0.3em] text-fg-2 mt-1">INSPECTOR</div>
        </div>
      )}
    </div>
  );
}

function NavList({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-5" aria-label="Menu principal">
      {NAV.map((group) => (
        <div key={group.title}>
          {!collapsed && <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg-3">{group.title}</div>}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((it) => (
              <li key={it.to}>
                <NavLink
                  to={it.to}
                  end={it.to === "/"}
                  onClick={onNavigate}
                  title={collapsed ? it.label : undefined}
                  className={({ isActive }) =>
                    cx(
                      "group flex items-center gap-3 rounded-lg h-10 text-sm font-medium transition-colors",
                      collapsed ? "justify-center px-0" : "px-3",
                      isActive ? "bg-card text-fg" : "text-fg-2 hover:text-fg hover:bg-card/60",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <it.icon className={cx("size-[18px] shrink-0", isActive ? "text-accent" : "text-fg-3 group-hover:text-fg-2")} aria-hidden />
                      {!collapsed && <span className="truncate">{it.label}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Layout({ onLock }: { onLock: () => void }) {
  const { prefs, set } = usePrefs();
  const collapsed = prefs.sidebarCollapsed;
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const loc = useLocation();

  useEffect(() => {
    setDrawer(false);
    document.querySelector("main")?.scrollTo({ top: 0 });
  }, [loc.pathname]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const lock = () => {
    lockNow();
    onLock();
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Menu latéral : permanent sur ordinateur, repliable sur tablette */}
      <aside className={cx("hidden lg:flex flex-col shrink-0 border-r border-line-soft bg-bg transition-[width] duration-200", collapsed ? "w-[72px]" : "w-64")}>
        <div className={cx("flex items-center h-16 shrink-0", collapsed ? "justify-center" : "px-5")}>
          <Brand collapsed={collapsed} />
        </div>
        <div className={cx("flex-1 overflow-y-auto pb-4", collapsed ? "px-2" : "px-3")}>
          <NavList collapsed={collapsed} />
        </div>
        <div className={cx("shrink-0 border-t border-line-soft p-2 flex", collapsed ? "flex-col items-center gap-1" : "items-center justify-between")}>
          <IconButton icon={Lock} label="Verrouiller" onClick={lock} />
          <IconButton icon={collapsed ? PanelLeftOpen : PanelLeftClose} label={collapsed ? "Déplier le menu" : "Replier le menu"} onClick={() => void set("sidebarCollapsed", !collapsed)} />
        </div>
      </aside>

      {/* Menu repliable (téléphone) */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60 animate-in" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[82%] max-w-80 bg-bg border-r border-line flex flex-col animate-in safe-top">
            <div className="flex items-center justify-between h-16 px-4 shrink-0">
              <Brand />
              <IconButton icon={X} label="Fermer le menu" onClick={() => setDrawer(false)} />
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <NavList onNavigate={() => setDrawer(false)} />
            </div>
            <div className="border-t border-line-soft p-3 safe-bottom">
              <button onClick={lock} className="flex items-center gap-3 h-11 px-3 w-full rounded-lg text-sm text-fg-2 hover:bg-card">
                <Lock className="size-[18px]" /> Verrouiller l'application
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="shrink-0 h-14 md:h-16 flex items-center gap-2 px-3 md:px-6 border-b border-line-soft bg-bg/95 backdrop-blur safe-top box-content">
          <IconButton icon={MenuIcon} label="Ouvrir le menu" className="lg:hidden" onClick={() => setDrawer(true)} />
          <div className="lg:hidden">
            <Brand collapsed />
          </div>
          <button
            onClick={() => setSearch(true)}
            className="ml-auto lg:ml-0 flex items-center gap-2.5 h-10 md:w-80 lg:w-96 px-3 rounded-[var(--radius-ctl)] bg-bg-2 border border-line text-sm text-fg-3 hover:border-fg-3/60 transition-colors"
            aria-label="Recherche globale"
          >
            <Search className="size-4 text-fg-2" />
            <span className="hidden md:inline truncate">Rechercher entreprise, équipement, n° de série…</span>
            <kbd className="hidden lg:inline shrink-0 whitespace-nowrap ml-auto text-[11px] text-fg-3 border border-line rounded px-1.5 py-0.5">Ctrl K</kbd>
          </button>
          <div className="lg:ml-auto flex items-center gap-1">
            <IconButton
              icon={HardHat}
              label={prefs.fieldMode ? "Mode terrain activé (appuyer pour désactiver)" : "Activer le mode terrain"}
              aria-pressed={prefs.fieldMode}
              onClick={() => void set("fieldMode", !prefs.fieldMode)}
              className={cx(prefs.fieldMode && "text-accent bg-card hover:text-accent")}
            />
            <StatusIndicator />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1400px] px-4 md:px-8 py-5 md:py-8 pb-28 lg:pb-12">
            <Outlet />
          </div>
        </main>

        {/* Barre d'accès rapide (téléphone) */}
        <nav className="lg:hidden shrink-0 border-t border-line-soft bg-bg/95 backdrop-blur safe-bottom" aria-label="Accès rapide">
          <ul className="grid grid-cols-5">
            {MOBILE_TABS.map((t) => (
              <li key={t.to}>
                <NavLink to={t.to} end={t.to === "/"} className={({ isActive }) => cx("flex flex-col items-center justify-center gap-1 h-16 text-[11px] font-medium", isActive ? "text-accent" : "text-fg-2")}>
                  <t.icon className="size-5" aria-hidden />
                  {t.label}
                </NavLink>
              </li>
            ))}
            <li>
              <button onClick={() => setDrawer(true)} className="flex flex-col items-center justify-center gap-1 h-16 w-full text-[11px] font-medium text-fg-2">
                <MoreHorizontal className="size-5" aria-hidden />
                Plus
              </button>
            </li>
          </ul>
        </nav>
      </div>

      <SearchPalette open={search} onClose={() => setSearch(false)} />
      <Reminders />
    </div>
  );
}
