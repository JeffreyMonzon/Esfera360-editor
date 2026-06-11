import { Component, type ErrorInfo, type ReactNode } from "react";
import { clearLocalSceneAssets, EDITOR_PERSIST_KEY } from "@/lib/local-scene-storage";

interface EditorErrorBoundaryProps {
  children: ReactNode;
}

interface EditorErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class EditorErrorBoundary extends Component<EditorErrorBoundaryProps, EditorErrorBoundaryState> {
  state: EditorErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): EditorErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "El editor encontró un problema inesperado.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Editor360 crash", error, info);
  }

  private reload = () => {
    window.location.reload();
  };

  private resetLocalData = () => {
    Promise.resolve()
      .then(async () => {
        window.localStorage.removeItem(EDITOR_PERSIST_KEY);
        await clearLocalSceneAssets();
      })
      .catch((error) => {
        console.error("No se pudo limpiar el storage local", error);
      })
      .finally(() => {
        window.location.reload();
      });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[linear-gradient(180deg,#f8fafc,#eef2f7)] px-6 text-slate-800">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-[0_24px_60px_rgba(148,163,184,0.18)]">
          <div className="text-sm font-semibold uppercase tracking-[0.24em] text-slate-400">Editor 360</div>
          <h1 className="mt-3 text-3xl font-semibold text-slate-900">Algo se colgó, pero no perdimos el control.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            El editor encontró un estado inválido. Puedes recargar para volver al último auto-guardado local o limpiar la
            sesión local si quedó dañada.
          </p>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {this.state.message}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
              onClick={this.reload}
            >
              Recargar editor
            </button>
            <button
              type="button"
              className="rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              onClick={this.resetLocalData}
            >
              Limpiar sesión local
            </button>
          </div>
        </div>
      </div>
    );
  }
}
