import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImageIcon, LoaderCircle, Orbit } from "lucide-react";
import { FloorPlanMarkerLayer } from "@/components/viewer/floor-plan-marker-layer";
import { PublicMediaOverlay, type PublicMediaOverlayState } from "@/components/public/public-media-overlay";
import { PanoramaOverlayLayer } from "@/components/viewer/panorama-overlay-layer";
import { PolygonLayer } from "@/components/viewer/polygon-layer";
import type { ActionConfig, CameraState, FloorPlanMarker, Hotspot, ModalContent, PointHotspot, PolygonHotspot, Project, Scene, SceneConnection } from "@/types/domain";
import { buildWhatsAppUrl, getEnabledActions, getTargetSceneIdFromActions, normalizeActionUrl } from "@/lib/action-runtime";
import { yawPitchToNormalized, type PanoramaViewState } from "@/lib/panorama";

interface PublicTourViewerProps {
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
  hotspots: Record<string, Hotspot>;
  floorPlanMarkers: Record<string, FloorPlanMarker>;
  connections: SceneConnection[];
  modals: Record<string, ModalContent>;
  initialSceneId: string;
  projectName: string;
  project?: Pick<Project, "showNavBar" | "showSceneTitle" | "autoRotate">;
}

const BOOT_MESSAGES = [
  "Ubicando satélite más cercano para visualización 360",
  "Ingresando al sistema inmersivo",
  "Recreando entorno 360",
  "Cargando rutas y puntos de navegación",
];

const MIN_BOOT_MS = 1400;

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function warmImage(url: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.loading = "eager";
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  });
}

export function PublicTourViewer({
  scenes,
  polygons,
  hotspots,
  floorPlanMarkers,
  connections,
  modals,
  initialSceneId,
  projectName,
  project,
}: PublicTourViewerProps) {
  const orderedScenes = useMemo(
    () => Object.values(scenes).sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
    [scenes]
  );
  const panoramaScenes = useMemo(() => orderedScenes.filter((scene) => scene.type === "panorama360"), [orderedScenes]);

  const [displayedSceneId, setDisplayedSceneId] = useState(initialSceneId);
  const [sceneCameraOverrides, setSceneCameraOverrides] = useState<Record<string, CameraState>>({});
  const [isBooting, setIsBooting] = useState(true);
  const [bootStep, setBootStep] = useState(0);
  const [bootProgress, setBootProgress] = useState(0.08);
  const [isLoadingScene, setIsLoadingScene] = useState(false);
  const [titleVisible, setTitleVisible] = useState(false);
  const [titleFading, setTitleFading] = useState(false);
  const [mediaOverlay, setMediaOverlay] = useState<PublicMediaOverlayState | null>(null);
  const [floorPlanFrameSize, setFloorPlanFrameSize] = useState({ width: 0, height: 0 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoramaFrameRef = useRef<HTMLDivElement | null>(null);
  const pannellumViewerRef = useRef<PannellumViewer | null>(null);
  const pendingSceneIdRef = useRef<string | null>(null);
  const isSceneReadyRef = useRef(false);
  const warmedSceneIdsRef = useRef<Set<string>>(new Set());
  const bootTimerRefs = useRef<number[]>([]);
  const titleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = `${projectName} · Tour 360`;
    }
  }, [projectName]);

  const displayedScene = scenes[displayedSceneId] || orderedScenes[0] || null;
  const initialPanoramaScene = useMemo(
    () => panoramaScenes.find((scene) => scene.id === initialSceneId) || panoramaScenes[0] || null,
    [initialSceneId, panoramaScenes]
  );

  const scenePolygons = useMemo(
    () => (displayedScene ? displayedScene.polygonIds.map((id) => polygons[id]).filter(Boolean) : []),
    [displayedScene, polygons]
  );

  const sceneHotspots = useMemo(
    () => (displayedScene ? displayedScene.hotspotIds.map((id) => hotspots[id]).filter(Boolean) : []),
    [displayedScene, hotspots]
  );
  const sceneFloorPlanMarkers = useMemo(
    () =>
      displayedScene
        ? Object.values(floorPlanMarkers).filter((marker) => marker.floorPlanSceneId === displayedScene.id)
        : [],
    [displayedScene, floorPlanMarkers]
  );

  const getSceneCamera = useCallback(
    (scene: Scene) => sceneCameraOverrides[scene.id] || scene.camera,
    [sceneCameraOverrides]
  );

  const floorPlanLayout = useMemo(() => {
    if (!displayedScene || displayedScene.type !== "aerialImage" || !floorPlanFrameSize.width || !floorPlanFrameSize.height) {
      return { width: 0, height: 0, left: 0, top: 0 };
    }

    const imageAspect = displayedScene.width / displayedScene.height || 1;
    let width = floorPlanFrameSize.width;
    let height = width / imageAspect;

    if (height > floorPlanFrameSize.height) {
      height = floorPlanFrameSize.height;
      width = height * imageAspect;
    }

    return {
      width,
      height,
      left: (floorPlanFrameSize.width - width) / 2,
      top: (floorPlanFrameSize.height - height) / 2,
    };
  }, [displayedScene, floorPlanFrameSize.height, floorPlanFrameSize.width]);

  const warmSceneById = useCallback(
    async (sceneId: string) => {
      const scene = scenes[sceneId];
      if (!scene || warmedSceneIdsRef.current.has(sceneId)) return;
      await warmImage(scene.imageUrl);
      warmedSceneIdsRef.current.add(sceneId);
    },
    [scenes]
  );

  useEffect(() => {
    let cancelled = false;
    bootTimerRefs.current.forEach((timer) => window.clearTimeout(timer));
    bootTimerRefs.current = [];

    const bootstrap = async () => {
      const heroScene = scenes[initialSceneId] || initialPanoramaScene || orderedScenes[0];
      if (!heroScene) {
        setIsBooting(false);
        return;
      }

      setIsBooting(true);
      setBootStep(0);
      setBootProgress(0.08);

      BOOT_MESSAGES.forEach((_, index) => {
        const timer = window.setTimeout(() => {
          if (cancelled) return;
          setBootStep(index);
          setBootProgress(Math.min(0.9, 0.18 + index * 0.18));
        }, index * 320);
        bootTimerRefs.current.push(timer);
      });

      await Promise.all([warmSceneById(heroScene.id), wait(MIN_BOOT_MS)]);
      if (cancelled) return;

      setBootProgress(1);
      const finishTimer = window.setTimeout(() => {
        if (cancelled) return;
        setIsBooting(false);
      }, 180);
      bootTimerRefs.current.push(finishTimer);
    };

    void bootstrap();

    return () => {
      cancelled = true;
      bootTimerRefs.current.forEach((timer) => window.clearTimeout(timer));
      bootTimerRefs.current = [];
    };
  }, [initialPanoramaScene, initialSceneId, orderedScenes, scenes, warmSceneById]);

  useEffect(() => {
    if (isBooting) return;
    let cancelled = false;

    const warmRemaining = async () => {
      const queue = orderedScenes
        .map((scene) => scene.id)
        .filter((sceneId) => sceneId !== displayedSceneId && !warmedSceneIdsRef.current.has(sceneId));

      for (const sceneId of queue) {
        if (cancelled) return;
        await warmSceneById(sceneId);
        await wait(30);
      }
    };

    void warmRemaining();
    return () => {
      cancelled = true;
    };
  }, [displayedSceneId, isBooting, orderedScenes, warmSceneById]);

  // Show scene title overlay after each scene loads
  useEffect(() => {
    if (!project?.showSceneTitle || isBooting || isLoadingScene || !displayedScene) return;
    if (titleTimerRef.current) window.clearTimeout(titleTimerRef.current);
    setTitleFading(false);
    setTitleVisible(true);
    titleTimerRef.current = window.setTimeout(() => {
      setTitleFading(true);
      titleTimerRef.current = window.setTimeout(() => {
        setTitleVisible(false);
        setTitleFading(false);
      }, 500);
    }, 2800);
    return () => {
      if (titleTimerRef.current) window.clearTimeout(titleTimerRef.current);
    };
  }, [displayedSceneId, isLoadingScene, isBooting, project?.showSceneTitle, displayedScene]);

  const getPanoramaViewState = useCallback((): PanoramaViewState | null => {
    const viewer = pannellumViewerRef.current;
    const frame = panoramaFrameRef.current ?? containerRef.current;
    if (!viewer || !frame || !isSceneReadyRef.current) return null;

    return {
      yaw: viewer.getYaw(),
      pitch: viewer.getPitch(),
      hfov: viewer.getHfov(),
      width: frame.clientWidth,
      height: frame.clientHeight,
      roll: 0,
    };
  }, []);

  const getPanoramaPointFromClient = (clientX: number, clientY: number) => {
    const viewer = pannellumViewerRef.current;
    if (!viewer || !isSceneReadyRef.current) return null;
    const fakeEvent = { clientX, clientY } as MouseEvent;
    const coords = viewer.mouseEventToCoords(fakeEvent);
    if (!coords) return null;
    return {
      point: yawPitchToNormalized(coords[1], coords[0]),
      yaw: coords[1],
      pitch: coords[0],
    };
  };

  const getFloorPlanPointFromClient = useCallback((clientX: number, clientY: number) => {
    const frame = containerRef.current;
    if (!frame) return null;
    const rect = frame.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  }, []);

  useEffect(() => {
    if (displayedScene?.type !== "aerialImage") return;
    const frame = containerRef.current;
    if (!frame) return;

    const syncSize = () => {
      setFloorPlanFrameSize({
        width: frame.clientWidth,
        height: frame.clientHeight,
      });
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(frame);
    window.addEventListener("resize", syncSize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncSize);
    };
  }, [displayedScene?.id, displayedScene?.type]);

  useEffect(() => {
    if (isBooting || !window.pannellum || !containerRef.current || pannellumViewerRef.current) return;
    const bootstrapScene =
      (displayedScene?.type === "panorama360" ? displayedScene : null) || initialPanoramaScene;
    if (!bootstrapScene) return;

    const container = containerRef.current;
    const bootstrapCamera = getSceneCamera(bootstrapScene);
    const globalAutoRotate = project?.autoRotate || 0;

    const pannellumScenes = Object.fromEntries(
      panoramaScenes.map((scene) => {
        const sceneAutoRotate =
          scene.autoRotate !== undefined && scene.autoRotate !== null
            ? scene.autoRotate
            : globalAutoRotate;
        return [
          scene.id,
          {
            type: "equirectangular" as const,
            panorama: scene.imageUrl,
            preview: scene.thumbnailUrl || undefined,
            autoLoad: true,
            showControls: false,
            compass: false,
            draggable: true,
            mouseZoom: true,
            keyboardZoom: false,
            minHfov: 45,
            maxHfov: 115,
            pitch: scene.camera.pitch,
            yaw: scene.camera.yaw,
            hfov: scene.camera.fov,
            sceneFadeDuration: 600,
            autoRotate: sceneAutoRotate || undefined,
            autoRotateInactivityDelay: sceneAutoRotate ? 3000 : undefined,
          },
        ];
      })
    );

    const viewer = window.pannellum.viewer(container, {
      type: "equirectangular",
      panorama: bootstrapScene.imageUrl,
      preview: bootstrapScene.thumbnailUrl || undefined,
      autoLoad: true,
      showControls: false,
      compass: false,
      draggable: true,
      mouseZoom: true,
      keyboardZoom: false,
      minHfov: 45,
      maxHfov: 115,
      pitch: bootstrapCamera.pitch,
      yaw: bootstrapCamera.yaw,
      hfov: bootstrapCamera.fov,
      sceneFadeDuration: 600,
      autoRotate: globalAutoRotate || undefined,
      autoRotateInactivityDelay: globalAutoRotate ? 3000 : undefined,
      default: {
        firstScene: bootstrapScene.id,
        autoLoad: true,
        showControls: false,
        compass: false,
        draggable: true,
        mouseZoom: true,
        keyboardZoom: false,
        minHfov: 45,
        maxHfov: 115,
        sceneFadeDuration: 600,
      },
      scenes: pannellumScenes,
    });

    pannellumViewerRef.current = viewer;
    const onResize = () => {
      (viewer as PannellumViewer & { resize?: () => void }).resize?.();
    };

    viewer.on("load", () => {
      isSceneReadyRef.current = true;
      const pending = pendingSceneIdRef.current;
      if (pending) {
        setDisplayedSceneId(pending);
        pendingSceneIdRef.current = null;
      }
      setIsLoadingScene(false);
    });

    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      isSceneReadyRef.current = false;
      pendingSceneIdRef.current = null;
      try {
        viewer.destroy();
      } catch {
        // noop
      }
      if (pannellumViewerRef.current === viewer) {
        pannellumViewerRef.current = null;
      }
      container.innerHTML = "";
    };
  }, [displayedScene, getSceneCamera, initialPanoramaScene, isBooting, panoramaScenes, project?.autoRotate]);

  const requestSceneChange = useCallback(
    async (sceneId: string, camera?: Partial<CameraState>) => {
      const scene = scenes[sceneId];
      if (!scene) return;

      if (camera) {
        setSceneCameraOverrides((current) => ({
          ...current,
          [sceneId]: {
            ...(current[sceneId] || scene.camera),
            ...camera,
          },
        }));
      }

      if (scene.type !== "panorama360") {
        pendingSceneIdRef.current = null;
        setIsLoadingScene(false);
        setDisplayedSceneId(sceneId);
        return;
      }

      await warmSceneById(sceneId);

      const viewer = pannellumViewerRef.current;
      if (!viewer) {
        setIsLoadingScene(true);
        setDisplayedSceneId(sceneId);
        return;
      }

      const nextCamera = camera
        ? { ...scene.camera, ...camera }
        : sceneCameraOverrides[sceneId] || scene.camera;

      pendingSceneIdRef.current = sceneId;
      isSceneReadyRef.current = false;
      setIsLoadingScene(true);
      viewer.loadScene(sceneId, nextCamera.pitch, nextCamera.yaw, nextCamera.fov);
    },
    [sceneCameraOverrides, scenes, warmSceneById]
  );

  const openSceneFromTarget = useCallback(
    (targetSceneId: string, sourceId?: string) => {
      if (!targetSceneId || !scenes[targetSceneId]) return;
      const connection = sourceId ? connections.find((item) => item.hotspotId === sourceId) : undefined;
      void requestSceneChange(targetSceneId, connection?.destinationCamera);
    },
    [connections, requestSceneChange, scenes]
  );

  const openExternalAction = useCallback((url: string, target: "_blank" | "_self" = "_blank") => {
    if (target === "_self") {
      window.location.assign(url);
      return;
    }

    window.open(url, target, "noopener,noreferrer");
  }, []);

  const openImageOverlay = useCallback((imageUrl: string | undefined, imageCaption: string | undefined, actionLabel: string | undefined) => {
    const normalizedUrl = normalizeActionUrl(imageUrl);
    if (!normalizedUrl) {
      setMediaOverlay({
        kind: "image",
        title: actionLabel || "Imagen",
        src: "",
        caption: imageCaption,
      });
      return;
    }

    setMediaOverlay({
      kind: "image",
      title: actionLabel || "Imagen",
      src: normalizedUrl,
      caption: imageCaption,
    });
  }, []);

  const openModalOverlay = useCallback((modalId: string | undefined) => {
    if (!modalId) return;
    const modal = modals[modalId];
    if (!modal) return;

    setMediaOverlay({
      kind: "modal",
      modal,
    });
  }, [modals]);

  const executeActions = useCallback(
    (
      actions: ActionConfig[],
      options: {
        fallbackTargetSceneId?: string;
        sourceId?: string;
      } = {}
    ) => {
      const enabledActions = getEnabledActions(actions);
      let handledOpenScene = false;

      for (const action of enabledActions) {
        switch (action.type) {
          case "openScene":
            if (!handledOpenScene && action.targetSceneId && scenes[action.targetSceneId]) {
              handledOpenScene = true;
              openSceneFromTarget(action.targetSceneId, options.sourceId);
            }
            break;
          case "openUrl": {
            const normalizedUrl = normalizeActionUrl(action.url);
            if (normalizedUrl) {
              openExternalAction(normalizedUrl, action.urlTarget ?? "_blank");
            }
            break;
          }
          case "openWhatsApp": {
            const whatsappUrl = buildWhatsAppUrl(action.phone, action.message);
            if (whatsappUrl) {
              openExternalAction(whatsappUrl, "_blank");
            }
            break;
          }
          case "openImage":
            openImageOverlay(action.imageUrl, action.imageCaption, action.label);
            break;
          case "openModal":
            openModalOverlay(action.modalId);
            break;
          default:
            break;
        }
      }

      if (!handledOpenScene && options.fallbackTargetSceneId && scenes[options.fallbackTargetSceneId]) {
        openSceneFromTarget(options.fallbackTargetSceneId, options.sourceId);
      }
    },
    [openExternalAction, openImageOverlay, openModalOverlay, openSceneFromTarget, scenes]
  );

  const handleHotspotActivate = useCallback(
    (hotspot: PointHotspot) => {
      executeActions(hotspot.actionConfig, {
        fallbackTargetSceneId: getTargetSceneIdFromActions(hotspot),
        sourceId: hotspot.id,
      });
    },
    [executeActions]
  );

  const handlePolygonActivate = useCallback(
    (polygon: PolygonHotspot) => {
      executeActions(polygon.actionConfig, {
        fallbackTargetSceneId: getTargetSceneIdFromActions(polygon),
      });
    },
    [executeActions]
  );

  const handleFloorPlanMarkerActivate = useCallback(
    (marker: FloorPlanMarker) => {
      if (!marker.targetSceneId || !scenes[marker.targetSceneId] || scenes[marker.targetSceneId].type !== "panorama360") {
        return;
      }
      void requestSceneChange(marker.targetSceneId);
    },
    [requestSceneChange, scenes]
  );

  const showNavBar = project?.showNavBar !== false && panoramaScenes.length > 1;

  if (!displayedScene) {
    return <div className="flex h-dvh items-center justify-center bg-slate-950 text-slate-200">Este recorrido no tiene escenas publicadas.</div>;
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-[#f5f7fb] text-slate-900">
      {displayedScene.type === "panorama360" ? (
        <>
          <div
            ref={panoramaFrameRef}
            className="absolute inset-0 overflow-hidden bg-slate-950"
            style={{
              backgroundImage: `url("${displayedScene.imageUrl}")`,
              backgroundPosition: "center",
              backgroundSize: "cover",
            }}
          >
            <div ref={containerRef} className="absolute inset-0" />
          </div>
          {!isBooting && !isLoadingScene && (
            <PanoramaOverlayLayer
              getViewState={getPanoramaViewState}
              polygons={scenePolygons}
              hotspots={sceneHotspots}
              selectedPolygonId={null}
              selectedHotspotId={null}
              draftPoints={[]}
              editorMode="preview"
              toolMode="select"
              getPointFromClient={getPanoramaPointFromClient}
              onAddDraftPoint={() => {}}
              onSelectPolygon={() => {}}
              onSelectHotspot={() => {}}
              onUpdateVertex={() => {}}
              onMovePolygon={() => {}}
              onMoveHotspot={() => {}}
              onCheckpointHistory={() => {}}
              onActivateHotspot={handleHotspotActivate}
              onActivatePolygon={handlePolygonActivate}
              onPlacePendingHotspot={() => {}}
              onPlacePendingText={() => {}}
              onFinishDraft={() => {}}
            />
          )}
        </>
      ) : (
        <div className="relative h-full w-full overflow-hidden bg-slate-950">
          <div ref={containerRef} className="relative h-full w-full">
            <div
              className="absolute"
              style={{
                width: floorPlanLayout.width,
                height: floorPlanLayout.height,
                left: floorPlanLayout.left,
                top: floorPlanLayout.top,
              }}
            >
              <img src={displayedScene.imageUrl} alt={displayedScene.name} className="h-full w-full object-cover" />
              <FloorPlanMarkerLayer
                markers={sceneFloorPlanMarkers}
                selectedMarkerId={null}
                editorMode="preview"
                toolMode="select"
                getPointFromClient={getFloorPlanPointFromClient}
                onActivateMarker={handleFloorPlanMarkerActivate}
              />
              {!isBooting && !isLoadingScene && (
                <PolygonLayer
                  polygons={scenePolygons.filter((polygon) => (polygon.space || "aerial") !== "panorama")}
                  selectedPolygonId={null}
                  draftPoints={[]}
                  editorMode="preview"
                  toolMode="select"
                  interactive
                  onAddDraftPoint={() => {}}
                  onSelectPolygon={() => {}}
                  onUpdateVertex={() => {}}
                  onMovePolygon={() => {}}
                  onActivatePolygon={handlePolygonActivate}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Scene title overlay */}
      {titleVisible && displayedScene && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col items-center pt-6"
          style={{ opacity: titleFading ? 0 : 1, transition: "opacity 500ms ease-out" }}
        >
          <div className="rounded-2xl bg-black/55 px-6 py-3 text-center backdrop-blur-sm">
            <p className="text-base font-semibold text-white drop-shadow">{displayedScene.name}</p>
            {displayedScene.description && (
              <p className="mt-0.5 text-sm text-white/75">{displayedScene.description}</p>
            )}
          </div>
        </div>
      )}

      {/* Boot overlay */}
      {isBooting && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[radial-gradient(circle_at_top,rgba(125,211,252,0.14),transparent_32%),linear-gradient(180deg,rgba(255,255,255,0.985),rgba(241,245,249,0.97))]">
          <div className="flex w-[min(92vw,520px)] flex-col items-center rounded-[28px] border border-slate-200 bg-white/82 px-8 py-8 shadow-[0_30px_80px_rgba(15,23,42,0.12)] backdrop-blur-xl">
            <div className="relative mb-5 flex h-18 w-18 items-center justify-center rounded-full border border-sky-200 bg-sky-50 p-5">
              <div className="absolute inset-2 rounded-full border border-dashed border-sky-300/80 animate-spin" />
              <Orbit className="h-8 w-8 text-sky-500" />
            </div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.34em] text-slate-400">Adaptic 360 Engine</div>
            <div className="min-h-[52px] text-center text-[1.05rem] font-semibold leading-tight text-slate-900">
              {BOOT_MESSAGES[bootStep]}
            </div>
            <div className="mt-2 text-center text-sm text-slate-500">
              Preparando la vista inicial del recorrido para que el ingreso se sienta más fluido.
            </div>
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#38bdf8,#22c55e)] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(10, bootProgress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {!isBooting && isLoadingScene && (
        <div className="absolute inset-x-0 top-4 z-40 flex justify-center">
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/88 px-3 py-2 text-sm text-slate-700 shadow-lg backdrop-blur">
            <LoaderCircle className="h-4 w-4 animate-spin text-sky-500" />
            Abriendo siguiente escena...
          </div>
        </div>
      )}

      {mediaOverlay && (
        <PublicMediaOverlay
          media={mediaOverlay}
          onClose={() => setMediaOverlay(null)}
          onOpenUrl={openExternalAction}
        />
      )}

      {!isBooting && mediaOverlay?.kind === "image" && !mediaOverlay.src && (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-[80] flex justify-center px-4">
          <div className="flex max-w-lg items-center gap-2 rounded-full border border-amber-300/55 bg-white/95 px-4 py-2 text-sm text-slate-700 shadow-lg backdrop-blur">
            <ImageIcon className="h-4 w-4 text-amber-500" />
            La acciÃ³n de imagen no tiene una URL vÃ¡lida configurada.
          </div>
        </div>
      )}

      {/* Scene navigation bar */}
      {!isBooting && showNavBar && (
        <div className="absolute inset-x-0 bottom-0 z-30">
          <div className="flex items-end justify-center gap-2 overflow-x-auto bg-gradient-to-t from-black/70 to-transparent px-4 pb-4 pt-8 no-scrollbar">
            {panoramaScenes.map((scene) => {
              const isActive = scene.id === displayedSceneId;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => void requestSceneChange(scene.id)}
                  className={`group relative flex-shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-200 ${
                    isActive
                      ? "border-sky-400 shadow-[0_0_0_3px_rgba(56,189,248,0.35)] scale-105"
                      : "border-white/25 hover:border-white/70 hover:scale-105"
                  }`}
                  style={{ width: 80, height: 52 }}
                  title={scene.name}
                >
                  {scene.thumbnailUrl ? (
                    <img
                      src={scene.thumbnailUrl}
                      alt={scene.name}
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  ) : (
                    <div className="h-full w-full bg-slate-800" />
                  )}
                  <div className={`absolute inset-0 bg-gradient-to-t from-black/70 to-transparent ${isActive ? "opacity-80" : "opacity-60 group-hover:opacity-40"} transition-opacity`} />
                  <p className="absolute inset-x-0 bottom-1 truncate px-1.5 text-center text-[10px] font-medium leading-tight text-white drop-shadow">
                    {scene.name}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
