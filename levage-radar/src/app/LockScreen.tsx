import { useEffect, useState } from "react";
import { Delete, Lock, Loader2 } from "lucide-react";
import { unlock } from "@/services/lock";
import { cx } from "@/lib/util";

const LENGTH = 6;

/** Écran digicode : seul accès à l'application. */
export function LockScreen({ onUnlocked }: { onUnlocked: (offline: boolean) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    const r = await unlock(value);
    setBusy(false);
    if (r.ok) return onUnlocked(r.offline);
    setError(r.error);
    setCode("");
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  const press = (d: string) => {
    if (busy) return;
    setError(null);
    setCode((c) => {
      const next = (c + d).slice(0, LENGTH);
      if (next.length === LENGTH) void submit(next);
      return next;
    });
  };
  const back = () => !busy && setCode((c) => c.slice(0, -1));

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-6 safe-top safe-bottom bg-bg">
      <div className="w-full max-w-xs flex flex-col items-center">
        <img src="/icon.svg" alt="" className="size-16 mb-5" />
        <div className="text-center leading-none mb-8">
          <div className="text-lg font-bold tracking-[0.16em]">MECHANICAL</div>
          <div className="text-xs font-medium tracking-[0.42em] text-fg-2 mt-1.5">INSPECTOR</div>
        </div>
        <p className="flex items-center gap-2 text-sm text-fg-2 mb-5">
          <Lock className="size-4" /> Saisissez votre digicode
        </p>
        <div className={cx("flex gap-3 mb-3", shake && "animate-[shake_0.35s]")} aria-label={`${code.length} chiffre(s) saisi(s) sur ${LENGTH}`} role="status">
          {Array.from({ length: LENGTH }).map((_, i) => (
            <span key={i} className={cx("size-3.5 rounded-full border-2 transition-colors", i < code.length ? "bg-accent border-accent" : "border-line")} />
          ))}
        </div>
        <div className="h-10 flex items-center text-center">
          {busy ? <Loader2 className="size-5 animate-spin text-fg-2" /> : error ? <p className="text-sm text-[#ff8b8b]">{error}</p> : null}
        </div>
        <div className="grid grid-cols-3 gap-3 mt-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <Key key={d} onClick={() => press(d)}>
              {d}
            </Key>
          ))}
          <span />
          <Key onClick={() => press("0")}>0</Key>
          <button onClick={back} aria-label="Effacer" className="size-[72px] rounded-full flex items-center justify-center text-fg-2 hover:text-fg active:bg-card">
            <Delete className="size-6" />
          </button>
        </div>
        <p className="text-[11px] text-fg-3 text-center mt-10 leading-relaxed">Outil personnel d'assistance à l'inspection. Non affilié à Bureau Veritas.</p>
      </div>
      <style>{`@keyframes shake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}`}</style>
    </div>
  );
}

function Key({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="size-[72px] rounded-full bg-card/70 border border-line-soft text-2xl font-medium tabular hover:bg-card active:bg-card-2 active:scale-95 transition">
      {children}
    </button>
  );
}
