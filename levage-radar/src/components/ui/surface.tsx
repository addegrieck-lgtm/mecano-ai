import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "@/lib/util";

export function Card({ children, className, padded = true, as: As = "section" }: { children: ReactNode; className?: string; padded?: boolean; as?: "section" | "div" | "article" }) {
  return <As className={cx("rounded-xl border border-line-soft bg-card/70", padded && "p-4 md:p-5", className)}>{children}</As>;
}

export function CardHeader({ title, icon: Icon, actions, subtitle }: { title: ReactNode; icon?: LucideIcon; actions?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-fg">
          {Icon && <Icon className="size-4 text-fg-2" aria-hidden />}
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-fg-2 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "info";
const tones: Record<Tone, string> = {
  neutral: "bg-fg-2/10 text-fg-2 border-fg-2/20",
  accent: "bg-accent/12 text-accent-strong border-accent/30",
  ok: "bg-ok/12 text-[#5fd39b] border-ok/30",
  warn: "bg-warn/12 text-[#f0c264] border-warn/30",
  danger: "bg-danger/12 text-[#ff8b8b] border-danger/30",
  info: "bg-info/12 text-[#8fbde8] border-info/30",
};

export function Badge({ children, tone = "neutral", dot, className }: { children: ReactNode; tone?: Tone; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export function ProgressBar({ value, tone = "accent", className, label }: { value: number; tone?: "accent" | "ok"; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cx("h-1.5 w-full rounded-full bg-line/70 overflow-hidden", className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx("h-full rounded-full transition-[width] duration-300", tone === "ok" || v === 100 ? "bg-ok" : "bg-accent")} style={{ width: `${v}%` }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-4">
      <div className="size-12 rounded-xl bg-card-2 border border-line flex items-center justify-center mb-4">
        <Icon className="size-5 text-fg-2" aria-hidden />
      </div>
      <p className="text-[15px] font-medium text-fg">{title}</p>
      {children && <div className="text-sm text-fg-2 mt-1 max-w-md">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-5 md:mb-7">
      {back && <div className="mb-3">{back}</div>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[22px] md:text-[26px] font-semibold tracking-tight text-fg leading-tight">{title}</h1>
          {subtitle && <div className="text-sm text-fg-2 mt-1">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Stat({ label, value, icon: Icon, tone, hint }: { label: string; value: ReactNode; icon: LucideIcon; tone?: "accent" | "ok" | "warn" | "danger"; hint?: ReactNode }) {
  const color = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "danger" ? "text-danger" : tone === "accent" ? "text-accent" : "text-fg-2";
  return (
    <div className="rounded-xl border border-line-soft bg-card/70 p-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-fg-2">{label}</span>
        <Icon className={cx("size-4", color)} aria-hidden />
      </div>
      <div className="mt-2 text-2xl font-semibold tabular text-fg">{value}</div>
      {hint && <div className="text-xs text-fg-3 mt-1">{hint}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; icon?: LucideIcon; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 border-b border-line-soft mb-5" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "relative flex items-center gap-2 h-11 px-3 text-sm font-medium whitespace-nowrap transition-colors",
            value === t.id ? "text-fg after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent" : "text-fg-2 hover:text-fg",
          )}
        >
          {t.icon && <t.icon className="size-4" aria-hidden />}
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className="rounded bg-card-2 px-1.5 text-[11px] text-fg-2 tabular">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, size = "md" }: { options: { id: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className="inline-flex rounded-[var(--radius-ctl)] bg-bg-2 border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          aria-label={o.label}
          title={o.label}
          className={cx(
            "flex items-center gap-1.5 rounded-lg font-medium transition-colors",
            size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3 text-[13px]",
            value === o.id ? "bg-card-2 text-fg shadow-sm" : "text-fg-2 hover:text-fg",
          )}
        >
          {o.icon && <o.icon className="size-4" aria-hidden />}
          <span className={o.icon ? "hidden sm:inline" : undefined}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-fg-3">{k}</dt>
          <dd className="text-sm text-fg mt-0.5 break-words">{v || <span className="text-fg-3">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
