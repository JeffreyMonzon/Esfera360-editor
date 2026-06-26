import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardPaste, Copy, Eye, Link2, MapPin, Maximize, Minimize, Pencil, Plus, Redo2, RotateCcw, Route, Save, Trash2, Type, Undo2 } from "lucide-react";
import { FloorPlanMarkerLayer } from "@/components/viewer/floor-plan-marker-layer";
import { PolygonLayer } from "@/components/viewer/polygon-layer";
import { PanoramaOverlayLayer } from "@/components/viewer/panorama-overlay-layer";
import { useActiveScene, useActiveSceneFloorPlanMarkers, useActiveSceneHotspots, useActiveScenePolygons, useEditorStore } from "@/store/editor-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { PointHotspot } from "@/types/domain";
import { yawPitchToNormalized, type PanoramaViewState } from "@/lib/panorama";

const DEBUG_EDITOR_LOOP = true;

function debugSceneViewer(label: string, payload?: Record<string, unknown>) {
  if (!DEBUG_EDITOR_LOOP) return;
  console.count(`[SceneViewer] ${label}`);
  if (payload) {
    console.debug(`[SceneViewer] ${label}`, payload);
  }
}

export function SceneViewer() {
  debugSceneViewer("render");
  const viewerWrapRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoramaFrameRef = useRef<HTMLDivElement | null>(null);
  const aerialFrameRef = useRef<HTMLDivElement | null>(null);
  const pannellumViewerRef = useRef<PannellumViewer | null>(null);
  const editorModeRef = useRef<"edit" | "preview">("edit");
  const toolModeRef = useRef<"select" | "polygon" | "polyline" | "hotspot" | "text" | "marker">("select");
  const persistedPanoramaCameraRef = useRef<{ yaw: number; pitch: number; fov: number } | null>(null);
  const prevSceneRef = useRef<{ id: string; thumbnailUrl: string } | null>(null);
  const coverFadeTimerRef = useRef<number | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverFading, setCoverFading] = useState(false);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    startLon: 0,
    startLat: 0,
    startPanX: 0,
    startPanY: 0,
    lon: 0,
    lat: 0,
  });
  const pointerRef = useRef({ x: 0, y: 0, inside: false });
  const [aerialSize, setAerialSize] = useState({ width: 0, height: 0 });
  const [aerialView, setAerialView] = useState({ panX: 0, panY: 0, fov: 75 });

  const activeScene = useActiveScene();
  const polygonIds = useActiveScenePolygons();
  const hotspotIds = useActiveSceneHotspots();
  const floorPlanMarkerIds = useActiveSceneFloorPlanMarkers();
  const polygonMap = useEditorStore((state) => state.polygons);
  const hotspotMap = useEditorStore((state) => state.hotspots);
  const floorPlanMarkerMap = useEditorStore((state) => state.floorPlanMarkers);
  const polygons = useMemo(
    () => polygonIds.map((id) => polygonMap[id]).filter(Boolean),
    [polygonIds, polygonMap]
  );
  const hotspots = useMemo(
    () => hotspotIds.map((id) => hotspotMap[id]).filter(Boolean),
    [hotspotIds, hotspotMap]
  );
  const floorPlanMarkers = useMemo(
    () => floorPlanMarkerIds.map((id) => floorPlanMarkerMap[id]).filter(Boolean),
    [floorPlanMarkerIds, floorPlanMarkerMap]
  );
  const selection = useEditorStore((state) => state.selection);
  const editorMode = useEditorStore((state) => state.editorMode);
  const activeTab = useEditorStore((state) => state.activeTab);
  const toolMode = useEditorStore((state) => state.toolMode);
  const draftPolygon = useEditorStore((state) => state.draftPolygon);
  const clipboardItem = useEditorStore((state) => state.clipboardItem);
  const setEditorMode = useEditorStore((state) => state.setEditorMode);
  const setToolMode = useEditorStore((state) => state.setToolMode);
  const startPolygonDraft = useEditorStore((state) => state.startPolygonDraft);
  const closePolygonDraft = useEditorStore((state) => state.closePolygonDraft);
  const cancelPolygonDraft = useEditorStore((state) => state.cancelPolygonDraft);
  const cancelHotspotPlacement = useEditorStore((state) => state.cancelHotspotPlacement);
  const cancelTextPlacement = useEditorStore((state) => state.cancelTextPlacement);
  const startTextPlacement = useEditorStore((state) => state.startTextPlacement);
  const placePendingHotspot = useEditorStore((state) => state.placePendingHotspot);
  const placePendingText = useEditorStore((state) => state.placePendingText);
  const addDraftPolygonPoint = useEditorStore((state) => state.addDraftPolygonPoint);
  const selectPolygon = useEditorStore((state) => state.selectPolygon);
  const selectHotspot = useEditorStore((state) => state.selectHotspot);
  const selectScene = useEditorStore((state) => state.selectScene);
  const updatePolygonVertex = useEditorStore((state) => state.updatePolygonVertex);
  const movePolygon = useEditorStore((state) => state.movePolygon);
  const moveHotspot = useEditorStore((state) => state.moveHotspot);
  const addFloorPlanMarker = useEditorStore((state) => state.addFloorPlanMarker);
  const selectFloorPlanMarker = useEditorStore((state) => state.selectFloorPlanMarker);
  const moveFloorPlanMarker = useEditorStore((state) => state.moveFloorPlanMarker);
  const startHotspotPlacement = useEditorStore((state) => state.startHotspotPlacement);
  const copySelected = useEditorStore((state) => state.copySelected);
  const pasteClipboard = useEditorStore((state) => state.pasteClipboard);
  const duplicateSelected = useEditorStore((state) => state.duplicateSelected);
  const deleteSelected = useEditorStore((state) => state.deleteSelected);
  const checkpointHistory = useEditorStore((state) => state.checkpointHistory);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const setSceneCamera = useEditorStore((state) => state.setSceneCamera);
  const scenes = useEditorStore((state) => state.scenes);
  const connections = useEditorStore((state) => state.connections);
  const project = useEditorStore((state) => state.project);
  const localAssetsReady = useEditorStore((state) => state.localAssetsReady);
  const [isFullscreen, setIsFullscreen] = useState(false);

  debugSceneViewer("render-state", {
    activeSceneId: activeScene?.id ?? null,
    activeSceneType: activeScene?.type ?? null,
    selectionType: selection.type,
    selectionId: selection.id,
    toolMode,
    editorMode,
    localAssetsReady,
    floorPlanMarkerCount: floorPlanMarkers.length,
  });

  // Preload all scene images into browser cache for instant transitions
  useEffect(() => {
    debugSceneViewer("effect:preload-scenes", {
      sceneCount: Object.keys(scenes).length,
    });
    Object.values(scenes).forEach((scene) => {
      if (scene.imageUrl && !scene.imageUrl.startsWith("blob:")) {
        const img = new Image();
        img.decoding = "async";
        img.loading = "eager";
        img.src = scene.imageUrl;
      }
    });
  }, [scenes]);

  const aerialScale = useMemo(() => {
    const safeFov = aerialView.fov || 75;
    return Math.max(0.65, Math.min(2.6, 75 / safeFov));
  }, [aerialView.fov]);

  const aerialLayout = useMemo(() => {
    if (!activeScene || activeScene.type !== "aerialImage" || !aerialSize.width || !aerialSize.height) {
      return { width: 0, height: 0, left: 0, top: 0 };
    }

    const imageAspect = activeScene.width / activeScene.height || 1;
    let width = aerialSize.width;
    let height = width / imageAspect;

    if (height > aerialSize.height) {
      height = aerialSize.height;
      width = height * imageAspect;
    }

    return {
      width,
      height,
      left: (aerialSize.width - width) / 2,
      top: (aerialSize.height - height) / 2,
    };
  }, [activeScene, aerialSize.height, aerialSize.width]);

  const selectedPolygonId = selection.type === "polygon" ? selection.id : null;
  const selectedHotspotId = selection.type === "hotspot" ? selection.id : null;
  const selectedFloorPlanMarkerId = selection.type === "floorPlanMarker" ? selection.id : null;
  const draftPoints = draftPolygon && draftPolygon.sceneId === activeScene?.id ? draftPolygon.points : [];
  const canFinishDraft = toolMode === "polyline" ? draftPoints.length >= 2 : draftPoints.length >= 3;
  const isPanoramaScene = activeScene?.type === "panorama360";

  const onAddFloorPlanMarker = useCallback(
    (point: { x: number; y: number }) => {
      if (!activeScene || activeScene.type !== "aerialImage") return;
      addFloorPlanMarker(activeScene.id, point);
    },
    [activeScene, addFloorPlanMarker]
  );

  const getPanoramaViewState = useCallback((): PanoramaViewState | null => {
    const viewer = pannellumViewerRef.current;
    const frame = panoramaFrameRef.current ?? containerRef.current;
    if (!viewer || !frame) return null;

    return {
      yaw: viewer.getYaw(),
      pitch: viewer.getPitch(),
      hfov: viewer.getHfov(),
      width: frame.clientWidth,
      height: frame.clientHeight,
      roll: 0,
    };
  }, []);

  useEffect(() => {
    debugSceneViewer("effect:sync-editor-mode-ref", {
      editorMode,
    });
    editorModeRef.current = editorMode;
  }, [editorMode]);

  useEffect(() => {
    debugSceneViewer("effect:sync-tool-mode-ref", {
      toolMode,
    });
    toolModeRef.current = toolMode;
  }, [toolMode]);

  const onHotspotClick = (hotspot: PointHotspot) => {
    if (toolMode === "hotspot") return;
    const targetSceneId = hotspot.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || "";

    if (!targetSceneId || !scenes[targetSceneId]) return;
    const destinationConnection = connections.find((connection) => connection.hotspotId === hotspot.id);
    selectScene(targetSceneId);
    if (destinationConnection?.destinationCamera) {
      setSceneCamera(targetSceneId, destinationConnection.destinationCamera);
    }
  };

  useEffect(() => {
    debugSceneViewer("effect:mount-panorama-viewer", {
      activeSceneId: activeScene?.id ?? null,
      activeSceneType: activeScene?.type ?? null,
      imageUrl: activeScene?.imageUrl ?? null,
      autoRotate: activeScene?.autoRotate ?? null,
      projectAutoRotate: project.autoRotate ?? null,
    });
    if (!containerRef.current || !activeScene || activeScene.type !== "panorama360") return;
    if (!window.pannellum) return;

    const container = containerRef.current;

    // Show previous scene thumbnail as crossfade cover during load
    const prev = prevSceneRef.current;
    if (prev && prev.id !== activeScene.id && prev.thumbnailUrl) {
      if (coverFadeTimerRef.current) clearTimeout(coverFadeTimerRef.current);
      setCoverUrl(prev.thumbnailUrl);
      setCoverFading(false);
    }
    prevSceneRef.current = { id: activeScene.id, thumbnailUrl: activeScene.thumbnailUrl };

    persistedPanoramaCameraRef.current = {
      yaw: activeScene.camera.yaw,
      pitch: activeScene.camera.pitch,
      fov: activeScene.camera.fov,
    };

    const syncCamera = (persist = false) => {
      const viewer = pannellumViewerRef.current;
      if (!viewer) return;
      const nextYaw = viewer.getYaw();
      const nextPitch = viewer.getPitch();
      const nextFov = viewer.getHfov();
      const width = panoramaFrameRef.current?.clientWidth || container.clientWidth;
      const height = panoramaFrameRef.current?.clientHeight || container.clientHeight;
      const nextViewState = {
        yaw: nextYaw,
        pitch: nextPitch,
        hfov: nextFov,
        width,
        height,
      };

      const currentView = getPanoramaViewState();
      const movedEnoughToPersist =
        !currentView ||
        Math.abs(currentView.yaw - nextViewState.yaw) > 0.01 ||
        Math.abs(currentView.pitch - nextViewState.pitch) > 0.01 ||
        Math.abs(currentView.hfov - nextViewState.hfov) > 0.01 ||
        currentView.width !== nextViewState.width ||
        currentView.height !== nextViewState.height;

      if (!persist) return;

      if (!movedEnoughToPersist) return;

      const persistedCamera = persistedPanoramaCameraRef.current;
      if (
        persistedCamera &&
        Math.abs(persistedCamera.yaw - nextYaw) < 0.01 &&
        Math.abs(persistedCamera.pitch - nextPitch) < 0.01 &&
        Math.abs(persistedCamera.fov - nextFov) < 0.01
      ) {
        return;
      }

      persistedPanoramaCameraRef.current = {
        yaw: nextYaw,
        pitch: nextPitch,
        fov: nextFov,
      };

      setSceneCamera(activeScene.id, {
        yaw: nextYaw,
        pitch: nextPitch,
        fov: nextFov,
      });
    };

    const effectiveAutoRotate = activeScene.autoRotate !== undefined
      ? (activeScene.autoRotate ?? 0)
      : (project.autoRotate ?? 0);

    const viewer = window.pannellum.viewer(container, {
      type: "equirectangular",
      panorama: activeScene.imageUrl,
      preview: activeScene.thumbnailUrl || undefined,
      autoLoad: true,
      showControls: false,
      compass: false,
      draggable: true,
      mouseZoom: true,
      keyboardZoom: false,
      pitch: activeScene.camera.pitch,
      yaw: activeScene.camera.yaw,
      hfov: activeScene.camera.fov,
      minHfov: 45,
      maxHfov: 115,
      sceneFadeDuration: 0,
      autoRotate: effectiveAutoRotate || undefined,
      autoRotateInactivityDelay: effectiveAutoRotate ? 3000 : undefined,
    });

    pannellumViewerRef.current = viewer;
    viewer.on("load", () => {
      syncCamera(true);
      // Fade out the crossfade cover
      setCoverFading(true);
      if (coverFadeTimerRef.current) clearTimeout(coverFadeTimerRef.current);
      coverFadeTimerRef.current = window.setTimeout(() => {
        setCoverUrl(null);
        setCoverFading(false);
      }, 450);
    });
    viewer.on("zoomchange", () => syncCamera(true));

    const viewerContainer = viewer.getContainer();
    const persistCurrentView = () => syncCamera(true);
    const clearSelectionOnBackgroundClick = () => {
      if (editorModeRef.current !== "edit" || toolModeRef.current !== "select") return;
      selectPolygon(null);
      selectHotspot(null);
    };
    const onResize = () => {
      (viewer as { resize?: () => void }).resize?.();
      persistCurrentView();
    };
    viewerContainer.addEventListener("click", clearSelectionOnBackgroundClick);
    viewerContainer.addEventListener("mouseup", persistCurrentView);
    viewerContainer.addEventListener("touchend", persistCurrentView);
    window.addEventListener("resize", onResize);

    return () => {
      viewerContainer.removeEventListener("click", clearSelectionOnBackgroundClick);
      viewerContainer.removeEventListener("mouseup", persistCurrentView);
      viewerContainer.removeEventListener("touchend", persistCurrentView);
      window.removeEventListener("resize", onResize);
      if (coverFadeTimerRef.current) clearTimeout(coverFadeTimerRef.current);
      try {
        viewer.destroy();
      } catch {
        // noop
      }
      if (pannellumViewerRef.current === viewer) {
        pannellumViewerRef.current = null;
      }
      persistedPanoramaCameraRef.current = null;
    };
  }, [activeScene?.id, activeScene?.imageUrl, activeScene?.type, activeScene?.autoRotate, project.autoRotate, getPanoramaViewState, selectHotspot, selectPolygon, setSceneCamera]);

  useEffect(() => {
    debugSceneViewer("effect:sync-aerial-view", {
      activeSceneId: activeScene?.id ?? null,
      activeSceneType: activeScene?.type ?? null,
      cameraPanX: activeScene?.camera.panX ?? null,
      cameraPanY: activeScene?.camera.panY ?? null,
      cameraFov: activeScene?.camera.fov ?? null,
      toolMode,
      editorMode,
      draftSceneId: draftPolygon?.sceneId ?? null,
      aerialWidth: aerialSize.width,
      aerialHeight: aerialSize.height,
    });
    if (!aerialFrameRef.current || !activeScene || activeScene.type !== "aerialImage") return;

    setAerialView({
      panX: activeScene.camera.panX || 0,
      panY: activeScene.camera.panY || 0,
      fov: activeScene.camera.fov || 75,
    });

    const updateSize = () => {
      const bounds = aerialFrameRef.current?.getBoundingClientRect();
      if (!bounds) return;
      setAerialSize({ width: bounds.width, height: bounds.height });
    };

    updateSize();
    window.addEventListener("resize", updateSize);

    let animation = 0;
    const loop = () => {
      if (
        editorMode === "edit" &&
        (toolMode === "polygon" || toolMode === "polyline") &&
        draftPolygon?.sceneId === activeScene.id &&
        pointerRef.current.inside
      ) {
        const width = aerialSize.width;
        const height = aerialSize.height;
        const edge = 56;
        const maxSpeed = 4;
        const edgeSpeed = (distance: number) => Math.max(0.35, ((edge - distance) / edge) * maxSpeed);

        setAerialView((current) => {
          let nextPanX = current.panX;
          let nextPanY = current.panY;

          if (pointerRef.current.x < edge) {
            nextPanX += edgeSpeed(pointerRef.current.x);
          } else if (pointerRef.current.x > width - edge) {
            nextPanX -= edgeSpeed(width - pointerRef.current.x);
          }

          if (pointerRef.current.y < edge) {
            nextPanY += edgeSpeed(pointerRef.current.y);
          } else if (pointerRef.current.y > height - edge) {
            nextPanY -= edgeSpeed(height - pointerRef.current.y);
          }

          if (nextPanX === current.panX && nextPanY === current.panY) return current;
          return { ...current, panX: nextPanX, panY: nextPanY };
        });
      }

      animation = window.requestAnimationFrame(loop);
    };

    animation = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(animation);
      window.removeEventListener("resize", updateSize);
    };
  }, [
    activeScene?.id,
    activeScene?.type,
    activeScene?.camera.panX,
    activeScene?.camera.panY,
    activeScene?.camera.fov,
    aerialSize.height,
    aerialSize.width,
    editorMode,
    toolMode,
    draftPolygon?.sceneId,
  ]);

  const persistAerialView = () => {
    if (!activeScene || activeScene.type !== "aerialImage") return;
    setSceneCamera(activeScene.id, {
      fov: aerialView.fov,
      panX: aerialView.panX,
      panY: aerialView.panY,
    });
  };

  const onAerialMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!activeScene || activeScene.type !== "aerialImage") return;
    if (event.button !== 0) return;
    if (editorMode === "edit" && (toolMode === "polygon" || selection.type === "polygon")) return;
    dragRef.current.active = true;
    dragRef.current.startX = event.clientX;
    dragRef.current.startY = event.clientY;
    dragRef.current.startPanX = aerialView.panX;
    dragRef.current.startPanY = aerialView.panY;
  };

  const onAerialMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const bounds = aerialFrameRef.current?.getBoundingClientRect();
    if (!bounds) return;
    pointerRef.current = {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      inside: event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom,
    };

    if (!dragRef.current.active) return;

    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    setAerialView((current) => ({
      ...current,
      panX: dragRef.current.startPanX + dx * 0.9,
      panY: dragRef.current.startPanY - dy * 0.9,
    }));
  };

  const onAerialMouseUp = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    persistAerialView();
  };

  const onAerialWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    setAerialView((current) => {
      const nextFov = Math.max(30, Math.min(100, current.fov + event.deltaY * 0.03));
      const next = { ...current, fov: nextFov };
      return next;
    });
  };

  const getAerialPointFromClient = (clientX: number, clientY: number) => {
    if (!aerialFrameRef.current || !aerialLayout.width || !aerialLayout.height) return null;
    const bounds = aerialFrameRef.current.getBoundingClientRect();
    const localX = clientX - bounds.left;
    const localY = clientY - bounds.top;
    const centeredX = localX - aerialLayout.left - aerialLayout.width / 2 - aerialView.panX;
    const centeredY = localY - aerialLayout.top - aerialLayout.height / 2 - aerialView.panY;
    const sourceX = centeredX / aerialScale + aerialLayout.width / 2;
    const sourceY = centeredY / aerialScale + aerialLayout.height / 2;

    return {
      x: Math.max(0, Math.min(1, sourceX / aerialLayout.width)),
      y: Math.max(0, Math.min(1, sourceY / aerialLayout.height)),
    };
  };

  useEffect(() => {
    debugSceneViewer("effect:fullscreen-listener");
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = async () => {
    const target = viewerWrapRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await target.requestFullscreen?.();
  };

  const getPanoramaPointFromClient = (clientX: number, clientY: number) => {
    const viewer = pannellumViewerRef.current;
    if (!viewer) return null;
    const fakeEvent = { clientX, clientY } as MouseEvent;
    const coords = viewer.mouseEventToCoords(fakeEvent);
    if (!coords) return null;
    return {
      point: yawPitchToNormalized(coords[1], coords[0]),
      yaw: coords[1],
      pitch: coords[0],
    };
  };

  if (!activeScene) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white/92 text-slate-500 shadow-[0_18px_40px_rgba(148,163,184,0.14)]">
        Carga una escena para empezar.
      </div>
    );
  }

  if (activeScene.localAssetId && !localAssetsReady) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white/92 text-slate-500 shadow-[0_18px_40px_rgba(148,163,184,0.14)]">
        Restaurando escena local...
      </div>
    );
  }

  return (
    <div
      ref={viewerWrapRef}
      className="relative h-full min-h-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(148,163,184,0.16)]"
      data-viewer-wrap
    >
      <div className="absolute inset-x-0 top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white/92 px-3 py-2 backdrop-blur">
        <div className="flex min-w-0 shrink-0 items-center gap-2 pr-1">
          <span className="max-w-44 truncate text-sm font-semibold text-slate-800">{activeScene.name}</span>
          <Badge variant={editorMode === "edit" ? "success" : "muted"}>
            {editorMode === "edit" ? "Editor" : "Preview"}
          </Badge>
        </div>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="overflow-x-auto overflow-y-hidden pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex w-max items-center gap-2 pr-1">
              <Button
                size="sm"
                variant={editorMode === "edit" ? "default" : "secondary"}
                onClick={() => setEditorMode("edit")}
                title="Editar"
                aria-label="Editar"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant={editorMode === "preview" ? "default" : "secondary"}
                onClick={() => setEditorMode("preview")}
                title="Preview"
                aria-label="Preview"
              >
                <Eye className="h-4 w-4" />
              </Button>
              {editorMode === "edit" && (
                <>
                  {isPanoramaScene && (
                  <Button
                    size="sm"
                    variant={toolMode === "polygon" ? "default" : "secondary"}
                    onClick={() => {
                      startPolygonDraft({ shape: "polygon" });
                    }}
                    title="Polígono"
                    aria-label="Polígono"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                  )}
                  {isPanoramaScene && (
                    <>
                      <Button
                        size="sm"
                        variant={toolMode === "polyline" ? "default" : "secondary"}
                        onClick={() => {
                          startPolygonDraft({ shape: "polyline", space: "panorama" });
                        }}
                        title="Línea"
                        aria-label="Línea"
                      >
                        <Route className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant={toolMode === "hotspot" ? "default" : "secondary"}
                        onClick={() => {
                          startHotspotPlacement({
                            name: "Nuevo hotspot",
                            tooltip: "",
                            icon: "arrow-up",
                            color: "#ffffff",
                            borderColor: "#ffffff",
                            backgroundColor: "#0f172a",
                            size: 46,
                          });
                        }}
                        title="Enlace"
                        aria-label="Enlace"
                      >
                        <Link2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant={toolMode === "text" ? "default" : "secondary"}
                        onClick={() =>
                          startTextPlacement({
                            text: "Nuevo texto",
                            color: "#ffffff",
                            backgroundColor: "#0f172a",
                            fontSize: 20,
                            fontFamily: "Inter",
                            fontWeight: 700,
                          })
                        }
                        title="Texto"
                        aria-label="Texto"
                      >
                        <Type className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  {!isPanoramaScene && (
                    <Button
                      size="sm"
                      variant={toolMode === "marker" ? "default" : "secondary"}
                      onClick={() => setToolMode("marker")}
                      title="Agregar marcador"
                      aria-label="Agregar marcador"
                    >
                      <MapPin className="h-4 w-4" />
                    </Button>
                  )}
                  {isPanoramaScene && canFinishDraft && (
                    <Button size="sm" variant="default" onClick={closePolygonDraft} title="Finalizar" aria-label="Finalizar">
                      <Check className="h-4 w-4" />
                    </Button>
                  )}
                  {(toolMode === "marker" || (isPanoramaScene && (toolMode === "polygon" || toolMode === "polyline" || toolMode === "hotspot" || toolMode === "text"))) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        cancelPolygonDraft();
                        cancelHotspotPlacement();
                        cancelTextPlacement();
                      }}
                      title="Cancelar"
                      aria-label="Cancelar"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setToolMode("select")} title="Selección" aria-label="Selección">
                    <Save className="h-4 w-4" />
                  </Button>
                  {isPanoramaScene && (
                    <>
                      <Button size="sm" variant="secondary" onClick={undo} title="Deshacer" aria-label="Deshacer">
                        <Undo2 className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={redo} title="Rehacer" aria-label="Rehacer">
                        <Redo2 className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={copySelected} disabled={!selection.id} title="Copiar" aria-label="Copiar">
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={pasteClipboard} disabled={!clipboardItem} title="Pegar" aria-label="Pegar">
                        <ClipboardPaste className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={duplicateSelected} disabled={!selection.id} title="Duplicar" aria-label="Duplicar">
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={deleteSelected} disabled={!selection.id} title="Eliminar" aria-label="Eliminar">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </>
              )}
              <Button size="sm" variant="secondary" onClick={toggleFullscreen} title="Pantalla completa" aria-label="Pantalla completa">
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {activeScene.type === "panorama360" ? (
        // Keep panorama on its own keyed branch so React fully unmounts it
        // before rendering the aerial DOM that Pannellum must not touch.
        <div key="panorama-view" ref={panoramaFrameRef} className="absolute inset-0 overflow-hidden">
          <div ref={containerRef} className="absolute inset-0" />
          {coverUrl && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                backgroundImage: `url("${coverUrl}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: "blur(14px) brightness(0.55)",
                transform: "scale(1.06)",
                opacity: coverFading ? 0 : 1,
                transition: "opacity 420ms ease-out",
              }}
            />
          )}
        </div>
      ) : (
        <div
          key="aerial-view"
          ref={aerialFrameRef}
          className="absolute inset-0 overflow-hidden"
          onMouseDown={onAerialMouseDown}
          onMouseMove={onAerialMouseMove}
          onMouseUp={onAerialMouseUp}
          onMouseLeave={() => {
            pointerRef.current.inside = false;
            onAerialMouseUp();
          }}
          onWheel={onAerialWheel}
        >
          <div
            className="absolute"
            style={{
              width: aerialLayout.width,
              height: aerialLayout.height,
              left: aerialLayout.left,
              top: aerialLayout.top,
              transform: `translate(${aerialView.panX}px, ${aerialView.panY}px) scale(${aerialScale})`,
              transformOrigin: "center center",
              willChange: "transform",
            }}
          >
            <img
              src={activeScene.imageUrl}
              alt={activeScene.name}
              className="h-full w-full select-none rounded-xl object-cover"
              draggable={false}
            />
            <PolygonLayer
              polygons={polygons.filter((polygon) => (polygon.space || "aerial") !== "panorama")}
              selectedPolygonId={selectedPolygonId}
              draftPoints={draftPoints}
              editorMode={editorMode}
              toolMode="select"
              interactive={false}
              onAddDraftPoint={addDraftPolygonPoint}
              onSelectPolygon={selectPolygon}
              onUpdateVertex={updatePolygonVertex}
              onMovePolygon={movePolygon}
              onCheckpointHistory={checkpointHistory}
              getPointFromClient={getAerialPointFromClient}
            />
            <FloorPlanMarkerLayer
              markers={floorPlanMarkers}
              selectedMarkerId={selectedFloorPlanMarkerId}
              editorMode={editorMode}
              toolMode={toolMode === "marker" ? "marker" : "select"}
              getPointFromClient={getAerialPointFromClient}
              onAddMarker={onAddFloorPlanMarker}
              onSelectMarker={selectFloorPlanMarker}
              onMoveMarker={moveFloorPlanMarker}
              onCheckpointHistory={checkpointHistory}
            />
          </div>
        </div>
      )}

      {activeScene.type === "panorama360" && (
        <PanoramaOverlayLayer
          getViewState={getPanoramaViewState}
          polygons={polygons}
          hotspots={hotspots}
          selectedPolygonId={selectedPolygonId}
          selectedHotspotId={selectedHotspotId}
          draftPoints={draftPoints}
          editorMode={editorMode}
          toolMode={toolMode === "marker" ? "select" : toolMode}
          getPointFromClient={getPanoramaPointFromClient}
          onAddDraftPoint={addDraftPolygonPoint}
          onSelectPolygon={selectPolygon}
          onSelectHotspot={selectHotspot}
          onUpdateVertex={updatePolygonVertex}
          onMovePolygon={movePolygon}
          onMoveHotspot={moveHotspot}
          onCheckpointHistory={checkpointHistory}
          onActivateHotspot={onHotspotClick}
          onActivatePolygon={() => {}}
          onPlacePendingHotspot={(coords) =>
            placePendingHotspot(activeScene.id, {
              yaw: coords.yaw,
              pitch: coords.pitch,
            })
          }
          onPlacePendingText={(coords) =>
            placePendingText(activeScene.id, {
              yaw: coords.yaw,
              pitch: coords.pitch,
            })
          }
          onFinishDraft={closePolygonDraft}
        />
      )}

      {activeScene.type === "panorama360" && editorMode === "edit" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center px-4">
          <div className="rounded-full border border-slate-200 bg-white/94 px-4 py-2 text-xs text-slate-600 shadow-[0_14px_28px_rgba(148,163,184,0.18)] backdrop-blur">
            {toolMode === "hotspot" &&
              "Modo enlace: haz click en cualquier punto del 360 para crearlo y luego arrástralo donde quieras."}
            {toolMode === "text" &&
              "Modo texto: haz click en el 360 para ponerlo y luego arrástralo para afinar su lugar."}
            {toolMode === "polygon" &&
              "Modo polígono: haz click para ir poniendo puntos. La figura ya se previsualiza antes del siguiente click."}
            {toolMode === "polyline" &&
              "Modo línea: haz click para poner puntos. La línea se estira en vivo mientras mueves el mouse."}
            {toolMode === "select" &&
              (activeTab === "hotspots"
                ? "Hotspots: selecciona uno para editarlo, copiarlo, duplicarlo o eliminarlo."
                : "Modo selección: arrastra el 360 para girar. Selecciona figuras o hotspots para editarlos.")}
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 right-3 z-40">
        <Button
          size="sm"
          variant="secondary"
          className="pointer-events-auto border border-slate-200 bg-white/94 text-slate-700 shadow-[0_14px_28px_rgba(148,163,184,0.18)] backdrop-blur-xl"
          onClick={toggleFullscreen}
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          Full View
        </Button>
      </div>

    </div>
  );
}
