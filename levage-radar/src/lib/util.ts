export function uid(): string {
  return crypto.randomUUID();
}

export const nowIso = () => new Date().toISOString();

/** Date locale AAAA-MM-JJ. */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseIsoDate(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/** Lundi de la semaine contenant la date. */
export function startOfWeek(s: string): string {
  const d = parseIsoDate(s);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return isoDate(d);
}

const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const fmtLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtDateTime = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

export const formatDate = (s?: string) => (s ? fmtDate.format(s.length === 10 ? parseIsoDate(s) : new Date(s)) : "—");
export const formatLongDate = (s: string) => fmtLong.format(s.length === 10 ? parseIsoDate(s) : new Date(s));
export const formatDateTime = (s?: string) => (s ? fmtDateTime.format(new Date(s)) : "—");
export const formatTime = (s?: string) => (s ? fmtTime.format(new Date(s)) : "—");

export function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
export function minToTime(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDuration(min?: number): string {
  if (min === undefined || Number.isNaN(min)) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m ? String(m).padStart(2, "0") : ""}`.trim() : `${m} min`;
}

export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matches(haystack: (string | undefined | null)[], query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const text = normalize(haystack.filter(Boolean).join(" "));
  return q.split(/\s+/).every((w) => text.includes(w));
}

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n > 1 ? many : one}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function safeFileName(s: string) {
  return normalize(s).replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "export";
}

export function siteAddress(site?: { address?: string; postalCode?: string; city?: string }): string {
  if (!site) return "";
  return [site.address, [site.postalCode, site.city].filter(Boolean).join(" ")].filter((x) => x && x.trim()).join(", ");
}
