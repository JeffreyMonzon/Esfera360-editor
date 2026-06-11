import { Copy, ExternalLink, LoaderCircle, Save, Upload } from "lucide-react";
import { useState } from "react";
import { useEditorStore } from "@/store/editor-store";
import { Tabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EditorTab } from "@/types/domain";
import { publishCurrentTour, saveProjectToCloud } from "@/lib/publish-tour-client";
import { supabase } from "@/lib/supabase";

const tabs: Array<{ value: EditorTab; label: string }> = [
  { value: "scenes", label: "Editor" },
  { value: "preview", label: "Presentación" },
];

async function copyTextSafely(value: string) {
  if (!value) return { ok: false as const, reason: "empty" };

  try {
    if (document.hasFocus()) {
      await navigator.clipboard.writeText(value);
      return { ok: true as const };
    }
  } catch {
    // fallback below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (copied) return { ok: true as const };
  } catch {
    // noop
  }

  return { ok: false as const, reason: "clipboard" };
}

export function Header() {
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [editorUrl, setEditorUrl] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [statusTone, setStatusTone] = useState<"success" | "error" | "info">("info");
  const projectName = useEditorStore((state) => state.project.name);
  const activeTab = useEditorStore((state) => state.activeTab);
  const editorMode = useEditorStore((state) => state.editorMode);
  const setProjectName = useEditorStore((state) => state.setProjectName);
  const setActiveTab = useEditorStore((state) => state.setActiveTab);
  const setEditorMode = useEditorStore((state) => state.setEditorMode);
  const saveProjectSnapshot = useEditorStore((state) => state.saveProjectSnapshot);

  // Si estamos editando un proyecto Supabase, sincronizamos los metadatos tras guardar/publicar
  const supabaseProjectId = new URLSearchParams(window.location.search).get("sp");

  const exportProject = () => {
    const state = useEditorStore.getState();
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      project: state.project,
      scenes: state.scenes,
      polygons: state.polygons,
      hotspots: state.hotspots,
      sceneOverlays: state.sceneOverlays,
      lots: state.lots,
      connections: state.connections,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = (state.project.name || "proyecto-360")
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "");

    anchor.href = url;
    anchor.download = `${safeName || "proyecto-360"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusTone("success");
    setStatusMessage("Exportacion lista. Se descargo el JSON del proyecto.");
  };

  const publishProject = async () => {
    try {
      setIsPublishing(true);
      setStatusMessage("");
      setStatusTone("info");
      saveProjectSnapshot();
      const result = await publishCurrentTour();
      setPublishedUrl(result.publicUrl);

      if (supabaseProjectId) {
        await supabase
          .from("projects")
          .update({ published_url: result.publicUrl, is_published: true, published_at: new Date().toISOString() })
          .eq("id", supabaseProjectId);
      }

      const copyResult = await copyTextSafely(result.publicUrl);
      setStatusTone(copyResult.ok ? "success" : "info");
      setStatusMessage(
        copyResult.ok
          ? "Tour publicado y link copiado."
          : "Tour publicado. Usa el boton Copiar link si el navegador no permitio copiarlo solo."
      );
    } catch (error) {
      setStatusTone("error");
      setStatusMessage(error instanceof Error ? error.message : "No se pudo publicar el recorrido.");
    } finally {
      setIsPublishing(false);
    }
  };

  const saveProject = async () => {
    try {
      setIsSavingCloud(true);
      setStatusMessage("");
      setStatusTone("info");
      saveProjectSnapshot();
      const result = await saveProjectToCloud();
      setEditorUrl(result.editorUrl);

      if (supabaseProjectId) {
        const state = useEditorStore.getState();
        const firstSceneId = state.project.sceneOrder[0];
        const coverUrl = firstSceneId ? (state.scenes[firstSceneId]?.thumbnailUrl ?? null) : null;
        await supabase
          .from("projects")
          .update({ blob_url: result.blobUrl, name: projectName, cover_url: coverUrl })
          .eq("id", supabaseProjectId);
      }

      const copyResult = await copyTextSafely(result.editorUrl);
      setStatusTone(copyResult.ok ? "success" : "info");
      setStatusMessage(
        copyResult.ok
          ? "Proyecto guardado y link del editor copiado."
          : "Proyecto guardado. Usa el boton Copiar editor si el navegador no permitio copiarlo solo."
      );
    } catch (error) {
      setStatusTone("error");
      setStatusMessage(error instanceof Error ? error.message : "No se pudo guardar el proyecto en la nube.");
    } finally {
      setIsSavingCloud(false);
    }
  };

  return (
    <header className="relative shrink-0 flex items-center gap-3 border-b border-slate-200 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] px-4 py-3 backdrop-blur-2xl">
      <div className="w-72">
        <Input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
      </div>
      <Tabs
        value={activeTab}
        onChange={(value) => {
          setActiveTab(value);
          if (value === "preview") {
            setEditorMode("preview");
            return;
          }
          if (editorMode !== "edit") {
            setEditorMode("edit");
          }
        }}
        items={tabs}
      />
      <div className="ml-auto flex items-center gap-2">
        <Button variant="secondary" onClick={saveProject} disabled={isSavingCloud}>
          {isSavingCloud ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {isSavingCloud ? "Guardando..." : "Guardar"}
        </Button>
        <Button variant="secondary" onClick={publishProject} disabled={isPublishing}>
          {isPublishing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
          {isPublishing ? "Publicando..." : "Publicar tour"}
        </Button>
        {editorUrl && (
          <Button
            variant="secondary"
            onClick={async () => {
              const copyResult = await copyTextSafely(editorUrl);
              setStatusTone(copyResult.ok ? "success" : "error");
              setStatusMessage(copyResult.ok ? "Link del editor copiado." : "No se pudo copiar. Intenta otra vez con la pestaña enfocada.");
            }}
          >
            <Copy className="h-4 w-4" />
            Copiar editor
          </Button>
        )}
        {publishedUrl && (
          <Button
            variant="secondary"
            onClick={async () => {
              const copyResult = await copyTextSafely(publishedUrl);
              setStatusTone(copyResult.ok ? "success" : "error");
              setStatusMessage(copyResult.ok ? "Link del tour copiado." : "No se pudo copiar. Intenta otra vez con la pestaña enfocada.");
            }}
          >
            <Copy className="h-4 w-4" />
            Copiar link
          </Button>
        )}
        <Button variant="default" onClick={exportProject}>
          <Upload className="h-4 w-4" />
          Exportar JSON
        </Button>
      </div>
      {statusMessage ? (
        <div className="absolute inset-x-0 bottom-0 translate-y-full px-4 pt-2">
          <div
            className={`ml-auto w-fit rounded-full px-3 py-1 text-xs font-medium shadow-[0_10px_24px_rgba(148,163,184,0.12)] ${
              statusTone === "error"
                ? "border border-rose-200 bg-rose-50/96 text-rose-700"
                : statusTone === "success"
                  ? "border border-emerald-200 bg-emerald-50/96 text-emerald-700"
                  : "border border-slate-200 bg-white/96 text-slate-600"
            }`}
          >
            {statusMessage}
          </div>
        </div>
      ) : null}
    </header>
  );
}
