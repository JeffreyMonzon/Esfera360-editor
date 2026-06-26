import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import { PublicTourViewer } from "@/components/public/public-tour-viewer";
import type { PublishedTourPayload } from "@/lib/published-tour";

interface PublicTourAppProps {
  projectId: string;
}

export function PublicTourApp({ projectId }: PublicTourAppProps) {
  const [payload, setPayload] = useState<PublishedTourPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadTour = async () => {
      try {
        setError(null);
        const response = await fetch(`/api/tours/${encodeURIComponent(projectId)}?ts=${Date.now()}`);
        if (!response.ok) {
          throw new Error("No se encontró el recorrido publicado.");
        }
        const data = (await response.json()) as PublishedTourPayload;
        if (!cancelled) {
          setPayload(data);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "No se pudo abrir el recorrido.");
        }
      }
    };

    void loadTour();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const initialSceneId = useMemo(() => {
    if (!payload) return null;
    return payload.project.initialSceneId || payload.project.sceneOrder[0] || Object.keys(payload.scenes)[0] || null;
  }, [payload]);

  if (error) {
    return (
      <div className="flex h-dvh items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
        <div className="max-w-md rounded-3xl border border-white/8 bg-white/6 p-8 backdrop-blur-xl">
          <AlertTriangle className="mx-auto mb-4 h-10 w-10 text-amber-300" />
          <h1 className="text-xl font-semibold">No se pudo abrir el recorrido</h1>
          <p className="mt-3 text-sm text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  if (!payload || !initialSceneId) {
    return (
      <div className="flex h-dvh items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex items-center gap-3 rounded-full bg-white/6 px-4 py-3 backdrop-blur-xl">
          <LoaderCircle className="h-5 w-5 animate-spin" />
          Cargando recorrido...
        </div>
      </div>
    );
  }

  return (
    <PublicTourViewer
      scenes={payload.scenes}
      polygons={payload.polygons}
      hotspots={payload.hotspots}
      floorPlanMarkers={payload.floorPlanMarkers ?? {}}
      connections={payload.connections}
      modals={payload.modals ?? {}}
      initialSceneId={initialSceneId}
      projectName={payload.project.name}
      project={payload.project}
    />
  );
}
