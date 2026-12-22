import { Navigation, Copy, MapPinOff } from "lucide-react";
import type { Appointment } from "@/db/types";
import { Menu, MenuItem, useToast } from "@/components/ui/overlay";
import { Button, type Size } from "@/components/ui/button";
import { appleMapsUrl, googleMapsUrl, wazeUrl } from "@/modules/planning";
import { markDeparted } from "@/services/actions";
import { usePrefs } from "@/app/preferences";

/**
 * Bouton « Y ALLER » : ouvre Waze, Google Maps ou Apple Plans avec l'adresse de l'établissement.
 * Les liens universels fonctionnent même si l'application n'est pas installée (ouverture web).
 */
export function NavigateButton({ address, appointment, size = "lg", full }: { address: string; appointment?: Appointment; size?: Size; full?: boolean }) {
  const toast = useToast();
  const { prefs } = usePrefs();
  const go = () => appointment && void markDeparted(appointment);

  if (!address) {
    return (
      <Button size={size} variant="secondary" disabled icon={MapPinOff} className={full ? "w-full" : undefined} title="Adresse non renseignée">
        Adresse à compléter
      </Button>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast("Adresse copiée");
    } catch {
      toast("Copie impossible sur cet appareil", "error");
    }
  };

  if (prefs.defaultNav !== "ask") {
    const href = prefs.defaultNav === "waze" ? wazeUrl(address) : prefs.defaultNav === "google" ? googleMapsUrl(address) : appleMapsUrl(address);
    return (
      <div className={full ? "flex gap-2 w-full" : "flex gap-2"}>
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={go} className={`inline-flex flex-1 items-center justify-center gap-2 rounded-[var(--radius-ctl)] bg-accent text-[#1b1d21] font-bold tracking-wide hover:bg-accent-strong ${size === "lg" ? "h-12 px-5" : size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm"}`}>
          <Navigation className="size-[18px]" /> Y ALLER
        </a>
        <Button size={size} icon={Copy} onClick={copy} aria-label="Copier l'adresse" />
      </div>
    );
  }

  return (
    <Menu
      align="start"
      trigger={({ toggle }) => (
        <Button size={size} variant="primary" icon={Navigation} onClick={toggle} className={full ? "w-full font-bold tracking-wide" : "font-bold tracking-wide"} aria-haspopup="menu">
          Y ALLER
        </Button>
      )}
    >
      {(close) => (
        <>
          <MenuItem href={wazeUrl(address)} onClick={() => (go(), close())} icon={Navigation}>
            Waze
          </MenuItem>
          <MenuItem href={googleMapsUrl(address)} onClick={() => (go(), close())} icon={Navigation}>
            Google Maps
          </MenuItem>
          <MenuItem href={appleMapsUrl(address)} onClick={() => (go(), close())} icon={Navigation}>
            Apple Plans
          </MenuItem>
          <MenuItem icon={Copy} onClick={() => (void copy(), close())}>
            Copier l'adresse
          </MenuItem>
          <p className="px-3 py-2 text-xs text-fg-3 border-t border-line-soft mt-1 max-w-64">{address}</p>
        </>
      )}
    </Menu>
  );
}
