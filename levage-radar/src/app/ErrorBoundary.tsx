import { Component, type ReactNode } from "react";

/** Erreur inattendue : message lisible, données locales intactes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[app]", error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h1 className="text-lg font-semibold">Un problème d'affichage est survenu</h1>
          <p className="text-sm text-fg-2 mt-2">Vos données sont enregistrées sur l'appareil et n'ont pas été perdues. Rechargez la page pour continuer.</p>
          <p className="text-xs text-fg-3 mt-3 font-mono break-words">{this.state.error.message}</p>
          <button onClick={() => location.reload()} className="mt-5 h-10 px-4 rounded-[10px] bg-accent text-[#1b1d21] font-semibold">
            Recharger
          </button>
        </div>
      </div>
    );
  }
}
