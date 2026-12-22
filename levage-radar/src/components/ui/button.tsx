import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { cx } from "@/lib/util";

export type Variant = "primary" | "secondary" | "ghost" | "danger" | "ok";
export type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-ctl)] font-medium transition-colors duration-150 select-none disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-[#1b1d21] hover:bg-accent-strong active:brightness-95 font-semibold",
  secondary: "bg-card-2 text-fg border border-line hover:border-fg-3 hover:bg-[#3d454f]",
  ghost: "text-fg-2 hover:text-fg hover:bg-card",
  danger: "bg-danger/15 text-[#ff8b8b] border border-danger/40 hover:bg-danger/25",
  ok: "bg-ok/15 text-[#5fd39b] border border-ok/40 hover:bg-ok/25",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-[15px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", extra?: string) {
  return cx(base, variants[variant], sizes[size], extra);
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button({ variant = "secondary", size = "md", icon: Icon, className, children, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className={size === "sm" ? "size-4" : "size-[18px]"} strokeWidth={2} aria-hidden />}
      {children}
    </button>
  );
});

export function LinkButton({ variant = "secondary", size = "md", icon: Icon, className, children, ...rest }: LinkProps & { variant?: Variant; size?: Size; icon?: LucideIcon }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className={size === "sm" ? "size-4" : "size-[18px]"} strokeWidth={2} aria-hidden />}
      {children}
    </Link>
  );
}

export function IconButton({ icon: Icon, label, className, size = "md", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: "sm" | "md" | "lg" }) {
  const dim = size === "sm" ? "size-8" : size === "lg" ? "size-12" : "size-10";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("inline-flex items-center justify-center rounded-[var(--radius-ctl)] text-fg-2 hover:text-fg hover:bg-card transition-colors disabled:opacity-40", dim, className)}
      {...rest}
    >
      <Icon className={size === "lg" ? "size-6" : "size-[18px]"} strokeWidth={2} aria-hidden />
    </button>
  );
}
