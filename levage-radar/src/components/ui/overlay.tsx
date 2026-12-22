import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Button, IconButton } from "./button";
import { cx } from "@/lib/util";

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

/**
 * Panneau latéral (ordinateur) / feuille du bas (téléphone). Ouvert uniquement à l'initiative
 * de l'utilisateur, jamais de façon intempestive.
 */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(open, onClose);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open)
      setTimeout(() => {
        // Ne déplace pas le focus si l'utilisateur a déjà commencé à saisir dans la fenêtre.
        if (ref.current && !ref.current.contains(document.activeElement)) ref.current.querySelector<HTMLElement>("input, textarea, select")?.focus();
      }, 60);
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
      <div className="absolute inset-0 bg-black/55 animate-in" onClick={onClose} />
      <div
        ref={ref}
        className={cx(
          "relative flex flex-col w-full bg-bg-2 border-line shadow-2xl",
          "max-h-[92dvh] rounded-t-2xl border-t animate-up md:animate-slide md:max-h-none md:h-full md:rounded-none md:border-t-0 md:border-l",
          wide ? "md:w-[640px]" : "md:w-[480px]",
        )}
      >
        <div className="flex items-center justify-between gap-3 px-4 md:px-5 h-14 border-b border-line-soft shrink-0">
          <h2 className="text-[15px] font-semibold truncate">{title}</h2>
          <IconButton icon={X} label="Fermer" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto px-4 md:px-5 py-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-line-soft px-4 md:px-5 py-3 safe-bottom flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Confirmation des actions destructrices
// ---------------------------------------------------------------------------

interface ConfirmOpts {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

// ---------------------------------------------------------------------------
// Notifications discrètes (toasts)
// ---------------------------------------------------------------------------

type ToastKind = "ok" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  text: string;
  action?: { label: string; run: () => void };
}
const ToastCtx = createContext<(text: string, kind?: ToastKind, action?: ToastItem["action"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [confirm, setConfirm] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const close = useCallback(
    (v: boolean) => {
      confirm?.resolve(v);
      setConfirm(null);
    },
    [confirm],
  );
  useEscape(!!confirm, () => close(false));

  const toast = useCallback((text: string, kind: ToastKind = "ok", action?: ToastItem["action"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, kind, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 7000 : 3800);
  }, []);

  return (
    <ConfirmCtx.Provider value={ask}>
      <ToastCtx.Provider value={toast}>
        {children}
        {confirm &&
          createPortal(
            <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4" role="alertdialog" aria-modal="true">
              <div className="absolute inset-0 bg-black/60 animate-in" onClick={() => close(false)} />
              <div className="relative w-full max-w-sm rounded-2xl bg-bg-2 border border-line p-5 shadow-2xl animate-up">
                <div className="flex gap-3">
                  {confirm.danger && (
                    <div className="size-9 shrink-0 rounded-lg bg-danger/15 flex items-center justify-center">
                      <AlertTriangle className="size-[18px] text-danger" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-[15px] font-semibold">{confirm.title}</h2>
                    {confirm.message && <div className="text-sm text-fg-2 mt-1.5 leading-relaxed">{confirm.message}</div>}
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-5">
                  <Button variant="ghost" onClick={() => close(false)}>
                    Annuler
                  </Button>
                  <Button variant={confirm.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
                    {confirm.confirmLabel ?? "Confirmer"}
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )}
        {createPortal(
          <div className="fixed z-[70] bottom-[calc(5rem+env(safe-area-inset-bottom)+var(--toast-lift,0px))] lg:bottom-[calc(1.5rem+var(--toast-lift,0px))] inset-x-0 flex flex-col items-center gap-2 pointer-events-none px-3" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-card-2 border border-line pl-3.5 pr-1.5 py-2 shadow-xl text-[13px] md:text-sm animate-up w-full max-w-md">
                {t.kind === "ok" ? <CheckCircle2 className="size-4 text-ok shrink-0" /> : t.kind === "error" ? <AlertTriangle className="size-4 text-danger shrink-0" /> : <Info className="size-4 text-info shrink-0" />}
                <span className="flex-1 min-w-0 line-clamp-2">{t.text}</span>
                {t.action && (
                  <button
                    className="shrink-0 px-2 py-1.5 font-semibold text-accent hover:text-accent-strong"
                    onClick={() => {
                      t.action?.run();
                      setToasts((x) => x.filter((y) => y.id !== t.id));
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
                <button className="shrink-0 grid place-items-center size-8 rounded-lg text-fg-3 hover:text-fg hover:bg-line/60" aria-label="Fermer la notification" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}

/** Menu déroulant simple (actions). */
export function Menu({ trigger, children, align = "end" }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  useEscape(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative inline-block">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div className={cx("absolute z-40 mt-1.5 min-w-56 rounded-xl border border-line bg-bg-2 p-1 shadow-2xl animate-in", align === "end" ? "right-0" : "left-0")} role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, children, onClick, href, danger }: { icon?: React.ComponentType<{ className?: string }>; children: ReactNode; onClick?: () => void; href?: string; danger?: boolean }) {
  const cls = cx("flex w-full items-center gap-2.5 rounded-lg px-3 h-10 text-sm text-left transition-colors", danger ? "text-[#ff8b8b] hover:bg-danger/12" : "text-fg hover:bg-card");
  const content = (
    <>
      {Icon && <Icon className="size-4 text-fg-2" />}
      {children}
    </>
  );
  return href ? (
    <a role="menuitem" href={href} target="_blank" rel="noopener noreferrer" className={cls} onClick={onClick}>
      {content}
    </a>
  ) : (
    <button role="menuitem" className={cls} onClick={onClick}>
      {content}
    </button>
  );
}
