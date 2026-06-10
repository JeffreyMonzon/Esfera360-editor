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

  const project = useEditorStore((state) => state.project);
  const sceneCount = useEditorStore((state) => state.project.sceneOrder.length);
  const polygonCount = useEditorStore((state) => Object.keys(state.polygons).length);
  const hasLocalOnlyScenes = useEditorStore((state) =>
    Object.values(state.scenes).some(
      (scene) => scene.imageUrl.startsWith("blob:") || scene.thumbnailUrl.startsWith("blob:")
    )
  );
  const bootstrapSceneLibrary = useEditorStore((state) => state.bootstrapSceneLibrary);
  const importProjectSnapshot = useEditorStore((state) => state.importProjectSnapshot);
  const normalizeSceneTypes = useEditorStore((state) => state.normalizeSceneTypes);
  const setProjectName = useEditorStore((state) => state.setProjectName);

  useEffect(() => {
    void bootstrapSceneLibrary();
    normalizeSceneTypes();
  }, [bootstrapSceneLibrary, normalizeSceneTypes]);

  // Carga proyecto desde Supabase (nuevo flujo con ?sp=<uuid>)
  useEffect(() => {
    const supabaseProjectId = new URLSearchParams(window.location.search).get("sp");
    if (!supabaseProjectId) return;

    let cancelled = false;

    const loadFromSupabase = async () => {
      try {
        setIsLoadingCloudProject(true);

        const { data: project, error } = await supabase
          .from("projects")
          .select("blob_url, name")
          .eq("id", supabaseProjectId)
          .single();

        if (error || !project) throw new Error("No se encontró el proyecto.");

        if (project.blob_url) {
          const response = await fetch(project.blob_url, { cache: "no-store" });
          if (!response.ok) throw new Error("No se pudo cargar el proyecto guardado.");
          const payload = (await response.json()) as CloudProjectPayload;
          if (!cancelled) importProjectSnapshot(payload);
        } else if (project.name && !cancelled) {
          // Proyecto nuevo sin contenido aún — solo seteamos el nombre
          setProjectName(project.name);
        }
      } catch (error) {
        if (!cancelled) {
          window.alert(error instanceof Error ? error.message : "No se pudo cargar el proyecto.");
        }
      } finally {
        if (!cancelled) setIsLoadingCloudProject(false);
      }
    };

    void loadFromSupabase();
    return () => { cancelled = true; };
  }, [importProjectSnapshot, setProjectName]);

  // Carga proyecto legacy desde Vercel Blob (flujo original con ?project=<id>)
  useEffect(() => {
    const cloudProjectId = getCloudProjectIdFromSearch();
    if (!cloudProjectId) return;

    let cancelled = false;

    const loadProject = async () => {
      try {
        setIsLoadingCloudProject(true);
        const response = await fetch(`/api/projects/${encodeURIComponent(cloudProjectId)}`);
        if (!response.ok) throw new Error("No se pudo cargar el proyecto guardado en la nube.");
        const payload = (await response.json()) as CloudProjectPayload;
        if (!cancelled) importProjectSnapshot(payload);
      } catch (error) {
        if (!cancelled) {
          window.alert(error instanceof Error ? error.message : "No se pudo cargar el proyecto guardado.");
        }
      } finally {
        if (!cancelled) setIsLoadingCloudProject(false);
      }
    };

    void loadProject();
    return () => { cancelled = true; };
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
              className="absolute left-3 top-1/2 z-50 -translate-y-1/2 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowLibrary(true)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          {!showInspector && !isLoadingCloudProject && (
            <button
              type="button"
              className="absolute right-3 top-1/2 z-50 -translate-y-1/2 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowInspector(true)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {!showFooter && !isLoadingCloudProject && (
            <button
              type="button"
              className="absolute bottom-3 right-3 z-50 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-slate-700 shadow-[0_12px_24px_rgba(148,163,184,0.18)] backdrop-blur-xl transition hover:bg-slate-50"
              onClick={() => setShowFooter(true)}
            >
              <Rows2 className="h-4 w-4" />
            </button>
          )}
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
          {hasLocalOnlyScenes && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700">
              ⚠ Escenas sin publicar — se perderán si cierras sin guardar en la nube
            </span>
          )}
          <span className="ml-auto">
            {sceneCount} escenas · {polygonCount} polígonos · Auto-guardado local activo
          </span>
          <button
            type="button"
            className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 transition hover:bg-slate-100"
            onClick={() => setShowFooter(false)}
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

  // Tours públicos nunca requieren autenticación
  const tourProjectId = isTourPath() ? getTourProjectIdFromPath() : null;
  if (tourProjectId) return <PublicTourApp projectId={tourProjectId} />;

  // Espera que Supabase resuelva la sesión inicial
  if (loading) return <AppLoader />;

  // Sin sesión → pantalla de login/registro
  if (!user) return <AuthScreen />;

  // Sesión activa + parámetro de proyecto → editor
  const params = new URLSearchParams(window.location.search);
  const hasProject = params.has("sp") || params.has("project");
  if (hasProject) return <EditorApp />;

  // Sesión activa sin proyecto → dashboard
  return <DashboardApp user={user} />;
}

export default App;
