import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ActionConfig,
  CameraState,
  EditorMode,
  EditorTab,
  FloorPlanMarker,
  Hotspot,
  HotspotPreset,
  ImageHotspot,
  Lot,
  ModalContent,
  PointHotspot,
  PolygonHotspot,
  PolygonPoint,
  Project,
  Scene,
  SceneConnection,
  SceneOverlay,
  SceneType,
  SkinElement,
  TextHotspot,
} from "@/types/domain";
import { inferSceneType } from "@/lib/scene-type";
import { deleteSceneAsset, EDITOR_PERSIST_KEY, getSceneAsset, saveSceneAsset } from "@/lib/local-scene-storage";
import type { CloudProjectPayload, PublishedTourPayload } from "@/lib/published-tour";
import { nowIso, uid } from "@/lib/utils";

const DEBUG_EDITOR_LOOP = true;

function debugEditorStore(label: string, payload?: Record<string, unknown>) {
  if (!DEBUG_EDITOR_LOOP) return;
  console.count(`[EditorStore] ${label}`);
  if (payload) {
    console.debug(`[EditorStore] ${label}`, payload);
  }
}

type ToolMode = "select" | "polygon" | "polyline" | "hotspot" | "text" | "marker";
type PlaceableHotspot = PointHotspot | TextHotspot | ImageHotspot;

interface ClipboardItem {
  kind: "polygon" | "hotspot";
  sourceSceneId: string;
  data: PolygonHotspot | PlaceableHotspot;
}

interface DraftPolygonState {
  sceneId: string;
  shape: "polygon" | "polyline";
  space: "aerial" | "panorama";
  points: PolygonPoint[];
}

interface EditorSelection {
  type: "scene" | "polygon" | "overlay" | "hotspot" | "lot" | "floorPlanMarker" | null;
  id: string | null;
}

interface PendingHotspotDraft {
  name: string;
  tooltip?: string;
  targetSceneId?: string;
  icon?: string;
  color?: string;
  borderColor?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  size?: number;
  opacity?: number;
  glow?: number;
  glowColor?: string;
  destinationCamera?: Partial<CameraState>;
}

interface PendingTextDraft {
  text: string;
  color?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  opacity?: number;
  glow?: number;
  glowColor?: string;
}

interface HistorySnapshot {
  project: Project;
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
  hotspots: Record<string, Hotspot>;
  floorPlanMarkers: Record<string, FloorPlanMarker>;
  sceneOverlays: Record<string, SceneOverlay>;
  lots: Record<string, Lot>;
  connections: SceneConnection[];
  modals: Record<string, ModalContent>;
  skinElements: Record<string, SkinElement>;
  activeSceneId: string | null;
  activeTab: EditorTab;
  editorMode: EditorMode;
  toolMode: ToolMode;
  selection: EditorSelection;
}

export interface EditorStore {
  project: Project;
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
  hotspots: Record<string, Hotspot>;
  floorPlanMarkers: Record<string, FloorPlanMarker>;
  sceneOverlays: Record<string, SceneOverlay>;
  lots: Record<string, Lot>;
  connections: SceneConnection[];
  modals: Record<string, ModalContent>;
  skinElements: Record<string, SkinElement>;
  presets: HotspotPreset[];
  activeSceneId: string | null;
  activeTab: EditorTab;
  editorMode: EditorMode;
  toolMode: ToolMode;
  selection: EditorSelection;
  draftPolygon: DraftPolygonState | null;
  pendingHotspot: PendingHotspotDraft | null;
  pendingText: PendingTextDraft | null;
  clipboardItem: ClipboardItem | null;
  historyPast: HistorySnapshot[];
  historyFuture: HistorySnapshot[];
  localAssetsReady: boolean;

  setProjectName: (name: string) => void;
  setActiveTab: (tab: EditorTab) => void;
  setEditorMode: (mode: EditorMode) => void;
  setToolMode: (tool: ToolMode) => void;
  saveProjectSnapshot: () => void;
  importProjectSnapshot: (payload: CloudProjectPayload | PublishedTourPayload) => void;
  bootstrapSceneLibrary: () => Promise<void>;
  normalizeSceneTypes: () => void;

  addSceneFromFile: (file: File, type: SceneType) => Promise<void>;
  setSceneType: (sceneId: string, type: SceneType) => void;
  selectScene: (sceneId: string) => void;
  setSceneCamera: (sceneId: string, camera: Partial<CameraState>) => void;
  duplicateScene: (sceneId: string) => void;
  removeScene: (sceneId: string) => void;
  moveScene: (sceneId: string, direction: "up" | "down") => void;

  addSceneLinkHotspot: (sceneId: string, payload: { name: string; tooltip?: string; targetSceneId?: string; yaw: number; pitch: number; destinationCamera?: Partial<CameraState> }) => void;
  startHotspotPlacement: (payload: PendingHotspotDraft) => void;
  placePendingHotspot: (sceneId: string, coords: { yaw: number; pitch: number }) => void;
  cancelHotspotPlacement: () => void;
  addTextHotspot: (sceneId: string, payload: { text: string; yaw: number; pitch: number }) => void;
  startTextPlacement: (payload: PendingTextDraft) => void;
  placePendingText: (sceneId: string, coords: { yaw: number; pitch: number }) => void;
  cancelTextPlacement: () => void;
  selectHotspot: (hotspotId: string | null) => void;
  updateHotspot: (hotspotId: string, patch: Partial<Hotspot>, options?: { history?: boolean }) => void;
  setHotspotDestinationCamera: (hotspotId: string, camera: Partial<CameraState>, options?: { history?: boolean }) => void;
  moveHotspot: (hotspotId: string, point: PolygonPoint, coords?: { yaw?: number; pitch?: number }) => void;
  createLinearTourTemplate: () => void;
  removeHotspot: (hotspotId: string) => void;

  addFloorPlanMarker: (floorPlanSceneId: string, point: PolygonPoint) => string | null;
  selectFloorPlanMarker: (markerId: string | null) => void;
  updateFloorPlanMarker: (markerId: string, patch: Partial<FloorPlanMarker>, options?: { history?: boolean }) => void;
  moveFloorPlanMarker: (markerId: string, point: PolygonPoint) => void;
  removeFloorPlanMarker: (markerId: string) => void;

  startPolygonDraft: (options?: { shape?: "polygon" | "polyline"; space?: "aerial" | "panorama" }) => void;
  addDraftPolygonPoint: (point: PolygonPoint) => void;
  cancelPolygonDraft: () => void;
  closePolygonDraft: () => void;
  selectPolygon: (polygonId: string | null) => void;
  updatePolygon: (polygonId: string, patch: Partial<PolygonHotspot>, options?: { history?: boolean }) => void;
  updatePolygonVertex: (polygonId: string, vertexIndex: number, point: PolygonPoint) => void;
  movePolygon: (polygonId: string, delta: PolygonPoint) => void;
  duplicatePolygon: (polygonId: string) => void;
  deletePolygon: (polygonId: string) => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  checkpointHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Modals
  addModal: (modal: Omit<ModalContent, "id" | "createdAt" | "updatedAt">) => string;
  updateModal: (id: string, patch: Partial<ModalContent>) => void;
  removeModal: (id: string) => void;

  // Skin elements
  addSkinElement: (el: Omit<SkinElement, "id">) => string;
  updateSkinElement: (id: string, patch: Partial<SkinElement>) => void;
  removeSkinElement: (id: string) => void;

  // Presets
  addPreset: (preset: Omit<HotspotPreset, "id" | "createdAt">) => void;
  removePreset: (id: string) => void;

  // Z-index / layer reorder
  setElementZIndex: (kind: "polygon" | "hotspot", id: string, zIndex: number) => void;
  reorderSceneElements: (sceneId: string, polygonIds: string[], hotspotIds: string[]) => void;
}

interface PersistedEditorState {
  project: Project;
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
  hotspots: Record<string, Hotspot>;
  floorPlanMarkers: Record<string, FloorPlanMarker>;
  sceneOverlays: Record<string, SceneOverlay>;
  lots: Record<string, Lot>;
  connections: SceneConnection[];
  modals: Record<string, ModalContent>;
  skinElements: Record<string, SkinElement>;
  presets: HotspotPreset[];
  activeSceneId: string | null;
  activeTab: EditorTab;
  editorMode: EditorMode;
  toolMode: ToolMode;
  pendingHotspot: PendingHotspotDraft | null;
  pendingText: PendingTextDraft | null;
  selection: EditorSelection;
}

const defaultCamera: CameraState = {
  yaw: 0,
  pitch: 0,
  fov: 75,
  panX: 0,
  panY: 0,
  zoom: 1,
};

function normalizePoint(point: PolygonPoint) {
  return {
    x: Math.max(0, Math.min(1, point.x)),
    y: Math.max(0, Math.min(1, point.y)),
  };
}

function isFinitePoint(point: PolygonPoint | undefined | null): point is PolygonPoint {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function normalizeYaw(yaw: number) {
  return ((((yaw + 180) % 360) + 360) % 360) - 180;
}

function positionToYawPitch(point: PolygonPoint) {
  return {
    yaw: point.x * 360 - 180,
    pitch: 90 - point.y * 180,
  };
}

function getTargetSceneIdFromHotspot(hotspot: Pick<PointHotspot, "actionConfig" | "metadata">) {
  return hotspot.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || "";
}

function clearRemovedSceneActionTarget(actionConfig: ActionConfig[], removedSceneId: string) {
  return actionConfig.map((action) =>
    action.type === "openScene" && action.targetSceneId === removedSceneId
      ? {
          ...action,
          targetSceneId: "",
        }
      : action
  );
}

function sanitizeNavigationMetadata(metadata: Record<string, unknown>, removedSceneId: string) {
  const nextMetadata = { ...metadata };

  if (String(nextMetadata.targetSceneId || "") === removedSceneId) {
    nextMetadata.targetSceneId = "";
    nextMetadata.navigationIssue = "missing-target";
    nextMetadata.lastRemovedTargetSceneId = removedSceneId;
  }

  return nextMetadata;
}

function clearRemovedSceneNavigationReferences<T extends { actionConfig: ActionConfig[]; metadata: Record<string, unknown> }>(
  item: T,
  removedSceneId: string
): T {
  return {
    ...item,
    actionConfig: clearRemovedSceneActionTarget(item.actionConfig, removedSceneId),
    metadata: sanitizeNavigationMetadata(item.metadata, removedSceneId),
  };
}

function sanitizeNavigationReferences<T extends { actionConfig: ActionConfig[]; metadata: Record<string, unknown> }>(
  item: T,
  validSceneIds: Set<string>
): T {
  const targetSceneId =
    item.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId ||
    String(item.metadata?.targetSceneId || "");

  if (!targetSceneId || validSceneIds.has(targetSceneId)) {
    return item;
  }

  return {
    ...item,
    actionConfig: clearRemovedSceneActionTarget(item.actionConfig, targetSceneId),
    metadata: sanitizeNavigationMetadata(item.metadata, targetSceneId),
  };
}

function offsetPolygonPoints(points: PolygonPoint[], offset = 0.012) {
  return points.map((point) =>
    normalizePoint({
      x: point.x + offset,
      y: point.y + offset,
    })
  );
}

function cloneActionConfig(actionConfig: ActionConfig[]) {
  return actionConfig.map((action) => ({
    ...action,
    id: uid("action"),
  }));
}

function clearModalActionReferences(actions: ActionConfig[], removedModalId: string) {
  let changed = false;
  const nextActions = actions.map((action) => {
    if (action.type !== "openModal" || action.modalId !== removedModalId) {
      return action;
    }

    changed = true;
    return {
      ...action,
      enabled: false,
      modalId: "",
    };
  });

  return changed ? nextActions : actions;
}

function createPolygonDuplicate(
  polygon: PolygonHotspot,
  sceneId: string,
  name = `${polygon.name} copia`,
  offset = 0.012
): PolygonHotspot {
  return {
    ...polygon,
    id: uid("poly"),
    sceneId,
    name,
    points: offsetPolygonPoints(polygon.points, offset),
    actionConfig: cloneActionConfig(polygon.actionConfig),
    metadata: { ...polygon.metadata },
  };
}

function createHotspotDuplicate(
  hotspot: PlaceableHotspot,
  sceneId: string,
  name = `${hotspot.name} copia`
): PlaceableHotspot {
  if (hotspot.type === "point") {
    const current = hotspot.yaw !== undefined && hotspot.pitch !== undefined ? { yaw: hotspot.yaw, pitch: hotspot.pitch } : positionToYawPitch(hotspot.position);
    const nextYaw = normalizeYaw(current.yaw + 4);
    const nextPitch = Math.max(-85, Math.min(85, current.pitch - 1));
    return {
      ...hotspot,
      id: uid("hotspot"),
      sceneId,
      name,
      position: yawPitchToNormalizedPoint(nextYaw, nextPitch),
      yaw: nextYaw,
      pitch: nextPitch,
      actionConfig: cloneActionConfig(hotspot.actionConfig),
      metadata: { ...hotspot.metadata },
    };
  }

  if (hotspot.type === "text") {
    const current = hotspot.yaw !== undefined && hotspot.pitch !== undefined ? { yaw: hotspot.yaw, pitch: hotspot.pitch } : positionToYawPitch(hotspot.position);
    const nextYaw = normalizeYaw(current.yaw + 4);
    const nextPitch = Math.max(-85, Math.min(85, current.pitch - 1));
    return {
      ...hotspot,
      id: uid("hotspot"),
      sceneId,
      name,
      position: yawPitchToNormalizedPoint(nextYaw, nextPitch),
      yaw: nextYaw,
      pitch: nextPitch,
      actionConfig: cloneActionConfig(hotspot.actionConfig),
      metadata: { ...hotspot.metadata },
    };
  }

  return {
    ...hotspot,
    id: uid("hotspot"),
    sceneId,
    name,
    actionConfig: cloneActionConfig(hotspot.actionConfig),
    metadata: { ...hotspot.metadata },
  };
}

function cloneClipboardHotspot(hotspot: Hotspot): PlaceableHotspot | null {
  if (hotspot.type === "point") {
    const fallbackPoint = isFinitePoint(hotspot.position) ? normalizePoint(hotspot.position) : { x: 0.5, y: 0.5 };
    return {
      ...hotspot,
      position: fallbackPoint,
      yaw: Number.isFinite(hotspot.yaw) ? hotspot.yaw : positionToYawPitch(fallbackPoint).yaw,
      pitch: Number.isFinite(hotspot.pitch) ? hotspot.pitch : positionToYawPitch(fallbackPoint).pitch,
      actionConfig: cloneActionConfig(hotspot.actionConfig),
      metadata: { ...hotspot.metadata },
    };
  }

  if (hotspot.type === "text") {
    const fallbackPoint = isFinitePoint(hotspot.position) ? normalizePoint(hotspot.position) : { x: 0.5, y: 0.5 };
    return {
      ...hotspot,
      position: fallbackPoint,
      yaw: Number.isFinite(hotspot.yaw) ? hotspot.yaw : positionToYawPitch(fallbackPoint).yaw,
      pitch: Number.isFinite(hotspot.pitch) ? hotspot.pitch : positionToYawPitch(fallbackPoint).pitch,
      actionConfig: cloneActionConfig(hotspot.actionConfig),
      metadata: { ...hotspot.metadata },
    };
  }

  if (hotspot.type === "image") {
    return {
      ...hotspot,
      position: isFinitePoint(hotspot.position) ? normalizePoint(hotspot.position) : { x: 0.5, y: 0.5 },
      actionConfig: cloneActionConfig(hotspot.actionConfig),
      metadata: { ...hotspot.metadata },
    };
  }

  return null;
}

function yawPitchToNormalizedPoint(yaw: number, pitch: number): PolygonPoint {
  const wrappedYaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
  return normalizePoint({
    x: (wrappedYaw + 180) / 360,
    y: (90 - pitch) / 180,
  });
}

function readImageMeta(file: File): Promise<{ imageUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ imageUrl: objectUrl, width: img.width, height: img.height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = objectUrl;
  });
}

function createDefaultProject(): {
  project: Project;
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
} {
  const now = nowIso();
  const project: Project = {
    id: uid("project"),
    name: "Proyecto 360 Inmobiliario",
    createdAt: now,
    updatedAt: now,
    initialSceneId: undefined,
    sceneOrder: [],
    assets: [],
    branding: {
      brandName: "Adaptic 360 Studio",
    },
    theme: {
      name: "Minimal Light",
      primary: "#0ea5e9",
      accent: "#60a5fa",
      background: "#f6f7fb",
      panel: "#ffffff",
      text: "#111827",
    },
  };

  return {
    project,
    scenes: {},
    polygons: {},
  };
}

const defaults = createDefaultProject();
const EMPTY_IDS: string[] = [];
const HISTORY_LIMIT = 80;

function isPersistableScene(scene: Scene | undefined) {
  if (!scene) return false;
  if (scene.localAssetId) return true;
  return !scene.imageUrl.startsWith("blob:") && !scene.thumbnailUrl.startsWith("blob:");
}

function createPersistedDefaults(): PersistedEditorState {
  return {
    project: defaults.project,
    scenes: {},
    polygons: {},
    hotspots: {},
    floorPlanMarkers: {},
    sceneOverlays: {},
    lots: {},
    connections: [],
    modals: {},
    skinElements: {},
    presets: [],
    activeSceneId: null,
    activeTab: "scenes",
    editorMode: "edit",
    toolMode: "select",
    selection: { type: "scene", id: null },
    pendingHotspot: null,
    pendingText: null,
  };
}

function sanitizePersistedState(rawState?: Partial<PersistedEditorState>): PersistedEditorState {
  const base = createPersistedDefaults();
  if (!rawState) return base;

  const scenes = Object.fromEntries(
    Object.entries(rawState.scenes ?? {}).filter(([, scene]) => isPersistableScene(scene))
  );
  const validSceneIds = new Set(Object.keys(scenes));
  const polygons = Object.fromEntries(
    Object.entries(rawState.polygons ?? {})
      .filter(([, polygon]) => validSceneIds.has(polygon.sceneId))
      .map(([polygonId, polygon]) => [polygonId, sanitizeNavigationReferences(polygon, validSceneIds)])
  );
  const hotspots = Object.fromEntries(
    Object.entries(rawState.hotspots ?? {})
      .filter(([, hotspot]) => validSceneIds.has(hotspot.sceneId))
      .map(([hotspotId, hotspot]) => [hotspotId, sanitizeNavigationReferences(hotspot, validSceneIds)])
  );
  const floorPlanMarkers = Object.fromEntries(
    Object.entries(rawState.floorPlanMarkers ?? {})
      .filter(([, marker]) => validSceneIds.has(marker.floorPlanSceneId))
      .map(([markerId, marker]) => [
        markerId,
        {
          ...marker,
          x: normalizePoint({ x: marker.x, y: marker.y }).x,
          y: normalizePoint({ x: marker.x, y: marker.y }).y,
          targetSceneId:
            marker.targetSceneId &&
            validSceneIds.has(marker.targetSceneId) &&
            scenes[marker.targetSceneId]?.type === "panorama360"
              ? marker.targetSceneId
              : "",
        },
      ])
  );
  const sceneOverlays = Object.fromEntries(
    Object.entries(rawState.sceneOverlays ?? {}).filter(([, overlay]) => validSceneIds.has(overlay.sceneId))
  );

  const normalizedScenes = Object.fromEntries(
    Object.entries(scenes).map(([sceneId, scene]) => [
      sceneId,
      {
        ...scene,
        polygonIds: scene.polygonIds.filter((polygonId) => polygonId in polygons),
        hotspotIds: scene.hotspotIds.filter((hotspotId) => hotspotId in hotspots),
        overlayIds: scene.overlayIds.filter((overlayId) => overlayId in sceneOverlays),
      },
    ])
  );

  const sceneOrder = (rawState.project?.sceneOrder ?? []).filter((sceneId) => sceneId in normalizedScenes);
  const activeSceneId =
    rawState.activeSceneId && rawState.activeSceneId in normalizedScenes
      ? rawState.activeSceneId
      : sceneOrder[0] ?? null;

  return {
    project: {
      ...base.project,
      ...rawState.project,
      sceneOrder,
      initialSceneId:
        rawState.project?.initialSceneId && rawState.project.initialSceneId in normalizedScenes
          ? rawState.project.initialSceneId
          : activeSceneId ?? undefined,
    },
    scenes: normalizedScenes,
    polygons,
    hotspots,
    floorPlanMarkers,
    sceneOverlays,
    lots: rawState.lots ?? {},
    connections: (rawState.connections ?? []).filter(
      (connection) =>
        validSceneIds.has(connection.fromSceneId) &&
        validSceneIds.has(connection.toSceneId) &&
        (!connection.hotspotId || connection.hotspotId in hotspots)
    ),
    modals: (rawState as Partial<PersistedEditorState>).modals ?? {},
    skinElements: (rawState as Partial<PersistedEditorState>).skinElements ?? {},
    presets: (rawState as Partial<PersistedEditorState>).presets ?? [],
    activeSceneId,
    activeTab: rawState.activeTab ?? base.activeTab,
    editorMode: rawState.editorMode ?? base.editorMode,
    toolMode: rawState.toolMode ?? base.toolMode,
    pendingHotspot: null,
    pendingText: null,
    selection:
      rawState.selection &&
      rawState.selection.id &&
      ((rawState.selection.type === "polygon" && rawState.selection.id in polygons) ||
        (rawState.selection.type === "hotspot" && rawState.selection.id in hotspots) ||
        (rawState.selection.type === "floorPlanMarker" && rawState.selection.id in floorPlanMarkers) ||
        (rawState.selection.type === "scene" && rawState.selection.id in normalizedScenes))
        ? rawState.selection
        : {
            type: "scene",
            id: activeSceneId,
          },
  };
}

function captureHistorySnapshot(state: EditorStore): HistorySnapshot {
  return {
    project: state.project,
    scenes: state.scenes,
    polygons: state.polygons,
    hotspots: state.hotspots,
    floorPlanMarkers: state.floorPlanMarkers,
    sceneOverlays: state.sceneOverlays,
    lots: state.lots,
    connections: state.connections,
    modals: state.modals,
    skinElements: state.skinElements,
    activeSceneId: state.activeSceneId,
    activeTab: state.activeTab,
    editorMode: state.editorMode,
    toolMode: state.toolMode,
    selection: state.selection,
  };
}

export const useEditorStore = create<EditorStore>()(
  persist(
    (set, get) => {
      const pushHistory = () =>
        set((state) => ({
          historyPast: [...state.historyPast, captureHistorySnapshot(state)].slice(-HISTORY_LIMIT),
          historyFuture: [],
        }));

      return ({
      project: defaults.project,
      scenes: defaults.scenes,
      polygons: defaults.polygons,
      hotspots: {},
      floorPlanMarkers: {},
      sceneOverlays: {},
      lots: {},
      connections: [],
      modals: {},
      skinElements: {},
      presets: [],
      activeSceneId: null,
      activeTab: "scenes",
      editorMode: "edit",
      toolMode: "select",
      selection: { type: "scene", id: null },
      draftPolygon: null,
      pendingHotspot: null,
      pendingText: null,
      clipboardItem: null,
      historyPast: [],
      historyFuture: [],
      localAssetsReady: false,

      setProjectName: (name) =>
        set((state) => ({
          project: { ...state.project, name, updatedAt: nowIso() },
        })),

      setActiveTab: (tab) => set({ activeTab: tab }),
      setEditorMode: (mode) =>
        set((state) => ({
          editorMode: mode,
          ...(mode === "preview"
            ? {
                toolMode: "select" as ToolMode,
                draftPolygon: null,
                pendingHotspot: null,
                pendingText: null,
                selection: { type: "scene", id: state.activeSceneId } as EditorSelection,
              }
            : {}),
        })),
      setToolMode: (tool) =>
        set(() => ({
          toolMode: tool,
          ...(tool === "select" ? { pendingHotspot: null, pendingText: null, draftPolygon: null } : {}),
        })),
      saveProjectSnapshot: () =>
        set((state) => ({
          project: { ...state.project, updatedAt: nowIso() },
        })),
      importProjectSnapshot: (payload) => {
        debugEditorStore("action:importProjectSnapshot", {
          sceneCount: Object.keys(payload.scenes).length,
          polygonCount: Object.keys(payload.polygons).length,
          hotspotCount: Object.keys(payload.hotspots).length,
          floorPlanMarkerCount: Object.keys(payload.floorPlanMarkers ?? {}).length,
        });
        const sanitized = sanitizePersistedState({
          project: payload.project,
          scenes: payload.scenes,
          polygons: payload.polygons,
          hotspots: payload.hotspots,
          floorPlanMarkers: payload.floorPlanMarkers ?? {},
          sceneOverlays: payload.sceneOverlays,
          lots: payload.lots,
          connections: payload.connections,
          modals: payload.modals ?? {},
          activeSceneId:
            payload.project.initialSceneId || payload.project.sceneOrder[0] || Object.keys(payload.scenes)[0] || null,
          activeTab: "scenes",
          editorMode: "edit",
          toolMode: "select",
          selection: {
            type: "scene",
            id: payload.project.initialSceneId || payload.project.sceneOrder[0] || Object.keys(payload.scenes)[0] || null,
          },
        });

        set({
          ...sanitized,
          draftPolygon: null,
          pendingHotspot: null,
          pendingText: null,
          clipboardItem: null,
          historyPast: [],
          historyFuture: [],
        });
      },
      normalizeSceneTypes: () =>
        set((state) => {
          debugEditorStore("action:normalizeSceneTypes", {
            sceneCount: Object.keys(state.scenes).length,
          });
          const nextScenes = Object.fromEntries(
            Object.entries(state.scenes).map(([sceneId, scene]) => [
              sceneId,
              {
                ...scene,
                type: inferSceneType(scene.name, scene.width, scene.height),
              },
            ])
          );

          return {
            scenes: nextScenes,
          };
        }),
      bootstrapSceneLibrary: async () => {
        debugEditorStore("action:bootstrapSceneLibrary:start", {
          sceneCount: Object.keys(get().scenes).length,
        });
        set({ localAssetsReady: false });
        const localScenes = Object.entries(get().scenes).filter(([, scene]) => {
          if (!scene.localAssetId) return false;
          return (
            !scene.imageUrl ||
            !scene.thumbnailUrl ||
            scene.imageUrl.startsWith("blob:") ||
            scene.thumbnailUrl.startsWith("blob:")
          );
        });

        if (!localScenes.length) {
          debugEditorStore("action:bootstrapSceneLibrary:no-local-scenes");
          set({ localAssetsReady: true });
          return;
        }

        const objectUrlCache = new Map<string, string>();

        await Promise.all(
          localScenes.map(async ([sceneId, scene]) => {
            const assetId = scene.localAssetId;
            if (!assetId || objectUrlCache.has(assetId)) return;

            try {
              const blob = await getSceneAsset(assetId);
              if (!blob) return;
              objectUrlCache.set(assetId, URL.createObjectURL(blob));
            } catch (error) {
              console.error(`No se pudo rehidratar la escena local ${sceneId}.`, error);
            }
          })
        );

        if (!objectUrlCache.size) {
          debugEditorStore("action:bootstrapSceneLibrary:no-restored-urls");
          set({ localAssetsReady: true });
          return;
        }

        set((state) => {
          debugEditorStore("action:bootstrapSceneLibrary:apply-restored-urls", {
            restoredCount: objectUrlCache.size,
          });
          let changed = false;
          const nextScenes = { ...state.scenes };

          for (const [sceneId, scene] of Object.entries(state.scenes)) {
            if (!scene.localAssetId) continue;
            const restoredUrl = objectUrlCache.get(scene.localAssetId);
            if (!restoredUrl) continue;

            nextScenes[sceneId] = {
              ...scene,
              imageUrl: restoredUrl,
              thumbnailUrl: restoredUrl,
            };
            changed = true;
          }

          return changed ? { scenes: nextScenes, localAssetsReady: true } : { localAssetsReady: true };
        });
      },

      addSceneFromFile: async (file, type) => {
        pushHistory();
        const nextLocalAssetId = uid("asset");
        const meta = await readImageMeta(file);
        const now = nowIso();
        const sceneId = uid("scene");
        const sceneName = file.name.replace(/\.[^/.]+$/, "");
        let localAssetId: string | undefined;

        try {
          await saveSceneAsset(nextLocalAssetId, file);
          localAssetId = nextLocalAssetId;
        } catch (error) {
          console.error(`No se pudo persistir localmente la escena ${sceneName}.`, error);
        }

        const scene: Scene = {
          id: sceneId,
          name: sceneName,
          type: inferSceneType(file.name, meta.width, meta.height) || type,
          width: meta.width,
          height: meta.height,
          imageUrl: meta.imageUrl,
          thumbnailUrl: meta.imageUrl,
          localAssetId,
          createdAt: now,
          updatedAt: now,
          camera: { ...defaultCamera },
          polygonIds: [],
          hotspotIds: [],
          overlayIds: [],
        };

        set((state) => ({
          scenes: { ...state.scenes, [sceneId]: scene },
          project: {
            ...state.project,
            sceneOrder: [...state.project.sceneOrder, sceneId],
            updatedAt: nowIso(),
          },
          activeSceneId: sceneId,
          selection: { type: "scene", id: sceneId },
          activeTab: "scenes",
          localAssetsReady: true,
        }));
      },

      setSceneType: (sceneId, type) => {
        pushHistory();
        set((state) => {
          const scene = state.scenes[sceneId];
          if (!scene) return state;
          return {
            scenes: {
              ...state.scenes,
              [sceneId]: {
                ...scene,
                type,
                updatedAt: nowIso(),
              },
            },
          };
        });
      },

      selectScene: (sceneId) =>
        set({
          activeSceneId: sceneId,
          selection: { type: "scene", id: sceneId },
          draftPolygon: null,
          pendingHotspot: null,
          toolMode: "select",
        }),

      selectFloorPlanMarker: (markerId) =>
        set((state) => {
          debugEditorStore("action:selectFloorPlanMarker", {
            markerId,
            activeSceneId: state.activeSceneId,
            previousSelectionType: state.selection.type,
            previousSelectionId: state.selection.id,
          });
          return {
            selection: markerId ? { type: "floorPlanMarker", id: markerId } : { type: "scene", id: state.activeSceneId },
            toolMode: "select",
          };
        }),

      setSceneCamera: (sceneId, camera) =>
        set((state) => {
          const scene = state.scenes[sceneId];
          if (!scene) return state;
          return {
            scenes: {
              ...state.scenes,
              [sceneId]: {
                ...scene,
                camera: {
                  ...scene.camera,
                  ...camera,
                },
                updatedAt: nowIso(),
              },
            },
          };
        }),

      duplicateScene: (sceneId) => {
        pushHistory();
        const state = get();
        const source = state.scenes[sceneId];
        if (!source) return;
        const now = nowIso();
        const clonedSceneId = uid("scene");

        const polygonIdMap = new Map<string, string>();
        const clonedPolygons: Record<string, PolygonHotspot> = {};
        source.polygonIds.forEach((polygonId) => {
          const polygon = state.polygons[polygonId];
          if (!polygon) return;
          const clonedPolygonId = uid("poly");
          polygonIdMap.set(polygonId, clonedPolygonId);
          clonedPolygons[clonedPolygonId] = {
            ...polygon,
            id: clonedPolygonId,
            sceneId: clonedSceneId,
            name: `${polygon.name} copia`,
            points: polygon.points.map((point) => ({ ...point })),
            actionConfig: cloneActionConfig(polygon.actionConfig),
            metadata: { ...polygon.metadata },
          };
        });

        const hotspotIdMap = new Map<string, string>();
        const clonedHotspots: Record<string, Hotspot> = {};
        source.hotspotIds.forEach((hotspotId) => {
          const hotspot = state.hotspots[hotspotId];
          if (!hotspot) return;
          const clonedHotspotId = uid("hotspot");
          hotspotIdMap.set(hotspotId, clonedHotspotId);
          clonedHotspots[clonedHotspotId] = {
            ...hotspot,
            id: clonedHotspotId,
            sceneId: clonedSceneId,
            name: `${hotspot.name} copia`,
            actionConfig: cloneActionConfig(hotspot.actionConfig),
            metadata: { ...hotspot.metadata },
          };
        });

        const duplicatedScene: Scene = {
          ...source,
          id: clonedSceneId,
          name: `${source.name} copia`,
          createdAt: now,
          updatedAt: now,
          polygonIds: source.polygonIds.map((id) => polygonIdMap.get(id)).filter(Boolean) as string[],
          hotspotIds: source.hotspotIds.map((id) => hotspotIdMap.get(id)).filter(Boolean) as string[],
        };

        set((current) => ({
          scenes: { ...current.scenes, [clonedSceneId]: duplicatedScene },
          polygons: { ...current.polygons, ...clonedPolygons },
          hotspots: { ...current.hotspots, ...clonedHotspots },
          project: {
            ...current.project,
            sceneOrder: [...current.project.sceneOrder, clonedSceneId],
            updatedAt: nowIso(),
          },
          activeSceneId: clonedSceneId,
          selection: { type: "scene", id: clonedSceneId },
        }));
      },

      removeScene: (sceneId) => {
        pushHistory();
        const state = get();
        if (state.project.sceneOrder.length <= 1) return;

        const nextScenes = { ...state.scenes };
        const nextPolygons = { ...state.polygons };
        const nextHotspots = { ...state.hotspots };
        const nextFloorPlanMarkers = { ...state.floorPlanMarkers };
        const nextSceneOverlays = { ...state.sceneOverlays };
        const removed = nextScenes[sceneId];
        if (!removed) return;
        const orphanedLocalAssetId =
          removed.localAssetId &&
          !Object.values(state.scenes).some(
            (scene) => scene.id !== sceneId && scene.localAssetId === removed.localAssetId
          )
            ? removed.localAssetId
            : null;
        removed.polygonIds.forEach((polygonId) => {
          delete nextPolygons[polygonId];
        });
        removed.hotspotIds.forEach((hotspotId) => {
          delete nextHotspots[hotspotId];
        });
        removed.overlayIds.forEach((overlayId) => {
          delete nextSceneOverlays[overlayId];
        });
        for (const markerId of Object.keys(nextFloorPlanMarkers)) {
          const marker = nextFloorPlanMarkers[markerId];
          if (marker.floorPlanSceneId === sceneId) {
            delete nextFloorPlanMarkers[markerId];
            continue;
          }
          if (marker.targetSceneId === sceneId) {
            nextFloorPlanMarkers[markerId] = {
              ...marker,
              targetSceneId: "",
            };
          }
        }
        delete nextScenes[sceneId];

        for (const hotspotId of Object.keys(nextHotspots)) {
          nextHotspots[hotspotId] = clearRemovedSceneNavigationReferences(nextHotspots[hotspotId], sceneId);
        }

        for (const polygonId of Object.keys(nextPolygons)) {
          nextPolygons[polygonId] = clearRemovedSceneNavigationReferences(nextPolygons[polygonId], sceneId);
        }

        const sceneOrder = state.project.sceneOrder.filter((id) => id !== sceneId);
        const activeSceneId = state.activeSceneId === sceneId ? sceneOrder[0] ?? null : state.activeSceneId;

        set({
          scenes: nextScenes,
          polygons: nextPolygons,
          hotspots: nextHotspots,
          floorPlanMarkers: nextFloorPlanMarkers,
          sceneOverlays: nextSceneOverlays,
          connections: state.connections.filter(
            (connection) => connection.fromSceneId !== sceneId && connection.toSceneId !== sceneId
          ),
          activeSceneId,
          selection: { type: "scene", id: activeSceneId },
          project: {
            ...state.project,
            sceneOrder,
            initialSceneId:
              state.project.initialSceneId === sceneId ? activeSceneId ?? undefined : state.project.initialSceneId,
            updatedAt: nowIso(),
          },
        });

        if (orphanedLocalAssetId) {
          void deleteSceneAsset(orphanedLocalAssetId).catch((error) => {
            console.error(`No se pudo limpiar el asset local ${orphanedLocalAssetId}.`, error);
          });
        }
      },

      addFloorPlanMarker: (floorPlanSceneId, point) => {
        debugEditorStore("action:addFloorPlanMarker:start", {
          floorPlanSceneId,
          point,
        });
        const scene = get().scenes[floorPlanSceneId];
        if (!scene || scene.type !== "aerialImage") return null;

        pushHistory();
        const markerId = uid("fp-marker");
        const normalizedPoint = normalizePoint(point);
        debugEditorStore("action:addFloorPlanMarker:commit", {
          markerId,
          floorPlanSceneId,
          normalizedPoint,
        });
        set((state) => ({
          floorPlanMarkers: {
            ...state.floorPlanMarkers,
            [markerId]: {
              id: markerId,
              floorPlanSceneId,
              targetSceneId: "",
              x: normalizedPoint.x,
              y: normalizedPoint.y,
              icon: "pin",
              label: "Nuevo marcador",
            },
          },
          selection: { type: "floorPlanMarker", id: markerId },
          toolMode: "select",
        }));

        return markerId;
      },

      updateFloorPlanMarker: (markerId, patch, options) => {
        set((state) => {
          debugEditorStore("action:updateFloorPlanMarker", {
            markerId,
            patch,
            history: options?.history ?? null,
          });
          const marker = state.floorPlanMarkers[markerId];
          if (!marker) return state;

          const nextPoint = normalizePoint({
            x: patch.x ?? marker.x,
            y: patch.y ?? marker.y,
          });
          const targetSceneId =
            patch.targetSceneId !== undefined
              ? patch.targetSceneId && state.scenes[patch.targetSceneId]?.type === "panorama360"
                ? patch.targetSceneId
                : ""
              : marker.targetSceneId;
          const nextLabel = patch.label ?? marker.label;
          const nextIcon = patch.icon ?? marker.icon;

          const unchanged =
            marker.x === nextPoint.x &&
            marker.y === nextPoint.y &&
            (marker.targetSceneId || "") === (targetSceneId || "") &&
            (marker.label || "") === (nextLabel || "") &&
            (marker.icon || "") === (nextIcon || "");

          if (unchanged) {
            debugEditorStore("action:updateFloorPlanMarker:unchanged", {
              markerId,
            });
            return state;
          }

          const shouldTrackHistory = options?.history !== false;
          if (shouldTrackHistory) {
            return {
              historyPast: [...state.historyPast, captureHistorySnapshot(state)].slice(-HISTORY_LIMIT),
              historyFuture: [],
              floorPlanMarkers: {
                ...state.floorPlanMarkers,
                [markerId]: {
                  ...marker,
                  ...patch,
                  x: nextPoint.x,
                  y: nextPoint.y,
                  targetSceneId,
                  label: nextLabel,
                  icon: nextIcon,
                },
              },
            };
          }

          return {
            floorPlanMarkers: {
              ...state.floorPlanMarkers,
              [markerId]: {
                ...marker,
                ...patch,
                x: nextPoint.x,
                y: nextPoint.y,
                targetSceneId,
                label: nextLabel,
                icon: nextIcon,
              },
            },
          };
        });
      },

      moveFloorPlanMarker: (markerId, point) => {
        set((state) => {
          debugEditorStore("action:moveFloorPlanMarker", {
            markerId,
            point,
          });
          const marker = state.floorPlanMarkers[markerId];
          if (!marker) return state;
          const normalizedPoint = normalizePoint(point);
          return {
            floorPlanMarkers: {
              ...state.floorPlanMarkers,
              [markerId]: {
                ...marker,
                x: normalizedPoint.x,
                y: normalizedPoint.y,
              },
            },
          };
        });
      },

      removeFloorPlanMarker: (markerId) => {
        debugEditorStore("action:removeFloorPlanMarker:start", {
          markerId,
        });
        pushHistory();
        set((state) => {
          debugEditorStore("action:removeFloorPlanMarker:commit", {
            markerId,
            selectedMarkerId: state.selection.type === "floorPlanMarker" ? state.selection.id : null,
          });
          if (!state.floorPlanMarkers[markerId]) return state;
          const nextMarkers = { ...state.floorPlanMarkers };
          delete nextMarkers[markerId];
          return {
            floorPlanMarkers: nextMarkers,
            selection:
              state.selection.type === "floorPlanMarker" && state.selection.id === markerId
                ? { type: "scene", id: state.activeSceneId }
                : state.selection,
          };
        });
      },

      moveScene: (sceneId, direction) => {
        pushHistory();
        const state = get();
        const order = [...state.project.sceneOrder];
        const currentIndex = order.indexOf(sceneId);
        if (currentIndex < 0) return;
        const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
        if (targetIndex < 0 || targetIndex >= order.length) return;
        [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];
        set((current) => ({
          project: { ...current.project, sceneOrder: order, updatedAt: nowIso() },
        }));
      },

      addSceneLinkHotspot: (sceneId, payload) => {
        pushHistory();
        set((state) => {
          const scene = state.scenes[sceneId];
          if (!scene) return state;

          const targetScene =
            payload.targetSceneId && payload.targetSceneId !== sceneId ? state.scenes[payload.targetSceneId] : null;

          const hotspotId = uid("hotspot");
          const connectionId = targetScene ? uid("connection") : null;
          const actionConfig = targetScene
            ? [
                {
                  id: uid("action"),
                  type: "openScene" as const,
                  enabled: true,
                  label: `Abrir ${targetScene.name}`,
                  targetSceneId: targetScene.id,
                },
              ]
            : [];
          const metadata = targetScene ? { targetSceneId: targetScene.id } : {};

          return {
            hotspots: {
              ...state.hotspots,
              [hotspotId]: {
                id: hotspotId,
                sceneId,
                type: "point",
                name: payload.name.trim() || "Nuevo hotspot",
                visible: true,
                locked: false,
                position: yawPitchToNormalizedPoint(payload.yaw, payload.pitch),
                yaw: payload.yaw,
                pitch: payload.pitch,
                tooltip: payload.tooltip?.trim() || "",
                icon: state.pendingHotspot?.icon || "arrow-up",
                color: state.pendingHotspot?.color || "#ffffff",
                borderColor: state.pendingHotspot?.borderColor || "#ffffff",
                backgroundColor: state.pendingHotspot?.backgroundColor || "rgba(15, 23, 42, 0.72)",
                backgroundOpacity: state.pendingHotspot?.backgroundOpacity ?? 0.72,
                size: state.pendingHotspot?.size || 46,
                opacity: state.pendingHotspot?.opacity ?? 1,
                glow: state.pendingHotspot?.glow ?? 0.22,
                glowColor: state.pendingHotspot?.glowColor || "#38bdf8",
                actionConfig,
                metadata,
              },
            },
            connections: targetScene
              ? [
                  ...state.connections,
                  {
                    id: connectionId!,
                    fromSceneId: sceneId,
                    toSceneId: targetScene.id,
                    hotspotId,
                    destinationCamera: {
                      ...targetScene.camera,
                      ...(state.pendingHotspot?.destinationCamera || {}),
                      ...(payload.destinationCamera || {}),
                    },
                  },
                ]
              : state.connections,
            scenes: {
              ...state.scenes,
              [sceneId]: {
                ...scene,
                hotspotIds: [...scene.hotspotIds, hotspotId],
                updatedAt: nowIso(),
              },
            },
            selection: { type: "hotspot", id: hotspotId },
            activeTab: "hotspots",
            pendingHotspot: null,
            toolMode: "select",
          };
        });
      },

      startHotspotPlacement: (payload) =>
        set({
          pendingHotspot: payload,
          pendingText: null,
          toolMode: "hotspot",
          activeTab: "hotspots",
        }),

      placePendingHotspot: (sceneId, coords) => {
        const state = get();
        const pendingHotspot = state.pendingHotspot;
        const scene = state.scenes[sceneId];
        if (!pendingHotspot || !scene || scene.type !== "panorama360") return;

        state.addSceneLinkHotspot(sceneId, {
          name: pendingHotspot.name,
          tooltip: pendingHotspot.tooltip,
          targetSceneId: pendingHotspot.targetSceneId,
          yaw: coords.yaw,
          pitch: coords.pitch,
          destinationCamera: pendingHotspot.destinationCamera,
        });
      },

      cancelHotspotPlacement: () =>
        set({
          pendingHotspot: null,
          toolMode: "select",
        }),

      addTextHotspot: (sceneId, payload) => {
        pushHistory();
        set((state) => {
          const scene = state.scenes[sceneId];
          if (!scene) return state;

          const hotspotId = uid("hotspot");
          const nextText = state.pendingText?.text?.trim() || payload.text.trim() || "Nuevo texto";
          return {
            hotspots: {
              ...state.hotspots,
              [hotspotId]: {
                id: hotspotId,
                sceneId,
                type: "text",
                name: nextText,
                visible: true,
                locked: false,
                position: yawPitchToNormalizedPoint(payload.yaw, payload.pitch),
                text: nextText,
                yaw: payload.yaw,
                pitch: payload.pitch,
                color: state.pendingText?.color || "#ffffff",
                backgroundColor: state.pendingText?.backgroundColor || "rgba(15, 23, 42, 0.82)",
                backgroundOpacity: state.pendingText?.backgroundOpacity ?? 0.82,
                fontSize: state.pendingText?.fontSize || 20,
                fontFamily: state.pendingText?.fontFamily || "Inter",
                fontWeight: state.pendingText?.fontWeight || 700,
                opacity: state.pendingText?.opacity ?? 1,
                glow: state.pendingText?.glow ?? 0.12,
                glowColor: state.pendingText?.glowColor || "#ffffff",
                actionConfig: [],
                metadata: {
                  kind: "label",
                },
              },
            },
            scenes: {
              ...state.scenes,
              [sceneId]: {
                ...scene,
                hotspotIds: [...scene.hotspotIds, hotspotId],
                updatedAt: nowIso(),
              },
            },
            pendingText: null,
            toolMode: "select",
            selection: { type: "hotspot", id: hotspotId },
          };
        });
      },

      startTextPlacement: (payload) =>
        set({
          pendingText: payload,
          pendingHotspot: null,
          toolMode: "text",
          activeTab: "hotspots",
        }),

      placePendingText: (sceneId, coords) => {
        const state = get();
        const pendingText = state.pendingText;
        const scene = state.scenes[sceneId];
        if (!pendingText || !scene || scene.type !== "panorama360") return;
        state.addTextHotspot(sceneId, {
          text: pendingText.text,
          yaw: coords.yaw,
          pitch: coords.pitch,
        });
      },

      cancelTextPlacement: () =>
        set({
          pendingText: null,
          toolMode: "select",
        }),

      selectHotspot: (hotspotId) =>
        set({
          selection: hotspotId ? { type: "hotspot", id: hotspotId } : { type: "scene", id: get().activeSceneId },
        }),

      updateHotspot: (hotspotId, patch, options) => {
        if (options?.history !== false) {
          pushHistory();
        }
        set((state) => {
          const hotspot = state.hotspots[hotspotId];
          if (!hotspot) return state;
          const nextHotspot = {
            ...hotspot,
            ...patch,
          } as Hotspot;
          let nextConnections = state.connections;

          if (nextHotspot.type === "point") {
            const targetSceneId = getTargetSceneIdFromHotspot(nextHotspot);
            const existingConnection = state.connections.find((connection) => connection.hotspotId === hotspotId);
            const nextMetadata = { ...(nextHotspot.metadata || {}) } as Record<string, unknown>;

            nextConnections = state.connections.filter((connection) => connection.hotspotId !== hotspotId);

            if (targetSceneId && state.scenes[targetSceneId] && nextHotspot.sceneId !== targetSceneId) {
              nextMetadata.targetSceneId = targetSceneId;
              delete nextMetadata.navigationIssue;
              delete nextMetadata.lastRemovedTargetSceneId;
              nextConnections.push({
                id: existingConnection?.id || uid("connection"),
                fromSceneId: nextHotspot.sceneId,
                toSceneId: targetSceneId,
                hotspotId,
                destinationCamera:
                  existingConnection?.toSceneId === targetSceneId && existingConnection.destinationCamera
                    ? { ...existingConnection.destinationCamera }
                    : { ...state.scenes[targetSceneId].camera },
              });
            } else {
              nextMetadata.targetSceneId = "";
            }

            nextHotspot.metadata = nextMetadata;
          }

          return {
            hotspots: {
              ...state.hotspots,
              [hotspotId]: nextHotspot,
            },
            connections: nextConnections,
          };
        });
      },

      setHotspotDestinationCamera: (hotspotId, camera, options) => {
        if (options?.history !== false) {
          pushHistory();
        }
        set((state) => {
          const connectionIndex = state.connections.findIndex((connection) => connection.hotspotId === hotspotId);
          if (connectionIndex < 0) return state;

          const nextConnections = [...state.connections];
          const existingConnection = nextConnections[connectionIndex];
          const targetScene = state.scenes[existingConnection.toSceneId];
          nextConnections[connectionIndex] = {
            ...existingConnection,
            destinationCamera: {
              ...(targetScene?.camera || { yaw: 0, pitch: 0, fov: 75 }),
              ...(existingConnection.destinationCamera || {}),
              ...camera,
            },
          };

          return {
            connections: nextConnections,
          };
        });
      },

      moveHotspot: (hotspotId, point, coords) => {
        set((state) => {
          const hotspot = state.hotspots[hotspotId];
          if (!hotspot || hotspot.locked) return state;
          return {
            hotspots: {
              ...state.hotspots,
              [hotspotId]: {
                ...hotspot,
                position: normalizePoint(point),
                ...(coords?.yaw !== undefined ? { yaw: coords.yaw } : {}),
                ...(coords?.pitch !== undefined ? { pitch: coords.pitch } : {}),
              },
            },
          };
        });
      },

      createLinearTourTemplate: () => {
        pushHistory();
        set((state) => {
          const panoramaIds = state.project.sceneOrder.filter((sceneId) => state.scenes[sceneId]?.type === "panorama360");
          if (panoramaIds.length < 2) return state;

          const nextHotspots = { ...state.hotspots };
          const nextScenes = { ...state.scenes };
          const nextConnections = state.connections.filter((connection) => {
            const hotspotId = connection.hotspotId;
            if (!hotspotId) return true;
            const hotspot = state.hotspots[hotspotId];
            if (!hotspot) return true;
            return hotspot.metadata?.templateId !== "linear-tour";
          });

          Object.values(state.hotspots).forEach((hotspot) => {
            if (hotspot.metadata?.templateId !== "linear-tour") return;
            delete nextHotspots[hotspot.id];
            const parentScene = nextScenes[hotspot.sceneId];
            if (parentScene) {
              nextScenes[hotspot.sceneId] = {
                ...parentScene,
                hotspotIds: parentScene.hotspotIds.filter((id) => id !== hotspot.id),
              };
            }
          });

          panoramaIds.forEach((sceneId, index) => {
            const scene = nextScenes[sceneId];
            if (!scene) return;
            const prevSceneId = panoramaIds[index - 1];
            const nextSceneId = panoramaIds[index + 1];
            const sceneHotspotIds = [...scene.hotspotIds];

            const createTemplateHotspot = (targetSceneId: string, label: string, yaw: number) => {
              const hotspotId = uid("hotspot");
              nextHotspots[hotspotId] = {
                id: hotspotId,
                sceneId,
                type: "point",
                name: label,
                visible: true,
                locked: false,
                position: { x: 0.5, y: 0.5 },
                yaw,
                pitch: -2,
                tooltip: label,
                actionConfig: [
                  {
                    id: uid("action"),
                    type: "openScene",
                    enabled: true,
                    label,
                    targetSceneId,
                  },
                ],
                metadata: {
                  targetSceneId,
                  templateId: "linear-tour",
                },
              };
              nextConnections.push({
                id: uid("connection"),
                fromSceneId: sceneId,
                toSceneId: targetSceneId,
                hotspotId,
                destinationCamera: { ...nextScenes[targetSceneId].camera },
              });
              sceneHotspotIds.push(hotspotId);
            };

            if (prevSceneId && nextScenes[prevSceneId]) {
              createTemplateHotspot(prevSceneId, `Volver a ${nextScenes[prevSceneId].name}`, -35);
            }
            if (nextSceneId && nextScenes[nextSceneId]) {
              createTemplateHotspot(nextSceneId, `Ir a ${nextScenes[nextSceneId].name}`, 35);
            }

            nextScenes[sceneId] = {
              ...scene,
              hotspotIds: sceneHotspotIds,
              updatedAt: nowIso(),
            };
          });

          return {
            hotspots: nextHotspots,
            scenes: nextScenes,
            connections: nextConnections,
            activeTab: "hotspots",
          };
        });
      },

      removeHotspot: (hotspotId) => {
        pushHistory();
        set((state) => {
          const hotspot = state.hotspots[hotspotId];
          if (!hotspot) return state;
          const scene = state.scenes[hotspot.sceneId];
          if (!scene) return state;

          const nextHotspots = { ...state.hotspots };
          delete nextHotspots[hotspotId];

          return {
            hotspots: nextHotspots,
            connections: state.connections.filter((connection) => connection.hotspotId !== hotspotId),
            scenes: {
              ...state.scenes,
              [scene.id]: {
                ...scene,
                hotspotIds: scene.hotspotIds.filter((id) => id !== hotspotId),
                updatedAt: nowIso(),
              },
            },
            selection:
              state.selection.type === "hotspot" && state.selection.id === hotspotId
                ? { type: "scene", id: scene.id }
                : state.selection,
          };
        });
      },

      startPolygonDraft: (options) => {
        const sceneId = get().activeSceneId;
        const scene = sceneId ? get().scenes[sceneId] : null;
        if (!sceneId) return;
        set({
          draftPolygon: {
            sceneId,
            shape: options?.shape || "polygon",
            space: options?.space || (scene?.type === "panorama360" ? "panorama" : "aerial"),
            points: [],
          },
          pendingHotspot: null,
          pendingText: null,
          toolMode: options?.shape === "polyline" ? "polyline" : "polygon",
          selection: { type: "scene", id: sceneId },
        });
      },

      addDraftPolygonPoint: (point) =>
        set((state) => {
          if (!state.draftPolygon) return state;
          return {
            draftPolygon: {
              ...state.draftPolygon,
              points: [...state.draftPolygon.points, normalizePoint(point)],
            },
          };
        }),

      cancelPolygonDraft: () => set({ draftPolygon: null, toolMode: "select" }),

      closePolygonDraft: () => {
        pushHistory();
        const state = get();
        const draft = state.draftPolygon;
        if (!draft) return;
        const minPoints = draft.shape === "polyline" ? 2 : 3;
        if (draft.points.length < minPoints) return;
        const polygonId = uid("poly");
        const scene = state.scenes[draft.sceneId];
        if (!scene) return;

        const polygon: PolygonHotspot = {
          id: polygonId,
          sceneId: draft.sceneId,
          type: "polygon",
          shape: draft.shape,
          space: draft.space,
          name: draft.shape === "polyline" ? `Línea ${scene.polygonIds.length + 1}` : `Polígono ${scene.polygonIds.length + 1}`,
          points: draft.points.map((point) => ({ ...point })),
          visible: true,
          locked: false,
          layer: "default",
          zIndex: 1,
          tooltip: "",
          lotId: "",
          style: {
            strokeColor: draft.shape === "polyline" ? "#22c55e" : "#f8fafc",
            fillColor: draft.shape === "polyline" ? "#22c55e" : "#38bdf8",
            opacity: draft.shape === "polyline" ? 1 : 0.3,
            strokeWidth: draft.shape === "polyline" ? 8 : 3,
            glowOpacity: draft.shape === "polyline" ? 0.18 : 0,
            hoverColor: "#22d3ee",
            selectedColor: "#facc15",
          },
          actionConfig: [],
          metadata: {
            pathMode: "straight",
          },
        };

        set((current) => ({
          polygons: { ...current.polygons, [polygonId]: polygon },
          scenes: {
            ...current.scenes,
            [draft.sceneId]: {
              ...current.scenes[draft.sceneId],
              polygonIds: [...current.scenes[draft.sceneId].polygonIds, polygonId],
              updatedAt: nowIso(),
            },
          },
          draftPolygon: null,
          toolMode: "select",
          selection: { type: "polygon", id: polygonId },
        }));
      },

      selectPolygon: (polygonId) =>
        set({
          selection: polygonId ? { type: "polygon", id: polygonId } : { type: "scene", id: get().activeSceneId },
        }),

      updatePolygon: (polygonId, patch, options) => {
        if (options?.history !== false) {
          pushHistory();
        }
        set((state) => {
          const polygon = state.polygons[polygonId];
          if (!polygon) return state;
          return {
            polygons: {
              ...state.polygons,
              [polygonId]: {
                ...polygon,
                ...patch,
              },
            },
          };
        });
      },

      updatePolygonVertex: (polygonId, vertexIndex, point) => {
        set((state) => {
          const polygon = state.polygons[polygonId];
          if (!polygon || polygon.locked) return state;
          const nextPoints = [...polygon.points];
          nextPoints[vertexIndex] = normalizePoint(point);
          return {
            polygons: {
              ...state.polygons,
              [polygonId]: {
                ...polygon,
                points: nextPoints,
              },
            },
          };
        });
      },

      movePolygon: (polygonId, delta) => {
        set((state) => {
          const polygon = state.polygons[polygonId];
          if (!polygon || polygon.locked) return state;
          const nextPoints = polygon.points.map((point) =>
            normalizePoint({
              x: point.x + delta.x,
              y: point.y + delta.y,
            })
          );
          return {
            polygons: {
              ...state.polygons,
              [polygonId]: {
                ...polygon,
                points: nextPoints,
              },
            },
          };
        });
      },

      duplicatePolygon: (polygonId) => {
        pushHistory();
        const state = get();
        const polygon = state.polygons[polygonId];
        if (!polygon) return;
        const scene = state.scenes[polygon.sceneId];
        if (!scene) return;
        const duplicate = createPolygonDuplicate(polygon, scene.id);

        set((current) => ({
          polygons: { ...current.polygons, [duplicate.id]: duplicate },
          scenes: {
            ...current.scenes,
            [scene.id]: {
              ...scene,
              polygonIds: [...scene.polygonIds, duplicate.id],
              updatedAt: nowIso(),
            },
          },
          selection: { type: "polygon", id: duplicate.id },
        }));
      },

      deletePolygon: (polygonId) => {
        pushHistory();
        const state = get();
        const polygon = state.polygons[polygonId];
        if (!polygon) return;
        const scene = state.scenes[polygon.sceneId];
        if (!scene) return;
        const nextPolygons = { ...state.polygons };
        delete nextPolygons[polygonId];
        set({
          polygons: nextPolygons,
          scenes: {
            ...state.scenes,
            [scene.id]: {
              ...scene,
              polygonIds: scene.polygonIds.filter((id) => id !== polygonId),
              updatedAt: nowIso(),
            },
          },
          selection: { type: "scene", id: scene.id },
        });
      },

      copySelected: () => {
        const state = get();
        if (state.selection.type === "polygon" && state.selection.id) {
          const polygon = state.polygons[state.selection.id];
          if (!polygon) return;
          set({
            clipboardItem: {
              kind: "polygon",
              sourceSceneId: polygon.sceneId,
              data: {
                ...polygon,
                points: polygon.points.map((point) => ({ ...point })),
                actionConfig: cloneActionConfig(polygon.actionConfig),
                metadata: { ...polygon.metadata },
              },
            },
          });
          return;
        }

        if (state.selection.type === "hotspot" && state.selection.id) {
          const hotspot = state.hotspots[state.selection.id];
          if (!hotspot) return;
          const cloned = cloneClipboardHotspot(hotspot);
          if (!cloned) return;
          set({
            clipboardItem: {
              kind: "hotspot",
              sourceSceneId: hotspot.sceneId,
              data: cloned,
            },
          });
        }
      },

      pasteClipboard: () => {
        const state = get();
        const activeSceneId = state.activeSceneId;
        const clipboardItem = state.clipboardItem;
        if (!activeSceneId || !clipboardItem) return;
        const scene = state.scenes[activeSceneId];
        if (!scene) return;
        pushHistory();

        if (clipboardItem.kind === "polygon") {
          const polygon = clipboardItem.data as PolygonHotspot;
          const duplicate = createPolygonDuplicate(polygon, activeSceneId, `${polygon.name} copia`);
          set((current) => ({
            polygons: { ...current.polygons, [duplicate.id]: duplicate },
            scenes: {
              ...current.scenes,
              [activeSceneId]: {
                ...current.scenes[activeSceneId],
                polygonIds: [...current.scenes[activeSceneId].polygonIds, duplicate.id],
                updatedAt: nowIso(),
              },
            },
            selection: { type: "polygon", id: duplicate.id },
          }));
          return;
        }

        const hotspot = clipboardItem.data as PlaceableHotspot;
        if (!hotspot || (hotspot.type !== "point" && hotspot.type !== "text" && hotspot.type !== "image")) return;
        const duplicate = createHotspotDuplicate(hotspot, activeSceneId, `${hotspot.name} copia`);
        const targetSceneId =
          duplicate.type === "point"
            ? duplicate.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId || ""
            : "";

        set((current) => {
          const nextConnections = [...current.connections];
          if (duplicate.type === "point" && targetSceneId && current.scenes[targetSceneId]) {
            nextConnections.push({
              id: uid("connection"),
              fromSceneId: activeSceneId,
              toSceneId: targetSceneId,
              hotspotId: duplicate.id,
              destinationCamera: { ...current.scenes[targetSceneId].camera },
            });
          }

          return {
            hotspots: { ...current.hotspots, [duplicate.id]: duplicate },
            connections: nextConnections,
            scenes: {
              ...current.scenes,
              [activeSceneId]: {
                ...current.scenes[activeSceneId],
                hotspotIds: [...current.scenes[activeSceneId].hotspotIds, duplicate.id],
                updatedAt: nowIso(),
              },
            },
            selection: { type: "hotspot", id: duplicate.id },
          };
        });
      },

      duplicateSelected: () => {
        const { selection, duplicatePolygon, pasteClipboard, copySelected, hotspots, scenes } = get();
        if (selection.type === "polygon" && selection.id) {
          duplicatePolygon(selection.id);
          return;
        }

        if (selection.type === "hotspot" && selection.id) {
          const hotspot = hotspots[selection.id];
          if (!hotspot || !scenes[hotspot.sceneId]) return;
          copySelected();
          pasteClipboard();
        }
      },

      deleteSelected: () => {
        const { selection, deletePolygon, removeHotspot, removeFloorPlanMarker } = get();
        if (selection.type === "polygon" && selection.id) {
          deletePolygon(selection.id);
        }
        if (selection.type === "hotspot" && selection.id) {
          removeHotspot(selection.id);
        }
        if (selection.type === "floorPlanMarker" && selection.id) {
          removeFloorPlanMarker(selection.id);
        }
      },
      checkpointHistory: () => {
        pushHistory();
      },

      // ─── Modals ───────────────────────────────────────────────────────────
      addModal: (modal) => {
        pushHistory();
        const id = uid("modal");
        const now = nowIso();
        set((state) => ({
          modals: {
            ...state.modals,
            [id]: { ...modal, id, createdAt: now, updatedAt: now },
          },
        }));
        return id;
      },
      updateModal: (id, patch) => {
        set((state) => {
          const modal = state.modals[id];
          if (!modal) return state;
          return {
            modals: { ...state.modals, [id]: { ...modal, ...patch, updatedAt: nowIso() } },
          };
        });
      },
      removeModal: (id) => {
        pushHistory();
        set((state) => {
          const next = { ...state.modals };
          delete next[id];
          const nextHotspots = Object.fromEntries(
            Object.entries(state.hotspots).map(([hotspotId, hotspot]) => {
              const nextActionConfig = clearModalActionReferences(hotspot.actionConfig, id);
              return [
                hotspotId,
                nextActionConfig === hotspot.actionConfig ? hotspot : { ...hotspot, actionConfig: nextActionConfig },
              ];
            })
          );
          const nextPolygons = Object.fromEntries(
            Object.entries(state.polygons).map(([polygonId, polygon]) => {
              const nextActionConfig = clearModalActionReferences(polygon.actionConfig, id);
              return [
                polygonId,
                nextActionConfig === polygon.actionConfig ? polygon : { ...polygon, actionConfig: nextActionConfig },
              ];
            })
          );

          return {
            modals: next,
            hotspots: nextHotspots,
            polygons: nextPolygons,
          };
        });
      },

      // ─── Skin elements ────────────────────────────────────────────────────
      addSkinElement: (el) => {
        pushHistory();
        const id = uid("skin");
        set((state) => ({
          skinElements: { ...state.skinElements, [id]: { ...el, id } },
        }));
        return id;
      },
      updateSkinElement: (id, patch) => {
        set((state) => {
          const el = state.skinElements[id];
          if (!el) return state;
          return { skinElements: { ...state.skinElements, [id]: { ...el, ...patch } } };
        });
      },
      removeSkinElement: (id) => {
        pushHistory();
        set((state) => {
          const next = { ...state.skinElements };
          delete next[id];
          return { skinElements: next };
        });
      },

      // ─── Presets ──────────────────────────────────────────────────────────
      addPreset: (preset) => {
        const id = uid("preset");
        set((state) => ({
          presets: [...state.presets, { ...preset, id, createdAt: nowIso() }],
        }));
      },
      removePreset: (id) => {
        set((state) => ({ presets: state.presets.filter((p) => p.id !== id) }));
      },

      // ─── Z-index / layer reorder ──────────────────────────────────────────
      setElementZIndex: (kind, id, zIndex) => {
        pushHistory();
        if (kind === "polygon") {
          set((state) => {
            const polygon = state.polygons[id];
            if (!polygon) return state;
            return { polygons: { ...state.polygons, [id]: { ...polygon, zIndex } } };
          });
        } else {
          set((state) => {
            const hotspot = state.hotspots[id];
            if (!hotspot) return state;
            return { hotspots: { ...state.hotspots, [id]: { ...hotspot, zIndex } as Hotspot } };
          });
        }
      },

      reorderSceneElements: (sceneId, polygonIds, hotspotIds) => {
        pushHistory();
        set((state) => {
          const scene = state.scenes[sceneId];
          if (!scene) return state;
          return {
            scenes: {
              ...state.scenes,
              [sceneId]: { ...scene, polygonIds, hotspotIds, updatedAt: nowIso() },
            },
          };
        });
      },

      undo: () => {
        const state = get();
        const previous = state.historyPast[state.historyPast.length - 1];
        if (!previous) return;
        const current = captureHistorySnapshot(state);
        set({
          ...previous,
          draftPolygon: null,
          pendingHotspot: null,
          pendingText: null,
          historyPast: state.historyPast.slice(0, -1),
          historyFuture: [current, ...state.historyFuture].slice(0, HISTORY_LIMIT),
        });
      },
      redo: () => {
        const state = get();
        const next = state.historyFuture[0];
        if (!next) return;
        const current = captureHistorySnapshot(state);
        set({
          ...next,
          draftPolygon: null,
          pendingHotspot: null,
          pendingText: null,
          historyPast: [...state.historyPast, current].slice(-HISTORY_LIMIT),
          historyFuture: state.historyFuture.slice(1),
        });
      },
    })},
    {
      name: EDITOR_PERSIST_KEY,
      version: 5,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState) => sanitizePersistedState(persistedState as Partial<PersistedEditorState>),
      partialize: (state): PersistedEditorState =>
        sanitizePersistedState({
          project: state.project,
          scenes: state.scenes,
          polygons: state.polygons,
          hotspots: state.hotspots,
          floorPlanMarkers: state.floorPlanMarkers,
          sceneOverlays: state.sceneOverlays,
          lots: state.lots,
          connections: state.connections,
          modals: state.modals,
          skinElements: state.skinElements,
          presets: state.presets,
          activeSceneId: state.activeSceneId,
          activeTab: state.activeTab,
          editorMode: state.editorMode,
          toolMode: state.toolMode,
          pendingHotspot: null,
          selection: state.selection,
        }),
    }
  )
);

export function useActiveScene() {
  return useEditorStore((state) => {
    if (!state.activeSceneId) return null;
    return state.scenes[state.activeSceneId] ?? null;
  });
}

export function useActiveScenePolygons() {
  return useEditorStore((state) => {
    if (!state.activeSceneId) return EMPTY_IDS;
    const scene = state.scenes[state.activeSceneId];
    if (!scene) return EMPTY_IDS;
    return scene.polygonIds;
  });
}

export function useActiveSceneHotspots() {
  return useEditorStore((state) => {
    if (!state.activeSceneId) return EMPTY_IDS;
    const scene = state.scenes[state.activeSceneId];
    if (!scene) return EMPTY_IDS;
    return scene.hotspotIds;
  });
}

export function useActiveSceneFloorPlanMarkers() {
  return useEditorStore((state) => {
    if (!state.activeSceneId) return EMPTY_IDS;
    return Object.values(state.floorPlanMarkers)
      .filter((marker) => marker.floorPlanSceneId === state.activeSceneId)
      .map((marker) => marker.id);
  });
}

export function createEmptyAction(type: ActionConfig["type"]): ActionConfig {
  return {
    id: uid("action"),
    type,
    enabled: true,
  };
}
