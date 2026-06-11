import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, LoaderCircle, Rows2 } from "lucide-react";
import { Header } from "@/components/layout/header";
import { SceneLibrary } from "@/components/layout/scene-library";
import { RightPanel } from "@/components/layout/right-panel";
import { SceneViewer } from "@/components/viewer/scene-viewer";
import { PublicTourApp } from "@/components/public/public-tour-app";
import { AuthScreen } from "@/components/auth/auth-screen";
import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { useEditorHotkeys } from "@/hooks/use-editor-hotkeys";
import { useEditorStore } from "@/store/editor-store";
import { useAuth } from "@/context/auth-context";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/lib/supabase";
import type { CloudProjectPayload } from "@/lib/published-tour";
import { getCloudProjectIdFromSearch, getTourProjectIdFromPath, isTourPath } from "@/lib/published-tour";

function AppLoader() {
  return (
    <div className="flex h-dvh items-center justify-center bg-[linear-gradient(180deg,#f8fafc,#f3f6fb_55%,#eef2f7)]">
      <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white/96 px-5 py-3 text-sm text-slate-600 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        Cargando...
      </div>
    </div>
  );
}

function EditorApp() {
  useEditorHotkeys();
  const [showLibrary, setShowLibrary] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [showFooter, setShowFooter] = useState(true);
  const [isLoadingCloudProject, setIsLoadingCloudProject] = useState(false);
  const [loadError, setLoadError] = useState("");

  const project = useEditorStore((state) => state.project);
  const sceneCount = useEditorStore((state) => state.project.sceneOrder.length);
  const polygonCount = useEditorStore((state) => Object.keys(state.polygons).length);
  const localAssetsReady = useEditorStore((state) => state.localAssetsReady);
  const hasLocalOnlyScenes = useEditorStore((state) =>
    Object.values(state.scenes).some(
      (scene) => scene.imageUrl.startsWith("blob:") || scene.thumbnailUrl.startsWith("blob:") || !!scene.localAssetId
    )
  );
  const localSceneCount = useEditorStore(
    (state) =>
      Object.values(state.scenes).filter(
        (scene) => scene.imageUrl.startsWith("blob:") || scene.thumbnailUrl.startsWith("blob:") || !!scene.localAssetId
      ).length
  );
  const bootstrapSceneLibrary = useEditorStore((state) => state.bootstrapSceneLibrary);
  const importProjectSnapshot = useEditorStore((state) => state.importProjectSnapshot);
  const normalizeSceneTypes = useEditorStore((state) => state.normalizeSceneTypes);
  const setProjectName = useEditorStore((state) => state.setProjectName);

  useEffect(() => {
    void bootstrapSceneLibrary();
    normalizeSceneTypes();
  }, [bootstrapSceneLibrary, normalizeSceneTypes]);

  const lastLocalUpdateLabel = project.updatedAt
    ? new Date(project.updatedAt).toLocaleTimeString("es-PE", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  useEffect(() => {
    const supabaseProjectId = new URLSearchParams(window.location.search).get("sp");
    if (!supabaseProjectId) return;

    let cancelled = false;

    const loadFromSupabase = async () => {
      try {
        setIsLoadingCloudProject(true);
        setLoadError("");

        const { data: projectRecord, error } = await supabase
          .from("projects")
          .select("blob_url, name")
          .eq("id", supabaseProjectId)
          .single();

        if (error || !projectRecord) throw new Error("No se encontro el proyecto.");

        if (projectRecord.blob_url) {
          const response = await fetch(projectRecord.blob_url, { cache: "no-store" });
          if (!response.ok) throw new Error("No se pudo cargar el proyecto guardado.");
          const payload = (await response.json()) as CloudProjectPayload;
          if (!cancelled) importProjectSnapshot(payload);
        } else if (projectRecord.name && !cancelled) {
          setProjectName(projectRecord.name);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "No se pudo cargar el proyecto.");
        }
      } finally {
        if (!cancelled) setIsLoadingCloudProject(false);
      }
    };

    void loadFromSupabase();
    return () => {
      cancelled = true;
    };
  }, [importProjectSnapshot, setProjectName]);

  useEffect(() => {
    const cloudProjectId = getCloudProjectIdFromSearch();
    if (!cloudProjectId) return;

    let cancelled = false;

    const loadProject = async () => {
      try {
        setIsLoadingCloudProject(true);
        setLoadError("");
        const response = await fetch(`/api/projects/${encodeURIComponent(cloudProjectId)}`);
        if (!response.ok) throw new Error("No se pudo cargar el proyecto guardado en la nube.");
        const payload = (await response.json()) as CloudProjectPayload;
        if (!cancelled) importProjectSnapshot(payload);
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "No se pudo cargar el proyecto guardado.");
        }
      } finally {
        if (!cancelled) setIsLoadingCloudProject(false);
      }
    };

    void loadProject();
    return () => {
      cancelled = true;
    };
  }, [importProjectSnapshot]);

  return (
    <div className="flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#f6f7fb] text-slate-800">
      <Header />
      <div
        className="grid min-h-0 flex-1 overflow-hidden"
        style={{
          gridTemplateColumns: `${showLibrary ? "320px " : ""}minmax(0,1fr)${showInspector ? " 360px" : ""}`,
        }}
      >
        {showLibrary && <SceneLibrary onHide={() => setShowLibrary(false)} />}
        <main className="relative min-h-0 overflow-hidden bg-[linear-gradient(180deg,#f8fafc,#f3f6fb_55%,#eef2f7)] p-3">
          {!showLibrary && !isLoadingCloudProject && (
            <button
              type="button"
              className="absolute left-3 top-1/2 z-50 -translate-y-1/2 cursor-pointer rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowLibrary(true)}
              title="Mostrar biblioteca"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          {!showInspector && !isLoadingCloudProject && (
            <button
              type="button"
              className="absolute right-3 top-1/2 z-50 -translate-y-1/2 cursor-pointer rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowInspector(true)}
              title="Mostrar inspector"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {!showFooter && !isLoadingCloudProject && (
            <button
              type="button"
              className="absolute bottom-3 right-3 z-50 cursor-pointer rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowFooter(true)}
              title="Mostrar estado del proyecto"
            >
              <Rows2 className="h-4 w-4" />
            </button>
          )}
          {loadError ? (
            <div className="absolute inset-x-3 top-3 z-50">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/96 px-4 py-3 text-sm text-rose-700 shadow-[0_12px_24px_rgba(248,113,113,0.14)] backdrop-blur-xl">
                {loadError}
              </div>
            </div>
          ) : null}
          {isLoadingCloudProject ? (
            <div className="flex h-full items-center justify-center">
              <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white/96 px-4 py-3 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl">
                <LoaderCircle className="h-5 w-5 animate-spin" />
                Cargando proyecto...
              </div>
            </div>
          ) : (
            <SceneViewer />
          )}
        </main>
        {showInspector && !isLoadingCloudProject && <RightPanel onHide={() => setShowInspector(false)} />}
      </div>
      {showFooter && !isLoadingCloudProject && (
        <footer className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-white/92 px-4 py-2 text-xs text-slate-500 backdrop-blur-xl">
          <Badge variant="muted">{project.branding.brandName || "Editor360"}</Badge>
          <span>{project.name}</span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
            {localAssetsReady ? "Cambios locales guardados" : "Guardando cambios locales..."}
          </span>
          {lastLocalUpdateLabel ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
              Ultima actualizacion local {lastLocalUpdateLabel}
            </span>
          ) : null}
          {hasLocalOnlyScenes ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700">
              {localSceneCount > 1
                ? `${localSceneCount} escenas pendientes de guardar en nube`
                : "1 escena pendiente de guardar en nube"}
            </span>
          ) : null}
          <span className="ml-auto">
            {sceneCount} escenas · {polygonCount} poligonos · Persistencia local activa
          </span>
          <button
            type="button"
            className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 transition hover:bg-slate-100"
            onClick={() => setShowFooter(false)}
            title="Ocultar estado del proyecto"
          >
            x
          </button>
        </footer>
      )}
    </div>
  );
}

function App() {
  const { user, loading } = useAuth();

  const tourProjectId = isTourPath() ? getTourProjectIdFromPath() : null;
  if (tourProjectId) return <PublicTourApp projectId={tourProjectId} />;

  if (loading) return <AppLoader />;
  if (!user) return <AuthScreen />;

  const params = new URLSearchParams(window.location.search);
  const hasProject = params.has("sp") || params.has("project");
  if (hasProject) return <EditorApp />;

  return <DashboardApp user={user} />;
}

export default App;
