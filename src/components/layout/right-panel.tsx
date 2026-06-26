import { useEffect, useMemo, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { Copy, Eye, EyeOff, Lock, LockOpen, Trash2, X, Layers, Zap } from "lucide-react";
import { useActiveScene, useActiveSceneHotspots, useActiveScenePolygons, useEditorStore } from "@/store/editor-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { ActionConfig, FloorPlanMarker, Hotspot, LotStatus, PointHotspot, PolygonHotspot } from "@/types/domain";
import { LayerPanel } from "@/components/editor/layer-panel";
import { ActionBuilder } from "@/components/editor/action-builder";
import { ModalManager } from "@/components/editor/modal-editor";
import { uid } from "@/lib/utils";

const DEBUG_EDITOR_LOOP = true;

function debugRightPanel(label: string, payload?: Record<string, unknown>) {
  if (!DEBUG_EDITOR_LOOP) return;
  console.count(`[RightPanel] ${label}`);
  if (payload) {
    console.debug(`[RightPanel] ${label}`, payload);
  }
}

function SliderInput({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>
        <span className="text-[11px] text-slate-400">{value}</span>
      </div>
      <input
        type="range"
        min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-sky-500"
      />
    </div>
  );
}

type PolygonFormValues = {
  name: string;
  lotId: string;
  pathMode: "straight" | "curved";
  targetSceneId: string;
  strokeColor: string;
  fillColor: string;
  opacity: number;
  strokeWidth: number;
  glowOpacity: number;
  status: LotStatus;
  tooltip: string;
};

type LinkFormValues = {
  name: string;
  tooltip: string;
  icon: string;
  color: string;
  borderColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
  size: number;
  opacity: number;
  glow: number;
  glowColor: string;
};

type TextPlacementFormValues = {
  text: string;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  opacity: number;
  glow: number;
};

type PointHotspotFormValues = {
  name: string;
  tooltip: string;
  targetSceneId: string;
  icon: string;
  color: string;
  borderColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
  size: number;
  opacity: number;
  glow: number;
  glowColor: string;
  targetYaw: number;
  targetPitch: number;
  targetFov: number;
};

type TextHotspotFormValues = {
  name: string;
  text: string;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  opacity: number;
  glow: number;
};

type FloorPlanMarkerFormValues = {
  label: string;
  targetSceneId: string;
  icon: string;
};

const statusOptions: LotStatus[] = ["disponible", "separado", "vendido", "bloqueado", "promocion"];
const fontFamilyOptions = ["Inter", "Poppins", "Montserrat", "Lora", "DM Sans", "Playfair Display"];
const hotspotIconOptions = [
  { value: "arrow-up", label: "Flecha arriba" },
  { value: "arrow-right", label: "Flecha derecha" },
  { value: "arrow-left", label: "Flecha izquierda" },
  { value: "arrow-down", label: "Flecha abajo" },
  { value: "link", label: "Enlace" },
  { value: "info", label: "Info" },
  { value: "audio", label: "Audio" },
  { value: "play", label: "Video" },
  { value: "door", label: "Puerta" },
  { value: "dot", label: "Punto" },
];

function toFiniteNumberOrNull(value: unknown) {
  const numericValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function hasOnlyFiniteNumbers(values: Array<unknown>) {
  return values.every((value) => toFiniteNumberOrNull(value) !== null);
}

function safeColor(value: string | undefined, fallback: string) {
  if (!value) return fallback;
  if (value === "transparent") return "transparent";
  if (value.startsWith("#") || value.startsWith("rgb(") || value.startsWith("rgba(")) return value;
  return fallback;
}

function syncOpenSceneAction(
  actions: ActionConfig[],
  targetScene: { id: string; name: string } | null
): ActionConfig[] {
  const nextActions = [...actions];
  const openSceneIndex = nextActions.findIndex((action) => action.type === "openScene");

  if (!targetScene) {
    if (openSceneIndex === -1) return nextActions;

    const currentAction = nextActions[openSceneIndex];
    nextActions[openSceneIndex] = {
      ...currentAction,
      targetSceneId: "",
      label: currentAction.label || "Ir a escena",
    };
    return nextActions;
  }

  if (openSceneIndex === -1) {
    return [
      {
        id: uid("action"),
        type: "openScene" as const,
        enabled: true,
        label: `Abrir ${targetScene.name}`,
        targetSceneId: targetScene.id,
      },
      ...nextActions,
    ];
  }

  const currentAction = nextActions[openSceneIndex];
  nextActions[openSceneIndex] = {
    ...currentAction,
    enabled: true,
    targetSceneId: targetScene.id,
    label: currentAction.label || `Abrir ${targetScene.name}`,
  };

  return nextActions;
}

function updateExistingOpenSceneAction(
  actions: ActionConfig[],
  targetScene: { id: string; name: string } | null
): ActionConfig[] {
  const openSceneIndex = actions.findIndex((action) => action.type === "openScene");
  if (openSceneIndex === -1) return actions;

  const nextActions = [...actions];
  const currentAction = nextActions[openSceneIndex];
  nextActions[openSceneIndex] = {
    ...currentAction,
    targetSceneId: targetScene?.id || "",
    label: currentAction.label || (targetScene ? `Abrir ${targetScene.name}` : "Ir a escena"),
  };
  return nextActions;
}

export function RightPanel({ onHide }: { onHide?: () => void }) {
  debugRightPanel("render");
  const lastHydratedPolygonIdRef = useRef<string | null>(null);
  const lastHydratedPointHotspotIdRef = useRef<string | null>(null);
  const lastHydratedTextHotspotIdRef = useRef<string | null>(null);
  const lastHydratedFloorPlanMarkerIdRef = useRef<string | null>(null);
  const floorPlanMarkerEmptyHydratedRef = useRef(false);
  const polygonLiveHistoryRef = useRef<string | null>(null);
  const pointHotspotLiveHistoryRef = useRef<string | null>(null);
  const textHotspotLiveHistoryRef = useRef<string | null>(null);
  const activeScene = useActiveScene();
  const polygonIds = useActiveScenePolygons();
  const hotspotIds = useActiveSceneHotspots();
  const selection = useEditorStore((state) => state.selection);
  const scenes = useEditorStore((state) => state.scenes);
  const polygonsMap = useEditorStore((state) => state.polygons);
  const hotspotsMap = useEditorStore((state) => state.hotspots);
  const floorPlanMarkersMap = useEditorStore((state) => state.floorPlanMarkers);
  const selectPolygon = useEditorStore((state) => state.selectPolygon);
  const selectHotspot = useEditorStore((state) => state.selectHotspot);
  const selectFloorPlanMarker = useEditorStore((state) => state.selectFloorPlanMarker);
  const updatePolygon = useEditorStore((state) => state.updatePolygon);
  const duplicatePolygon = useEditorStore((state) => state.duplicatePolygon);
  const deletePolygon = useEditorStore((state) => state.deletePolygon);
  const startHotspotPlacement = useEditorStore((state) => state.startHotspotPlacement);
  const cancelHotspotPlacement = useEditorStore((state) => state.cancelHotspotPlacement);
  const startTextPlacement = useEditorStore((state) => state.startTextPlacement);
  const cancelTextPlacement = useEditorStore((state) => state.cancelTextPlacement);
  const updateHotspot = useEditorStore((state) => state.updateHotspot);
  const setHotspotDestinationCamera = useEditorStore((state) => state.setHotspotDestinationCamera);
  const createLinearTourTemplate = useEditorStore((state) => state.createLinearTourTemplate);
  const removeHotspot = useEditorStore((state) => state.removeHotspot);
  const updateFloorPlanMarker = useEditorStore((state) => state.updateFloorPlanMarker);
  const removeFloorPlanMarker = useEditorStore((state) => state.removeFloorPlanMarker);
  const checkpointHistory = useEditorStore((state) => state.checkpointHistory);
  const toolMode = useEditorStore((state) => state.toolMode);
  const connections = useEditorStore((state) => state.connections);

  const selectedPolygon = useMemo(() => {
    if (selection.type !== "polygon" || !selection.id) return null;
    return polygonIds.map((id) => polygonsMap[id]).find((polygon) => polygon?.id === selection.id) || null;
  }, [polygonIds, polygonsMap, selection.id, selection.type]);

  const polygons = useMemo(() => polygonIds.map((id) => polygonsMap[id]).filter(Boolean), [polygonIds, polygonsMap]);
  const hotspots = useMemo(() => hotspotIds.map((id) => hotspotsMap[id]).filter(Boolean), [hotspotIds, hotspotsMap]);

  const selectedHotspot = useMemo(() => {
    if (selection.type !== "hotspot" || !selection.id) return null;
    return hotspots.find((hotspot) => hotspot.id === selection.id) || null;
  }, [hotspots, selection.id, selection.type]);
  const selectedFloorPlanMarker = useMemo(() => {
    if (selection.type !== "floorPlanMarker" || !selection.id) return null;
    return floorPlanMarkersMap[selection.id] ?? null;
  }, [floorPlanMarkersMap, selection.id, selection.type]);

  const selectedHotspotConnection = useMemo(() => {
    if (!selectedHotspot || selectedHotspot.type !== "point") return null;
    return connections.find((connection) => connection.hotspotId === selectedHotspot.id) || null;
  }, [connections, selectedHotspot]);
  const selectedPointTargetSceneId = useMemo(() => {
    if (!selectedHotspot || selectedHotspot.type !== "point") return "";
    return selectedHotspot.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || "";
  }, [selectedHotspot]);
  const selectedPointTargetMissing = useMemo(() => {
    if (!selectedHotspot || selectedHotspot.type !== "point") return false;
    return (
      selectedHotspot.metadata?.navigationIssue === "missing-target" ||
      (!!selectedPointTargetSceneId && !scenes[selectedPointTargetSceneId])
    );
  }, [scenes, selectedHotspot, selectedPointTargetSceneId]);
  const selectedPointHasOpenSceneAction = useMemo(() => {
    if (!selectedHotspot || selectedHotspot.type !== "point") return false;
    return selectedHotspot.actionConfig.some((action) => action.type === "openScene");
  }, [selectedHotspot]);

  const project = useEditorStore((state) => state.project);
  const allScenes = useEditorStore((state) => state.scenes);
  const modals = useEditorStore((state) => state.modals);
  //const setProjectName = useEditorStore((state) => state.setProjectName);
  //const setActiveTab = useEditorStore((state) => state.setActiveTab);
  const updateScene = (patch: Partial<typeof activeScene>) => {
    if (!activeScene) return;
    debugRightPanel("action:updateScene", {
      activeSceneId: activeScene.id,
      patch,
    });
    useEditorStore.setState((state) => ({
      scenes: {
        ...state.scenes,
        [activeScene.id]: { ...state.scenes[activeScene.id], ...patch },
      },
    }));
  };
  const updateProject = (patch: Partial<typeof project>) => {
    debugRightPanel("action:updateProject", {
      patch,
    });
    useEditorStore.setState((state) => ({
      project: { ...state.project, ...patch },
    }));
  };

  const destinationOptions = useMemo(() => {
    if (!activeScene) return [];
    return Object.values(scenes).filter((scene) => scene.id !== activeScene.id);
  }, [activeScene, scenes]);
  const floorPlanDestinationOptions = useMemo(
    () => Object.values(scenes).filter((scene) => scene.type === "panorama360"),
    [scenes]
  );

  const { register, control, reset, handleSubmit, watch } = useForm<PolygonFormValues>({
    defaultValues: {
      name: "",
      lotId: "",
      pathMode: "straight",
      targetSceneId: "",
      strokeColor: "#ffffff",
      fillColor: "#38bdf8",
      opacity: 0.3,
      strokeWidth: 2,
      glowOpacity: 0,
      status: "disponible",
      tooltip: "",
    },
  });

  const {
    register: registerLink,
    handleSubmit: handleSubmitLink,
    reset: resetLink,
  } = useForm<LinkFormValues>({
    defaultValues: {
      name: "",
      tooltip: "",
      icon: "arrow-up",
      color: "#ffffff",
      borderColor: "#ffffff",
      backgroundColor: "#0f172a",
      backgroundOpacity: 0.72,
      size: 46,
      opacity: 1,
      glow: 0.22,
      glowColor: "#38bdf8",
    },
  });

  const {
    register: registerTextPlacement,
    handleSubmit: handleSubmitTextPlacement,
    setValue: setTextPlacementValue,
    watch: watchTextPlacement,
  } = useForm<TextPlacementFormValues>({
    defaultValues: {
      text: "Nuevo texto",
      color: "#ffffff",
      backgroundColor: "#0f172a",
      backgroundOpacity: 0.82,
      fontSize: 20,
      fontFamily: "Inter",
      fontWeight: 700,
      opacity: 1,
      glow: 0.12,
    },
  });

  const {
    register: registerPointHotspot,
    handleSubmit: handleSubmitPointHotspot,
    reset: resetPointHotspot,
    setValue: setPointHotspotValue,
    watch: watchPointHotspot,
  } = useForm<PointHotspotFormValues>({
    defaultValues: {
      name: "",
      tooltip: "",
      targetSceneId: "",
      icon: "arrow-up",
      color: "#ffffff",
      borderColor: "#ffffff",
      backgroundColor: "#0f172a",
      backgroundOpacity: 0.72,
      size: 46,
      opacity: 1,
      glow: 0.22,
      glowColor: "#38bdf8",
      targetYaw: 0,
      targetPitch: 0,
      targetFov: 75,
    },
  });

  const {
    register: registerTextHotspot,
    handleSubmit: handleSubmitTextHotspot,
    reset: resetTextHotspot,
    watch: watchTextHotspot,
  } = useForm<TextHotspotFormValues>({
    defaultValues: {
      name: "",
      text: "",
      color: "#ffffff",
      backgroundColor: "#0f172a",
      backgroundOpacity: 0.82,
      fontSize: 20,
      fontFamily: "Inter",
      fontWeight: 700,
      opacity: 1,
      glow: 0.12,
    },
  });
  const {
    register: registerFloorPlanMarker,
    reset: resetFloorPlanMarker,
    watch: watchFloorPlanMarker,
  } = useForm<FloorPlanMarkerFormValues>({
    defaultValues: {
      label: "",
      targetSceneId: "",
      icon: "pin",
    },
  });

  const currentStatus = watch("status");
  const watchedPolygonValues = watch();
  const watchedPointHotspotValues = watchPointHotspot();
  const watchedTextHotspotValues = watchTextHotspot();
  const watchedFloorPlanMarkerValues = watchFloorPlanMarker();

  useEffect(() => {
    debugRightPanel("effect:hydrate-polygon-form", {
      selectedPolygonId: selectedPolygon?.id ?? null,
    });
    if (!selectedPolygon) {
      lastHydratedPolygonIdRef.current = null;
      polygonLiveHistoryRef.current = null;
      reset({
        name: "",
        lotId: "",
        pathMode: "straight",
        targetSceneId: "",
        strokeColor: "#ffffff",
        fillColor: "#38bdf8",
        opacity: 0.3,
        strokeWidth: 2,
        glowOpacity: 0,
        status: "disponible",
        tooltip: "",
      });
      return;
    }

    if (lastHydratedPolygonIdRef.current === selectedPolygon.id) {
      return;
    }

    lastHydratedPolygonIdRef.current = selectedPolygon.id;
    reset({
      name: selectedPolygon.name,
      lotId: selectedPolygon.lotId || "",
      pathMode: (selectedPolygon.metadata?.pathMode as "straight" | "curved" | undefined) || "straight",
      targetSceneId:
        selectedPolygon.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId ||
        String(selectedPolygon.metadata?.targetSceneId || ""),
      strokeColor: selectedPolygon.style.strokeColor,
      fillColor: selectedPolygon.style.fillColor,
      opacity: selectedPolygon.style.opacity,
      strokeWidth: selectedPolygon.style.strokeWidth,
      glowOpacity: selectedPolygon.style.glowOpacity || 0,
      status: (selectedPolygon.metadata?.status as LotStatus) || "disponible",
      tooltip: selectedPolygon.tooltip || "",
    });
  }, [reset, selectedPolygon?.id]);

  useEffect(() => {
    debugRightPanel("effect:reset-polygon-live-history", {
      selectedPolygonId: selectedPolygon?.id ?? null,
    });
    polygonLiveHistoryRef.current = null;
  }, [selectedPolygon?.id]);

  useEffect(() => {
    debugRightPanel("effect:reset-link-form-when-no-destinations", {
      destinationCount: destinationOptions.length,
    });
    if (!destinationOptions.length) {
      resetLink({
        name: "",
        tooltip: "",
        icon: "arrow-up",
        color: "#ffffff",
        borderColor: "#ffffff",
        backgroundColor: "#0f172a",
        backgroundOpacity: 0.72,
        size: 46,
        opacity: 1,
        glow: 0.22,
        glowColor: "#38bdf8",
      });
    }
  }, [destinationOptions, resetLink]);

  const watchedPointTargetSceneId = watchPointHotspot("targetSceneId");
  useEffect(() => {
    debugRightPanel("effect:sync-point-target-camera-fields", {
      selectedHotspotId: selectedHotspot?.id ?? null,
      selectedHotspotType: selectedHotspot?.type ?? null,
      selectedPointHasOpenSceneAction,
      watchedPointTargetSceneId,
      connectionTargetSceneId: selectedHotspotConnection?.toSceneId ?? null,
    });
    if (!selectedHotspot || selectedHotspot.type !== "point" || !selectedPointHasOpenSceneAction) return;
    const targetScene = scenes[watchedPointTargetSceneId];
    if (!targetScene) return;
    if (selectedHotspotConnection?.toSceneId === targetScene.id) return;
    setPointHotspotValue("targetYaw", targetScene.camera.yaw);
    setPointHotspotValue("targetPitch", targetScene.camera.pitch);
    setPointHotspotValue("targetFov", targetScene.camera.fov);
  }, [scenes, selectedHotspot, selectedHotspotConnection?.toSceneId, selectedPointHasOpenSceneAction, setPointHotspotValue, watchedPointTargetSceneId]);

  useEffect(() => {
    debugRightPanel("effect:hydrate-hotspot-forms", {
      selectedHotspotId: selectedHotspot?.id ?? null,
      selectedHotspotType: selectedHotspot?.type ?? null,
      destinationCount: destinationOptions.length,
      connectionTargetSceneId: selectedHotspotConnection?.toSceneId ?? null,
    });
    if (!selectedHotspot) {
      lastHydratedPointHotspotIdRef.current = null;
      lastHydratedTextHotspotIdRef.current = null;
      pointHotspotLiveHistoryRef.current = null;
      textHotspotLiveHistoryRef.current = null;
      resetPointHotspot({
        name: "",
        tooltip: "",
        targetSceneId: "",
        icon: "arrow-up",
        color: "#ffffff",
        borderColor: "#ffffff",
        backgroundColor: "#0f172a",
        backgroundOpacity: 0.72,
        size: 46,
        opacity: 1,
        glow: 0.22,
        glowColor: "#38bdf8",
        targetYaw: 0,
        targetPitch: 0,
        targetFov: 75,
      });
      resetTextHotspot({
        name: "",
        text: "",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        backgroundOpacity: 0.82,
        fontSize: 20,
        fontFamily: "Inter",
        fontWeight: 700,
        opacity: 1,
        glow: 0.12,
      });
      return;
    }

    if (selectedHotspot.type === "point") {
      if (lastHydratedPointHotspotIdRef.current === selectedHotspot.id) {
        return;
      }

      lastHydratedPointHotspotIdRef.current = selectedHotspot.id;
      lastHydratedTextHotspotIdRef.current = null;
      const targetSceneId = selectedHotspot.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || "";
      const destinationCamera = selectedHotspotConnection?.destinationCamera || scenes[targetSceneId]?.camera;

      resetPointHotspot({
        name: selectedHotspot.name,
        tooltip: selectedHotspot.tooltip || "",
        targetSceneId,
        icon: selectedHotspot.icon || "arrow-up",
        color: selectedHotspot.color || "#ffffff",
        borderColor: safeColor(selectedHotspot.borderColor, "#ffffff"),
        backgroundColor: safeColor(selectedHotspot.backgroundColor, "#0f172a"),
        backgroundOpacity: selectedHotspot.backgroundOpacity ?? 0.72,
        size: selectedHotspot.size || 46,
        opacity: selectedHotspot.opacity ?? 1,
        glow: selectedHotspot.glow ?? 0.22,
        glowColor: safeColor(selectedHotspot.glowColor, "#38bdf8"),
        targetYaw: destinationCamera?.yaw ?? 0,
        targetPitch: destinationCamera?.pitch ?? 0,
        targetFov: destinationCamera?.fov ?? 75,
      });
    }

    if (selectedHotspot.type === "text") {
      if (lastHydratedTextHotspotIdRef.current === selectedHotspot.id) {
        return;
      }

      lastHydratedTextHotspotIdRef.current = selectedHotspot.id;
      lastHydratedPointHotspotIdRef.current = null;
      resetTextHotspot({
        name: selectedHotspot.name,
        text: selectedHotspot.text,
        color: selectedHotspot.color || "#ffffff",
        backgroundColor: safeColor(selectedHotspot.backgroundColor, "#0f172a"),
        backgroundOpacity: selectedHotspot.backgroundOpacity ?? 0.82,
        fontSize: selectedHotspot.fontSize || 20,
        fontFamily: selectedHotspot.fontFamily || "Inter",
        fontWeight: selectedHotspot.fontWeight || 700,
        opacity: selectedHotspot.opacity ?? 1,
        glow: selectedHotspot.glow ?? 0.12,
      });
    }
  }, [destinationOptions, resetPointHotspot, resetTextHotspot, scenes, selectedHotspot?.id, selectedHotspot?.type, selectedHotspotConnection]);

  useEffect(() => {
    debugRightPanel("effect:reset-hotspot-live-history", {
      selectedHotspotId: selectedHotspot?.id ?? null,
    });
    pointHotspotLiveHistoryRef.current = null;
    textHotspotLiveHistoryRef.current = null;
  }, [selectedHotspot?.id]);

  useEffect(() => {
    debugRightPanel("effect:hydrate-floor-plan-marker-form", {
      selectedFloorPlanMarkerId: selectedFloorPlanMarker?.id ?? null,
      emptyHydrated: floorPlanMarkerEmptyHydratedRef.current,
    });
    if (!selectedFloorPlanMarker) {
      if (floorPlanMarkerEmptyHydratedRef.current) {
        return;
      }

      lastHydratedFloorPlanMarkerIdRef.current = null;
      floorPlanMarkerEmptyHydratedRef.current = true;
      resetFloorPlanMarker({
        label: "",
        targetSceneId: "",
        icon: "pin",
      });
      return;
    }

    if (lastHydratedFloorPlanMarkerIdRef.current === selectedFloorPlanMarker.id) {
      return;
    }

    floorPlanMarkerEmptyHydratedRef.current = false;
    lastHydratedFloorPlanMarkerIdRef.current = selectedFloorPlanMarker.id;
    resetFloorPlanMarker({
      label: selectedFloorPlanMarker.label || "",
      targetSceneId: selectedFloorPlanMarker.targetSceneId || "",
      icon: selectedFloorPlanMarker.icon || "pin",
    });
  }, [resetFloorPlanMarker, selectedFloorPlanMarker?.id]);

  useEffect(() => {
    debugRightPanel("effect:sync-floor-plan-marker-live", {
      selectedFloorPlanMarkerId: selectedFloorPlanMarker?.id ?? null,
      watchedFloorPlanMarkerValues,
    });
    if (!selectedFloorPlanMarker) return;

    const nextPatch: Partial<FloorPlanMarker> = {
      label: watchedFloorPlanMarkerValues.label,
      targetSceneId: watchedFloorPlanMarkerValues.targetSceneId,
      icon: watchedFloorPlanMarkerValues.icon,
    };

    const unchanged =
      (selectedFloorPlanMarker.label || "") === (nextPatch.label || "") &&
      (selectedFloorPlanMarker.targetSceneId || "") === (nextPatch.targetSceneId || "") &&
      (selectedFloorPlanMarker.icon || "pin") === (nextPatch.icon || "pin");

    if (unchanged) return;

    updateFloorPlanMarker(selectedFloorPlanMarker.id, nextPatch, { history: false });
  }, [selectedFloorPlanMarker, updateFloorPlanMarker, watchedFloorPlanMarkerValues]);

  useEffect(() => {
    debugRightPanel("effect:sync-polygon-live", {
      selectedPolygonId: selectedPolygon?.id ?? null,
      watchedPolygonValues,
    });
    if (!selectedPolygon) return;
    if (!hasOnlyFiniteNumbers([watchedPolygonValues.opacity, watchedPolygonValues.strokeWidth, watchedPolygonValues.glowOpacity])) return;

    const opacity = toFiniteNumberOrNull(watchedPolygonValues.opacity);
    const strokeWidth = toFiniteNumberOrNull(watchedPolygonValues.strokeWidth);
    const glowOpacity = toFiniteNumberOrNull(watchedPolygonValues.glowOpacity);
    if (opacity === null || strokeWidth === null || glowOpacity === null) return;

    const targetScene = scenes[watchedPolygonValues.targetSceneId];
    const nextPatch: Partial<PolygonHotspot> = {
      name: watchedPolygonValues.name,
      lotId: watchedPolygonValues.lotId,
      tooltip: watchedPolygonValues.tooltip,
      style: {
        ...selectedPolygon.style,
        strokeColor: watchedPolygonValues.strokeColor,
        fillColor: watchedPolygonValues.fillColor,
        opacity,
        strokeWidth,
        glowOpacity,
      },
      actionConfig: syncOpenSceneAction(selectedPolygon.actionConfig, targetScene ?? null),
      metadata: {
        ...selectedPolygon.metadata,
        pathMode: watchedPolygonValues.pathMode,
        status: watchedPolygonValues.status,
        targetSceneId: watchedPolygonValues.targetSceneId,
      },
    };

    const currentTargetSceneId =
      selectedPolygon.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId ||
      String(selectedPolygon.metadata?.targetSceneId || "");

    const unchanged =
      selectedPolygon.name === nextPatch.name &&
      (selectedPolygon.lotId || "") === (nextPatch.lotId || "") &&
      (selectedPolygon.tooltip || "") === (nextPatch.tooltip || "") &&
      selectedPolygon.style.strokeColor === nextPatch.style?.strokeColor &&
      selectedPolygon.style.fillColor === nextPatch.style?.fillColor &&
      selectedPolygon.style.opacity === nextPatch.style?.opacity &&
      selectedPolygon.style.strokeWidth === nextPatch.style?.strokeWidth &&
      (selectedPolygon.style.glowOpacity || 0) === (nextPatch.style?.glowOpacity || 0) &&
      ((selectedPolygon.metadata?.pathMode as "straight" | "curved" | undefined) || "straight") === watchedPolygonValues.pathMode &&
      (selectedPolygon.metadata?.status as LotStatus | undefined) === watchedPolygonValues.status &&
      currentTargetSceneId === watchedPolygonValues.targetSceneId;

    if (unchanged) return;

    if (polygonLiveHistoryRef.current !== selectedPolygon.id) {
      checkpointHistory();
      polygonLiveHistoryRef.current = selectedPolygon.id;
    }

    updatePolygon(selectedPolygon.id, nextPatch, { history: false });
  }, [checkpointHistory, scenes, selectedPolygon, updatePolygon, watchedPolygonValues]);

  useEffect(() => {
    debugRightPanel("effect:sync-point-hotspot-live", {
      selectedHotspotId: selectedHotspot?.id ?? null,
      selectedHotspotType: selectedHotspot?.type ?? null,
      watchedPointHotspotValues,
      selectedPointHasOpenSceneAction,
    });
    if (!selectedHotspot || selectedHotspot.type !== "point") return;
    if (
      !hasOnlyFiniteNumbers([
        watchedPointHotspotValues.backgroundOpacity,
        watchedPointHotspotValues.size,
        watchedPointHotspotValues.opacity,
        watchedPointHotspotValues.glow,
        watchedPointHotspotValues.targetYaw,
        watchedPointHotspotValues.targetPitch,
        watchedPointHotspotValues.targetFov,
      ])
    ) {
      return;
    }

    const backgroundOpacity = toFiniteNumberOrNull(watchedPointHotspotValues.backgroundOpacity);
    const size = toFiniteNumberOrNull(watchedPointHotspotValues.size);
    const opacity = toFiniteNumberOrNull(watchedPointHotspotValues.opacity);
    const glow = toFiniteNumberOrNull(watchedPointHotspotValues.glow);
    const targetYaw = toFiniteNumberOrNull(watchedPointHotspotValues.targetYaw);
    const targetPitch = toFiniteNumberOrNull(watchedPointHotspotValues.targetPitch);
    const targetFov = toFiniteNumberOrNull(watchedPointHotspotValues.targetFov);
    if (
      backgroundOpacity === null ||
      size === null ||
      opacity === null ||
      glow === null ||
      targetYaw === null ||
      targetPitch === null ||
      targetFov === null
    ) {
      return;
    }

    const targetScene = scenes[watchedPointHotspotValues.targetSceneId];
    const nextActionConfig = selectedPointHasOpenSceneAction
      ? updateExistingOpenSceneAction(selectedHotspot.actionConfig, targetScene ?? null)
      : selectedHotspot.actionConfig;

    const nextPatch: Partial<PointHotspot> = {
      name: watchedPointHotspotValues.name,
      tooltip: watchedPointHotspotValues.tooltip,
      icon: watchedPointHotspotValues.icon,
      color: watchedPointHotspotValues.color,
      borderColor: watchedPointHotspotValues.borderColor,
      backgroundColor: watchedPointHotspotValues.backgroundColor,
      backgroundOpacity,
      size,
      opacity,
      glow,
      glowColor: watchedPointHotspotValues.glowColor,
      actionConfig: nextActionConfig,
      metadata: selectedPointHasOpenSceneAction
        ? {
            ...selectedHotspot.metadata,
            targetSceneId: watchedPointHotspotValues.targetSceneId,
          }
        : selectedHotspot.metadata,
    };

    const currentTargetSceneId = selectedHotspot.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || "";

    const unchanged =
      selectedHotspot.name === nextPatch.name &&
      (selectedHotspot.tooltip || "") === (nextPatch.tooltip || "") &&
      (selectedHotspot.icon || "arrow-up") === nextPatch.icon &&
      (selectedHotspot.color || "#ffffff") === nextPatch.color &&
      safeColor(selectedHotspot.borderColor, "#ffffff") === safeColor(String(nextPatch.borderColor || ""), "#ffffff") &&
      safeColor(selectedHotspot.backgroundColor, "#0f172a") === safeColor(String(nextPatch.backgroundColor || ""), "#0f172a") &&
      (selectedHotspot.backgroundOpacity ?? 0.72) === nextPatch.backgroundOpacity &&
      (selectedHotspot.size || 46) === nextPatch.size &&
      (selectedHotspot.opacity ?? 1) === nextPatch.opacity &&
      (selectedHotspot.glow ?? 0.22) === nextPatch.glow &&
      safeColor(selectedHotspot.glowColor, "#38bdf8") === safeColor(String(nextPatch.glowColor || ""), "#38bdf8") &&
      (!selectedPointHasOpenSceneAction || currentTargetSceneId === watchedPointHotspotValues.targetSceneId);

    const destinationCameraUnchanged =
      (selectedHotspotConnection?.destinationCamera?.yaw ?? scenes[watchedPointHotspotValues.targetSceneId]?.camera.yaw ?? 0) ===
        targetYaw &&
      (selectedHotspotConnection?.destinationCamera?.pitch ?? scenes[watchedPointHotspotValues.targetSceneId]?.camera.pitch ?? 0) ===
        targetPitch &&
      (selectedHotspotConnection?.destinationCamera?.fov ?? scenes[watchedPointHotspotValues.targetSceneId]?.camera.fov ?? 75) ===
        targetFov;

    if (unchanged && destinationCameraUnchanged) return;

    if (pointHotspotLiveHistoryRef.current !== selectedHotspot.id) {
      checkpointHistory();
      pointHotspotLiveHistoryRef.current = selectedHotspot.id;
    }

    updateHotspot(selectedHotspot.id, nextPatch, { history: false });
    if (selectedPointHasOpenSceneAction) {
      setHotspotDestinationCamera(
        selectedHotspot.id,
        {
          yaw: targetYaw,
          pitch: targetPitch,
          fov: targetFov,
        },
        { history: false }
      );
    }
  }, [checkpointHistory, scenes, selectedHotspot, selectedHotspotConnection, selectedPointHasOpenSceneAction, setHotspotDestinationCamera, updateHotspot, watchedPointHotspotValues]);

  useEffect(() => {
    debugRightPanel("effect:sync-text-hotspot-live", {
      selectedHotspotId: selectedHotspot?.id ?? null,
      selectedHotspotType: selectedHotspot?.type ?? null,
      watchedTextHotspotValues,
    });
    if (!selectedHotspot || selectedHotspot.type !== "text") return;
    if (
      !hasOnlyFiniteNumbers([
        watchedTextHotspotValues.backgroundOpacity,
        watchedTextHotspotValues.fontSize,
        watchedTextHotspotValues.fontWeight,
        watchedTextHotspotValues.opacity,
        watchedTextHotspotValues.glow,
      ])
    ) {
      return;
    }

    const backgroundOpacity = toFiniteNumberOrNull(watchedTextHotspotValues.backgroundOpacity);
    const fontSize = toFiniteNumberOrNull(watchedTextHotspotValues.fontSize);
    const fontWeight = toFiniteNumberOrNull(watchedTextHotspotValues.fontWeight);
    const opacity = toFiniteNumberOrNull(watchedTextHotspotValues.opacity);
    const glow = toFiniteNumberOrNull(watchedTextHotspotValues.glow);
    if (backgroundOpacity === null || fontSize === null || fontWeight === null || opacity === null || glow === null) return;

    const nextPatch: Partial<Hotspot> = {
      name: watchedTextHotspotValues.name,
      text: watchedTextHotspotValues.text,
      color: watchedTextHotspotValues.color,
      backgroundColor: watchedTextHotspotValues.backgroundColor,
      backgroundOpacity,
      fontSize,
      fontFamily: watchedTextHotspotValues.fontFamily,
      fontWeight,
      opacity,
      glow,
    };

    const unchanged =
      selectedHotspot.name === nextPatch.name &&
      selectedHotspot.text === nextPatch.text &&
      (selectedHotspot.color || "#ffffff") === nextPatch.color &&
      safeColor(selectedHotspot.backgroundColor, "#0f172a") === safeColor(String(nextPatch.backgroundColor || ""), "#0f172a") &&
      (selectedHotspot.backgroundOpacity ?? 0.82) === nextPatch.backgroundOpacity &&
      (selectedHotspot.fontSize || 20) === nextPatch.fontSize &&
      (selectedHotspot.fontFamily || "Inter") === nextPatch.fontFamily &&
      (selectedHotspot.fontWeight || 700) === nextPatch.fontWeight &&
      (selectedHotspot.opacity ?? 1) === nextPatch.opacity &&
      (selectedHotspot.glow ?? 0.12) === nextPatch.glow;

    if (unchanged) return;

    if (textHotspotLiveHistoryRef.current !== selectedHotspot.id) {
      checkpointHistory();
      textHotspotLiveHistoryRef.current = selectedHotspot.id;
    }

    updateHotspot(selectedHotspot.id, nextPatch, { history: false });
  }, [checkpointHistory, selectedHotspot, updateHotspot, watchedTextHotspotValues]);

  const onSavePolygon = (values: PolygonFormValues) => {
    if (!selectedPolygon) return;
    const opacity = toFiniteNumberOrNull(values.opacity);
    const strokeWidth = toFiniteNumberOrNull(values.strokeWidth);
    const glowOpacity = toFiniteNumberOrNull(values.glowOpacity);
    if (opacity === null || strokeWidth === null || glowOpacity === null) return;

    const targetScene = scenes[values.targetSceneId];
    updatePolygon(selectedPolygon.id, {
      name: values.name,
      lotId: values.lotId,
      tooltip: values.tooltip,
      style: {
        ...selectedPolygon.style,
        strokeColor: values.strokeColor,
        fillColor: values.fillColor,
        opacity,
        strokeWidth,
        glowOpacity,
      },
      metadata: {
        ...selectedPolygon.metadata,
        pathMode: values.pathMode,
        status: values.status,
        targetSceneId: values.targetSceneId,
      },
      actionConfig: syncOpenSceneAction(selectedPolygon.actionConfig, targetScene ?? null),
    } as Partial<PolygonHotspot>);
  };

  const onCreateLink = (values: LinkFormValues) => {
    if (!activeScene || activeScene.type !== "panorama360") return;
    const backgroundOpacity = toFiniteNumberOrNull(values.backgroundOpacity);
    const size = toFiniteNumberOrNull(values.size);
    const opacity = toFiniteNumberOrNull(values.opacity);
    const glow = toFiniteNumberOrNull(values.glow);
    if (backgroundOpacity === null || size === null || opacity === null || glow === null) {
      return;
    }

    startHotspotPlacement({
      name: values.name || "Nuevo hotspot",
      tooltip: values.tooltip,
      icon: values.icon,
      color: values.color,
      borderColor: values.borderColor,
      backgroundColor: values.backgroundColor,
      backgroundOpacity,
      size,
      opacity,
      glow,
      glowColor: values.glowColor,
    });
  };

  const onCreateText = (values: TextPlacementFormValues) => {
    if (!activeScene || activeScene.type !== "panorama360") return;
    const backgroundOpacity = toFiniteNumberOrNull(values.backgroundOpacity);
    const fontSize = toFiniteNumberOrNull(values.fontSize);
    const fontWeight = toFiniteNumberOrNull(values.fontWeight);
    const opacity = toFiniteNumberOrNull(values.opacity);
    const glow = toFiniteNumberOrNull(values.glow);
    if (backgroundOpacity === null || fontSize === null || fontWeight === null || opacity === null || glow === null) return;

    startTextPlacement({
      text: values.text,
      color: values.color,
      backgroundColor: values.backgroundColor,
      backgroundOpacity,
      fontSize,
      fontFamily: values.fontFamily,
      fontWeight,
      opacity,
      glow,
    });
  };

  const onSavePointHotspot = (values: PointHotspotFormValues) => {
    if (!selectedHotspot || selectedHotspot.type !== "point") return;
    const backgroundOpacity = toFiniteNumberOrNull(values.backgroundOpacity);
    const size = toFiniteNumberOrNull(values.size);
    const opacity = toFiniteNumberOrNull(values.opacity);
    const glow = toFiniteNumberOrNull(values.glow);
    const targetYaw = toFiniteNumberOrNull(values.targetYaw);
    const targetPitch = toFiniteNumberOrNull(values.targetPitch);
    const targetFov = toFiniteNumberOrNull(values.targetFov);
    if (
      backgroundOpacity === null ||
      size === null ||
      opacity === null ||
      glow === null ||
      targetYaw === null ||
      targetPitch === null ||
      targetFov === null
    ) {
      return;
    }

    const targetScene = selectedPointHasOpenSceneAction ? scenes[values.targetSceneId] : null;
    updateHotspot(selectedHotspot.id, {
      name: values.name,
      tooltip: values.tooltip,
      icon: values.icon,
      color: values.color,
      borderColor: values.borderColor,
      backgroundColor: values.backgroundColor,
      backgroundOpacity,
      size,
      opacity,
      glow,
      glowColor: values.glowColor,
      actionConfig: selectedPointHasOpenSceneAction
        ? updateExistingOpenSceneAction(selectedHotspot.actionConfig, targetScene ?? null)
        : selectedHotspot.actionConfig,
      metadata: selectedPointHasOpenSceneAction
        ? {
            ...selectedHotspot.metadata,
            targetSceneId: values.targetSceneId,
          }
        : selectedHotspot.metadata,
    } as Partial<Hotspot>);
    if (selectedPointHasOpenSceneAction) {
      setHotspotDestinationCamera(
        selectedHotspot.id,
        {
          yaw: targetYaw,
          pitch: targetPitch,
          fov: targetFov,
        },
        { history: false }
      );
    }
  };

  const onSaveTextHotspot = (values: TextHotspotFormValues) => {
    if (!selectedHotspot || selectedHotspot.type !== "text") return;
    const backgroundOpacity = toFiniteNumberOrNull(values.backgroundOpacity);
    const fontSize = toFiniteNumberOrNull(values.fontSize);
    const fontWeight = toFiniteNumberOrNull(values.fontWeight);
    const opacity = toFiniteNumberOrNull(values.opacity);
    const glow = toFiniteNumberOrNull(values.glow);
    if (backgroundOpacity === null || fontSize === null || fontWeight === null || opacity === null || glow === null) return;

    updateHotspot(selectedHotspot.id, {
      name: values.name,
      text: values.text,
      color: values.color,
      backgroundColor: values.backgroundColor,
      backgroundOpacity,
      fontSize,
      fontFamily: values.fontFamily,
      fontWeight,
      opacity,
      glow,
    } as Partial<Hotspot>);
  };

  const isDrawingShape = toolMode === "polygon" || toolMode === "polyline";
  const showLinkCreator = activeScene?.type === "panorama360" && toolMode === "hotspot" && !selectedHotspot && !selectedPolygon;
  const showTextCreator = activeScene?.type === "panorama360" && toolMode === "text" && !selectedHotspot && !selectedPolygon;
  const showSceneTools =
    activeScene?.type === "panorama360" &&
    !selectedPolygon &&
    !selectedHotspot &&
    !showLinkCreator &&
    !showTextCreator &&
    !isDrawingShape;
  const isFloorPlanScene = activeScene?.type === "aerialImage";

  debugRightPanel("render-state", {
    activeSceneId: activeScene?.id ?? null,
    activeSceneType: activeScene?.type ?? null,
    selectionType: selection.type,
    selectionId: selection.id,
    selectedPolygonId: selectedPolygon?.id ?? null,
    selectedHotspotId: selectedHotspot?.id ?? null,
    selectedFloorPlanMarkerId: selectedFloorPlanMarker?.id ?? null,
    toolMode,
  });

  return (
    <aside className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto border-l border-white/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] p-3 backdrop-blur-2xl">
      <div className="flex items-center justify-between px-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">Inspector</p>
          <p className="text-sm font-semibold text-slate-100">Propiedades</p>
        </div>
        {onHide && (
          <button
            type="button"
            className="rounded-full border border-white/10 bg-white/8 p-2 text-slate-200 transition hover:bg-white/14"
            onClick={onHide}
            aria-label="Ocultar inspector"
            title="Ocultar inspector"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <Card className="shrink-0">
        <CardHeader>
          <CardTitle>Contexto</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-300">
          {isFloorPlanScene ? (
            <>
              <p className="font-semibold text-slate-100">
                {selectedFloorPlanMarker?.label || activeScene?.name || "Floor Plan"}
              </p>
              <p className="text-xs text-slate-400">
                {selectedFloorPlanMarker
                  ? "Marcador seleccionado. Puedes cambiar su nombre, destino y eliminarlo desde este panel."
                  : "Esta escena funciona como base de Floor Plan. Por ahora solo muestra la imagen 2D con zoom, pan y seleccion simple."}
              </p>
            </>
          ) : selection.type === "polygon" && selectedPolygon ? (
            <>
              <p className="font-semibold text-slate-100">{selectedPolygon.name}</p>
              <p>{selectedPolygon.points.length} vértices</p>
              <p className="text-xs text-slate-400">
                {selectedPolygon.shape === "polyline" ? "Línea editable" : "Polígono editable"}
              </p>
              <p className="text-xs text-slate-400">Estado: {currentStatus || "disponible"}</p>
            </>
          ) : selection.type === "hotspot" && selectedHotspot ? (
            <>
              <p className="font-semibold text-slate-100">{selectedHotspot.name}</p>
              <p className="text-xs text-slate-400">
                {selectedHotspot.type === "text" ? "Texto arrastrable" : "Hotspot arrastrable"}
              </p>
              {selectedHotspot.type === "point" && (
                <p className="text-xs text-slate-400">
                  Destino: {selectedPointTargetMissing ? "Escena destino no encontrada" : String(selectedPointTargetSceneId || "Sin destino")}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="font-semibold text-slate-100">{activeScene?.name || "Sin escena"}</p>
              <p className="text-xs text-slate-400">
                Selecciona un elemento del visor para editarlo. En panorama puedes arrastrar puntos y textos directo en la vista.
              </p>
              {!activeScene ? <p className="text-xs text-slate-500">Carga una escena en la biblioteca para activar herramientas y capas.</p> : null}
            </>
          )}
        </CardContent>
      </Card>

      {isFloorPlanScene && (
        <Card className="shrink-0">
          <CardHeader>
            <CardTitle>Modo Floor Plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-300">
            <p className="font-semibold text-slate-100">Editor simplificado activo</p>
            <p className="text-xs text-slate-400">
              Esta escena ya no se comporta como un segundo editor 360. En esta fase conserva imagen, zoom, pan y marcadores de navegacion.
            </p>
            <p className="text-xs text-slate-400">
              Usa la herramienta Agregar marcador en el visor para colocar puntos que abran escenas Panorama 360.
            </p>
          </CardContent>
        </Card>
      )}

      {selectedFloorPlanMarker && isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Marcador Floor Plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input {...registerFloorPlanMarker("label")} placeholder="Ej: Acceso principal" />
            </div>
            <div className="space-y-1">
              <Label>Escena destino</Label>
              <select
                className="flex h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                {...registerFloorPlanMarker("targetSceneId")}
              >
                <option value="">Selecciona un panorama</option>
                {floorPlanDestinationOptions.map((scene) => (
                  <option key={scene.id} value={scene.id}>
                    {scene.name}
                  </option>
                ))}
              </select>
              {!selectedFloorPlanMarker.targetSceneId ? (
                <p className="text-[11px] text-amber-300">Este marcador aun no tiene panorama asociado.</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label>Icono</Label>
              <Select {...registerFloorPlanMarker("icon")}>
                <option value="pin">Pin</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => selectFloorPlanMarker(null)}
              >
                Deseleccionar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => removeFloorPlanMarker(selectedFloorPlanMarker.id)}
              >
                <Trash2 className="h-4 w-4" />
                Eliminar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {activeScene && !isFloorPlanScene && (
        <Card className="min-h-0 shrink-0">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-slate-400" />
              Capas
            </CardTitle>
            <span className="text-[10px] text-slate-500">{polygons.length + hotspots.length} elementos</span>
          </CardHeader>
          <CardContent className="max-h-72 overflow-y-auto p-2">
            <LayerPanel
              scene={activeScene}
              selectedId={selection.id}
              selectedType={selection.type === "polygon" ? "polygon" : selection.type === "hotspot" ? "hotspot" : null}
              onSelect={(id, kind) => {
                if (kind === "polygon") selectPolygon(id);
                else selectHotspot(id);
              }}
            />
          </CardContent>
        </Card>
      )}

      {showLinkCreator && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Crear hotspot</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="space-y-3" onSubmit={handleSubmitLink(onCreateLink)}>
              <div className="space-y-1">
                <Label htmlFor="link-name">Nombre del hotspot</Label>
                <Input id="link-name" {...registerLink("name")} placeholder="Ej: Punto informativo" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="link-tooltip">Tooltip</Label>
                <Input id="link-tooltip" {...registerLink("tooltip")} placeholder="Ej: Más información" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Icono</Label>
                  <Select {...registerLink("icon")}>
                    {hotspotIconOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Tamaño</Label>
                  <Input type="number" min={24} max={96} step={2} {...registerLink("size", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Color icono</Label>
                  <Input type="color" className="h-10 p-1" {...registerLink("color")} />
                </div>
                <div className="space-y-1">
                  <Label>Contorno</Label>
                  <Input type="color" className="h-10 p-1" {...registerLink("borderColor")} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Fondo</Label>
                  <Input type="color" className="h-10 p-1" {...registerLink("backgroundColor")} />
                </div>
                <div className="space-y-1">
                  <Label>Color efecto</Label>
                  <Input type="color" className="h-10 p-1" {...registerLink("glowColor")} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Opacidad</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerLink("opacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Opacidad fondo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerLink("backgroundOpacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Brillo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerLink("glow", { valueAsNumber: true })} />
                </div>
              </div>
              <p className="text-xs text-slate-400">
                1. Elige la escena destino. 2. Pulsa <strong>Colocar enlace en visor</strong>. 3. Haz click en el panorama. 4. Arrástralo para afinarlo.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button type="submit" className="w-full">
                  Colocar hotspot en visor
                </Button>
                <Button type="button" variant="secondary" onClick={cancelHotspotPlacement}>
                  Cancelar
                </Button>
              </div>
            </form>

            <div className="rounded-md border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-slate-200">
              <p className="font-semibold text-sky-300">Modo colocar hotspot activo</p>
              <p className="mt-1 text-xs text-slate-300">
                Elige destino, pulsa colocar y luego haz click en el visor. Después puedes arrastrarlo para dejarlo exacto.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={cancelHotspotPlacement}>
                  Cancelar hotspot
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => createLinearTourTemplate()}>
                  Plantilla tour
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {showTextCreator && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Crear texto en la escena</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="space-y-3" onSubmit={handleSubmitTextPlacement(onCreateText)}>
              <div className="space-y-1">
                <Label htmlFor="text-content">Texto</Label>
                <Input id="text-content" {...registerTextPlacement("text")} placeholder="Ej: Zona BBQ" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Color texto</Label>
                  <Input type="color" className="h-10 p-1" {...registerTextPlacement("color")} />
                </div>
                <div className="space-y-1">
                  <Label>Fondo texto</Label>
                  <Input type="color" className="h-10 p-1" {...registerTextPlacement("backgroundColor")} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="px-0 text-xs text-slate-400 hover:text-slate-100"
                    onClick={() => setTextPlacementValue("backgroundColor", "transparent")}
                  >
                    Sin fondo
                  </Button>
                  {watchTextPlacement("backgroundColor") === "transparent" && (
                    <p className="text-[11px] text-sky-300">Fondo transparente activo</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Opacidad</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextPlacement("opacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Opacidad fondo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextPlacement("backgroundOpacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Brillo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextPlacement("glow", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Tamaño</Label>
                  <Input type="number" min={12} max={72} {...registerTextPlacement("fontSize", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Fuente</Label>
                  <Select {...registerTextPlacement("fontFamily")}>
                    {fontFamilyOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Peso</Label>
                  <Input type="number" min={400} max={900} step={100} {...registerTextPlacement("fontWeight", { valueAsNumber: true })} />
                </div>
              </div>
              <Button type="submit" variant="secondary" className="w-full">
                Colocar texto en visor
              </Button>
            </form>
            <div className="rounded-md border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-slate-200">
              <p className="font-semibold text-sky-300">Modo colocar texto activo</p>
              <p className="mt-1 text-xs text-slate-300">Haz click en el visor 360 para colocarlo y luego arrástralo libremente.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={cancelTextPlacement}>
                  Cancelar texto
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => createLinearTourTemplate()}>
                  Plantilla tour
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {isDrawingShape && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>{toolMode === "polyline" ? "Dibujando línea" : "Dibujando polígono"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-300">
            <p>
              Haz click para seguir dibujando. Puedes cerrar con <strong>Enter</strong>, doble click o tocando el primer punto.
            </p>
            <p className="text-xs text-slate-400">
              Si llegas al borde en imágenes aéreas, la vista se desplaza sola para que puedas seguir.
            </p>
          </CardContent>
        </Card>
      )}

      {showSceneTools && activeScene && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Escena activa</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Descripción de la escena</Label>
                <textarea
                  className="flex min-h-[64px] w-full resize-none rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  placeholder="Ej: Sala principal con vista panorámica al jardín."
                  value={activeScene.description || ""}
                  onChange={(e) => updateScene({ description: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Auto-rotación escena</Label>
                  <button
                    type="button"
                    className="text-[11px] text-slate-400 hover:text-sky-300"
                    onClick={() => updateScene({ autoRotate: null })}
                  >
                    Usar global
                  </button>
                </div>
                {activeScene.autoRotate === null || activeScene.autoRotate === undefined ? (
                  <p className="text-[11px] text-slate-400">Hereda del proyecto ({project.autoRotate ?? 0} °/s)</p>
                ) : (
                  <SliderInput
                    label=""
                    value={activeScene.autoRotate}
                    min={0} max={30} step={1}
                    onChange={(v) => updateScene({ autoRotate: v })}
                  />
                )}
                {(activeScene.autoRotate === null || activeScene.autoRotate === undefined) && (
                  <Button
                    type="button" variant="secondary" size="sm"
                    className="mt-1 w-full text-xs"
                    onClick={() => updateScene({ autoRotate: 0 })}
                  >
                    Personalizar para esta escena
                  </Button>
                )}
              </div>
            </div>

            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-sm font-semibold text-slate-100">Plantillas</p>
              <p className="mt-1 text-xs text-slate-400">Genera enlaces siguiente/anterior para todas las escenas 360 según el orden actual.</p>
              <Button type="button" variant="secondary" className="mt-3 w-full" onClick={createLinearTourTemplate}>
                Plantilla recorrido lineal
              </Button>
            </div>

            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3 space-y-3">
              <p className="text-sm font-semibold text-slate-100">Proyecto</p>
              <SliderInput
                label={`Auto-rotación global: ${project.autoRotate ?? 0}°/s`}
                value={project.autoRotate ?? 0}
                min={0} max={30} step={1}
                onChange={(v) => updateProject({ autoRotate: v })}
              />
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs">Mostrar título al entrar</Label>
                <button
                  type="button"
                  className={`relative h-5 w-9 rounded-full transition-colors ${project.showSceneTitle ? "bg-sky-500" : "bg-slate-700"}`}
                  onClick={() => updateProject({ showSceneTitle: !project.showSceneTitle })}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${project.showSceneTitle ? "translate-x-4" : "translate-x-0.5"}`}
                  />
                </button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs">Barra de escenas en tour</Label>
                <button
                  type="button"
                  className={`relative h-5 w-9 rounded-full transition-colors ${project.showNavBar !== false ? "bg-sky-500" : "bg-slate-700"}`}
                  onClick={() => updateProject({ showNavBar: project.showNavBar === false ? true : false })}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${project.showNavBar !== false ? "translate-x-4" : "translate-x-0.5"}`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-sm font-semibold text-slate-100">Atajos útiles</p>
              <p className="mt-2 text-xs text-slate-400">`Cmd/Ctrl + C` copiar, `Cmd/Ctrl + V` pegar, `Cmd/Ctrl + Z` deshacer.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedPolygon && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>
              {selectedPolygon.shape === "polyline" ? "Propiedades línea" : "Propiedades polígono"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSubmit(onSavePolygon)}>
              <div className="space-y-1">
                <Label htmlFor="polygon-name">Nombre</Label>
                <Input id="polygon-name" {...register("name")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="polygon-lot">Lot ID / Code ID</Label>
                <Input id="polygon-lot" {...register("lotId")} placeholder="Ej: A-01 / COD-101" />
              </div>
              <div className="space-y-1">
                <Label>Tipo de borde</Label>
                <Controller
                  control={control}
                  name="pathMode"
                  render={({ field }) => (
                    <Select value={field.value} onChange={(event) => field.onChange(event.target.value as "straight" | "curved")}>
                      <option value="straight">Recto</option>
                      <option value="curved">Curvo</option>
                    </Select>
                  )}
                />
              </div>
              {!!destinationOptions.length && (
                <div className="space-y-1">
                  <Label>Al hacer click abrir escena</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                    {...register("targetSceneId")}
                  >
                    <option value="">Sin navegación</option>
                    {destinationOptions.map((scene) => (
                      <option key={scene.id} value={scene.id}>
                        {scene.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="fill-color">Relleno</Label>
                  <Input id="fill-color" type="color" className="h-9 p-1" {...register("fillColor")} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="px-0 text-xs text-slate-400 hover:text-slate-100"
                    onClick={() =>
                      updatePolygon(selectedPolygon.id, {
                        style: { ...selectedPolygon.style, fillColor: "transparent", opacity: 0 },
                      } as Partial<PolygonHotspot>)
                    }
                  >
                    Sin relleno
                  </Button>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="stroke-color">Línea</Label>
                  <Input id="stroke-color" type="color" className="h-9 p-1" {...register("strokeColor")} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Opacidad</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...register("opacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Grosor</Label>
                  <Input type="number" min={1} max={20} step={1} {...register("strokeWidth", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Brillo exterior</Label>
                <Input type="number" min={0} max={1} step={0.05} {...register("glowOpacity", { valueAsNumber: true })} />
              </div>
              <div className="space-y-1">
                <Label>Estado comercial</Label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onChange={(event) => field.onChange(event.target.value as LotStatus)}>
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tooltip">Tooltip</Label>
                <Input id="tooltip" {...register("tooltip")} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="secondary" onClick={() => duplicatePolygon(selectedPolygon.id)}>
                  <Copy className="h-4 w-4" />
                  Duplicar
                </Button>
                <Button type="button" variant="destructive" onClick={() => deletePolygon(selectedPolygon.id)}>
                  <Trash2 className="h-4 w-4" />
                  Eliminar
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => updatePolygon(selectedPolygon.id, { visible: !selectedPolygon.visible })}
                >
                  {selectedPolygon.visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {selectedPolygon.visible ? "Ocultar" : "Mostrar"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => updatePolygon(selectedPolygon.id, { locked: !selectedPolygon.locked })}
                >
                  {selectedPolygon.locked ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  {selectedPolygon.locked ? "Desbloquear" : "Bloquear"}
                </Button>
              </div>
              <p className="text-center text-xs text-sky-300">Los cambios se aplican en vivo.</p>
            </form>
            {/* Action Builder */}
            <div className="mt-4 space-y-2 border-t border-white/8 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" /> Acciones ({selectedPolygon.actionConfig.length})
              </p>
              <ActionBuilder
                actions={selectedPolygon.actionConfig}
                scenes={allScenes}
                modals={modals}
                onChange={(actions: ActionConfig[]) =>
                  updatePolygon(selectedPolygon.id, { actionConfig: actions }, { history: false })
                }
              />
            </div>
          </CardContent>
        </Card>
      )}

      {selectedHotspot?.type === "point" && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Propiedades hotspot</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSubmitPointHotspot(onSavePointHotspot)}>
              <div className="space-y-1">
                <Label>Nombre</Label>
                <Input {...registerPointHotspot("name")} />
              </div>
              <div className="space-y-1">
                <Label>Tooltip</Label>
                <Input {...registerPointHotspot("tooltip")} />
              </div>
              {selectedPointHasOpenSceneAction ? (
                <div className="space-y-1">
                  <Label>Destino</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                    {...registerPointHotspot("targetSceneId")}
                  >
                    {selectedPointTargetMissing && selectedPointTargetSceneId ? (
                      <option value={selectedPointTargetSceneId}>Destino eliminado</option>
                    ) : null}
                    <option value="">Sin destino</option>
                    {destinationOptions.map((scene) => (
                      <option key={scene.id} value={scene.id}>
                        {scene.name}
                      </option>
                    ))}
                  </select>
                  {selectedPointTargetMissing ? (
                    <p className="text-[11px] font-medium text-amber-300">
                      La escena destino fue eliminada. Selecciona una nueva para restaurar la navegacion.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Icono</Label>
                  <Select {...registerPointHotspot("icon")}>
                    {hotspotIconOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Tamaño</Label>
                  <Input type="number" min={24} max={96} step={2} {...registerPointHotspot("size", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Color icono</Label>
                  <Input type="color" className="h-10 p-1" {...registerPointHotspot("color")} />
                </div>
                <div className="space-y-1">
                  <Label>Contorno</Label>
                  <Input type="color" className="h-10 p-1" {...registerPointHotspot("borderColor")} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Fondo</Label>
                  <Input type="color" className="h-10 p-1" {...registerPointHotspot("backgroundColor")} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="px-0 text-xs text-slate-400 hover:text-slate-100"
                    onClick={() => {
                      setPointHotspotValue("backgroundColor", "transparent");
                      updateHotspot(
                        selectedHotspot.id,
                        {
                          backgroundColor: "transparent",
                          backgroundOpacity: 0,
                        } as Partial<Hotspot>
                      );
                    }}
                  >
                    Sin fondo
                  </Button>
                  {selectedHotspot.backgroundColor === "transparent" && (
                    <p className="text-[11px] text-sky-300">Fondo transparente activo</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label>Color efecto</Label>
                  <Input type="color" className="h-10 p-1" {...registerPointHotspot("glowColor")} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Opacidad</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerPointHotspot("opacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Opacidad fondo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerPointHotspot("backgroundOpacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Brillo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerPointHotspot("glow", { valueAsNumber: true })} />
                </div>
              </div>
              {selectedPointHasOpenSceneAction ? (
                <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-slate-200">Vista inicial destino</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="px-0 text-xs text-slate-400 hover:text-slate-100"
                      onClick={() => {
                        const targetScene = scenes[watchPointHotspot("targetSceneId")];
                        if (!targetScene) return;
                        setPointHotspotValue("targetYaw", targetScene.camera.yaw);
                        setPointHotspotValue("targetPitch", targetScene.camera.pitch);
                        setPointHotspotValue("targetFov", targetScene.camera.fov);
                      }}
                    >
                      Usar vista base
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label>Yaw</Label>
                      <Input type="number" step={1} {...registerPointHotspot("targetYaw", { valueAsNumber: true })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Pitch</Label>
                      <Input type="number" step={1} {...registerPointHotspot("targetPitch", { valueAsNumber: true })} />
                    </div>
                    <div className="space-y-1">
                      <Label>FOV</Label>
                      <Input type="number" min={45} max={115} step={1} {...registerPointHotspot("targetFov", { valueAsNumber: true })} />
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-center rounded-md border border-sky-500/30 bg-sky-500/10 px-3 text-xs text-sky-300">
                  Cambios en vivo
                </div>
                <Button type="button" variant="destructive" onClick={() => removeHotspot(selectedHotspot.id)}>
                  <Trash2 className="h-4 w-4" />
                  Eliminar
                </Button>
              </div>
            </form>
            <div className="mt-4 space-y-2 border-t border-white/8 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" /> Acciones ({selectedHotspot.actionConfig.length})
              </p>
              <ActionBuilder
                actions={selectedHotspot.actionConfig}
                scenes={allScenes}
                modals={modals}
                onChange={(actions: ActionConfig[]) =>
                  updateHotspot(selectedHotspot.id, { actionConfig: actions } as Partial<Hotspot>, { history: false })
                }
              />
            </div>
          </CardContent>
        </Card>
      )}

      {selectedHotspot?.type === "text" && !isFloorPlanScene && (
        <Card>
          <CardHeader>
            <CardTitle>Propiedades texto</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleSubmitTextHotspot(onSaveTextHotspot)}>
              <div className="space-y-1">
                <Label>Nombre</Label>
                <Input {...registerTextHotspot("name")} />
              </div>
              <div className="space-y-1">
                <Label>Contenido</Label>
                <Input {...registerTextHotspot("text")} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Color texto</Label>
                  <Input type="color" className="h-10 p-1" {...registerTextHotspot("color")} />
                </div>
                <div className="space-y-1">
                  <Label>Fondo</Label>
                  <Input type="color" className="h-10 p-1" {...registerTextHotspot("backgroundColor")} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="px-0 text-xs text-slate-400 hover:text-slate-100"
                    onClick={() => {
                      resetTextHotspot({
                        name: selectedHotspot.name,
                        text: selectedHotspot.text,
                        color: selectedHotspot.color || "#ffffff",
                        backgroundColor: "transparent",
                        backgroundOpacity: 0,
                        fontSize: selectedHotspot.fontSize || 20,
                        fontFamily: selectedHotspot.fontFamily || "Inter",
                        fontWeight: selectedHotspot.fontWeight || 700,
                        opacity: selectedHotspot.opacity ?? 1,
                        glow: selectedHotspot.glow ?? 0.12,
                      });
                      updateHotspot(
                        selectedHotspot.id,
                        {
                          backgroundColor: "transparent",
                          backgroundOpacity: 0,
                        } as Partial<Hotspot>
                      );
                    }}
                  >
                    Sin fondo
                  </Button>
                  {selectedHotspot.backgroundColor === "transparent" && (
                    <p className="text-[11px] text-sky-300">Fondo transparente activo</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Opacidad</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextHotspot("opacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Opacidad fondo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextHotspot("backgroundOpacity", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Brillo</Label>
                  <Input type="number" min={0} max={1} step={0.05} {...registerTextHotspot("glow", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Tamaño</Label>
                  <Input type="number" min={12} max={72} {...registerTextHotspot("fontSize", { valueAsNumber: true })} />
                </div>
                <div className="space-y-1">
                  <Label>Fuente</Label>
                  <Select {...registerTextHotspot("fontFamily")}>
                    {fontFamilyOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Peso</Label>
                  <Input type="number" min={400} max={900} step={100} {...registerTextHotspot("fontWeight", { valueAsNumber: true })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-center rounded-md border border-sky-500/30 bg-sky-500/10 px-3 text-xs text-sky-300">
                  Cambios en vivo
                </div>
                <Button type="button" variant="destructive" onClick={() => removeHotspot(selectedHotspot.id)}>
                  <Trash2 className="h-4 w-4" />
                  Eliminar
                </Button>
              </div>
            </form>
            <div className="mt-4 space-y-2 border-t border-white/8 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" /> Acciones ({selectedHotspot.actionConfig.length})
              </p>
              <ActionBuilder
                actions={selectedHotspot.actionConfig}
                scenes={allScenes}
                modals={modals}
                onChange={(actions: ActionConfig[]) =>
                  updateHotspot(selectedHotspot.id, { actionConfig: actions } as Partial<Hotspot>, { history: false })
                }
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal Manager — always visible at bottom */}
      {!isFloorPlanScene && (
      <Card className="shrink-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <Layers className="h-4 w-4 text-purple-400" />
            Modales
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ModalManager />
        </CardContent>
      </Card>
      )}
    </aside>
  );
}
