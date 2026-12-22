import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "@/db/db";
import { getSetting, setSetting } from "@/db/repo";
import { usePrefs } from "@/app/preferences";
import { computeAlerts } from "@/modules/alerts";
import { useToast } from "@/components/ui/overlay";

/**
 * Rappels pendant que l'application est ouverte (ou installée et active).
 * Les navigateurs ne permettent pas de notifications planifiées sans serveur d'envoi :
 * les rappels sont donc vérifiés chaque minute tant que l'application tourne.
 */
export function Reminders() {
  const { prefs } = usePrefs();
  const toast = useToast();
  const nav = useNavigate();
  const navRef = useRef(nav);
  navRef.current = nav;

  useEffect(() => {
    const tick = async () => {
      const [appts, missions, companies] = await Promise.all([db.appointments.toArray(), db.missions.toArray(), db.companies.toArray()]);
      const alerts = computeAlerts(appts, missions, new Map(companies.map((c) => [c.id, c])), new Date(), prefs.reminderMinutes);
      const sent = new Set(await getSetting<string[]>("reminders.sent", []));
      const fresh = alerts.filter((a) => !sent.has(a.key) && a.kind !== "mission_non_finalisee");
      const system = prefs.notificationsEnabled && "Notification" in window && Notification.permission === "granted";
      // Dans l'application : plusieurs alertes simultanées = une seule notification (pas de pile à l'écran).
      if (!system && fresh.length > 1) {
        fresh.forEach((a) => sent.add(a.key));
        toast(`${fresh.length} nouvelles alertes : ${fresh.map((a) => a.title.toLowerCase()).filter((v, i, arr) => arr.indexOf(v) === i).join(", ")}`, "info", { label: "Voir", run: () => navRef.current("/") });
      } else for (const a of fresh) {
        sent.add(a.key);
        if (prefs.notificationsEnabled && "Notification" in window && Notification.permission === "granted") {
          try {
            const n = new Notification(a.title, { body: a.detail, icon: "/icon-192.png", tag: a.key });
            n.onclick = () => {
              window.focus();
              navRef.current(a.to);
            };
          } catch {
            toast(`${a.title} — ${a.detail}`, "info");
          }
        } else toast(`${a.title} — ${a.detail}`, "info", { label: "Voir", run: () => navRef.current(a.to) });
      }
      if (fresh.length) await setSetting("reminders.sent", [...sent].slice(-300));
    };
    void tick();
    const t = setInterval(() => void tick(), 60_000);
    return () => clearInterval(t);
  }, [prefs.notificationsEnabled, prefs.reminderMinutes, toast]);

  return null;
}
