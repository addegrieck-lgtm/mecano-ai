import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "@/lib/util";

export const inputClass =
  "w-full rounded-[var(--radius-ctl)] bg-bg-2 border border-line px-3 text-[15px] md:text-sm text-fg placeholder:text-fg-3 transition-colors hover:border-fg-3/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-50";

export function Label({ children, htmlFor, optional, hint }: { children: ReactNode; htmlFor?: string; optional?: boolean; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2 text-[13px] font-medium text-fg-2 mb-1.5">
      <span>
        {children}
        {optional && <span className="ml-1.5 font-normal text-fg-3">facultatif</span>}
      </span>
      {hint && <span className="font-normal text-fg-3 text-xs">{hint}</span>}
    </label>
  );
}

interface FieldProps {
  label?: ReactNode;
  optional?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
}

export function Input({ label, optional, hint, error, className, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={rest.id ?? id} optional={optional} hint={hint}>
          {label}
        </Label>
      )}
      <input id={rest.id ?? id} className={cx(inputClass, "h-11 md:h-10", error && "border-danger")} {...rest} />
      {error && <p className="mt-1 text-xs text-[#ff8b8b]">{error}</p>}
    </div>
  );
}

export function Textarea({ label, optional, hint, error, className, rows = 3, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={rest.id ?? id} optional={optional} hint={hint}>
          {label}
        </Label>
      )}
      <textarea id={rest.id ?? id} rows={rows} className={cx(inputClass, "py-2.5 leading-relaxed resize-y", error && "border-danger")} {...rest} />
      {error && <p className="mt-1 text-xs text-[#ff8b8b]">{error}</p>}
    </div>
  );
}

export function Select({ label, optional, hint, className, children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={rest.id ?? id} optional={optional} hint={hint}>
          {label}
        </Label>
      )}
      <div className="relative">
        <select id={rest.id ?? id} className={cx(inputClass, "h-11 md:h-10 pr-9 appearance-none")} {...rest}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-fg-2" aria-hidden />
      </div>
    </div>
  );
}

/**
 * Champ à sauvegarde automatique : enregistre à la perte du focus ou après une pause de saisie.
 * La valeur locale n'est pas écrasée par les mises à jour externes pendant la saisie.
 */
export function AutoField({
  value,
  onSave,
  multiline,
  delay = 700,
  ...rest
}: FieldProps & { value: string | undefined; onSave: (v: string) => void | Promise<void>; multiline?: boolean; delay?: number; placeholder?: string; type?: string; rows?: number; inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"]; autoFocus?: boolean; id?: string; list?: string }) {
  const [local, setLocal] = useState(value ?? "");
  const editing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const last = useRef(value ?? "");

  useEffect(() => {
    if (!editing.current) {
      setLocal(value ?? "");
      last.current = value ?? "";
    }
  }, [value]);

  const flush = (v: string) => {
    clearTimeout(timer.current);
    if (v !== last.current) {
      last.current = v;
      void onSave(v);
    }
  };
  const onChange = (v: string) => {
    editing.current = true;
    setLocal(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(v), delay);
  };
  const onBlur = () => {
    editing.current = false;
    flush(local);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return multiline ? (
    <Textarea {...rest} value={local} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
  ) : (
    <Input {...rest} value={local} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description && <span className="block text-[13px] text-fg-2 mt-0.5 leading-snug">{description}</span>}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40", checked ? "bg-accent" : "bg-line")}
      >
        <span className={cx("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform", checked && "translate-x-5")} />
      </button>
    </div>
  );
}
