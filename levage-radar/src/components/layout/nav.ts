import {
  LayoutDashboard,
  CalendarDays,
  ClipboardList,
  Building2,
  Cog,
  BookOpen,
  MessageSquareText,
  Sparkles,
  History,
  Download,
  Settings,
  Palette,
  Library,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Espace de travail",
    items: [
      { to: "/", label: "Tableau de bord", icon: LayoutDashboard },
      { to: "/planning", label: "Planning", icon: CalendarDays },
      { to: "/missions", label: "Missions", icon: ClipboardList },
      { to: "/entreprises", label: "Entreprises", icon: Building2 },
      { to: "/equipements", label: "Équipements", icon: Cog },
      { to: "/documentation", label: "Documentation", icon: BookOpen },
    ],
  },
  {
    title: "Outils",
    items: [
      { to: "/observations", label: "Observations", icon: MessageSquareText },
      { to: "/assistant", label: "Assistant intelligent", icon: Sparkles },
      { to: "/historique", label: "Historique", icon: History },
      { to: "/exports", label: "Exports", icon: Download },
    ],
  },
  {
    title: "Configuration",
    items: [
      { to: "/parametres", label: "Paramètres", icon: Settings },
      { to: "/personnalisation", label: "Personnalisation", icon: Palette },
      { to: "/bibliotheque", label: "Bibliothèque technique", icon: Library },
    ],
  },
];

/** Barre d'accès rapide sur téléphone (le reste est dans le menu repliable). */
export const MOBILE_TABS: NavItem[] = [
  { to: "/", label: "Accueil", icon: LayoutDashboard },
  { to: "/planning", label: "Planning", icon: CalendarDays },
  { to: "/missions", label: "Missions", icon: ClipboardList },
  { to: "/equipements", label: "Équipements", icon: Cog },
];
