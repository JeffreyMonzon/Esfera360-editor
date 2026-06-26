export type SceneType = "panorama360" | "aerialImage";
export type EditorMode = "edit" | "preview";
export type EditorTab = "scenes" | "hotspots" | "overlays" | "lots" | "preview" | "settings";

export type LotStatus = "disponible" | "separado" | "vendido" | "bloqueado" | "promocion";

export type ActionType =
  | "openScene"
  | "showLotInfo"
  | "openModal"
  | "openImage"
  | "openVideo"
  | "openUrl"
  | "openWhatsApp"
  | "showTooltip"
  | "localCallback"
  | "highlightRelated"
  | "focusCamera"
  | "showHideElement"
  | "downloadFile"
  | "embedContent";

export interface CameraState {
  yaw: number;
  pitch: number;
  fov: number;
  panX?: number;
  panY?: number;
  zoom?: number;
}

export interface ActionConfig {
  id: string;
  type: ActionType;
  enabled: boolean;
  label?: string;
  order?: number;
  delay?: number;
  // openScene
  targetSceneId?: string;
  // openModal
  modalId?: string;
  // openImage
  imageUrl?: string;
  imageCaption?: string;
  // openVideo
  videoUrl?: string;
  videoCaption?: string;
  // openUrl
  url?: string;
  urlTarget?: "_blank" | "_self";
  // openWhatsApp
  phone?: string;
  message?: string;
  // showTooltip
  tooltipText?: string;
  // focusCamera
  targetYaw?: number;
  targetPitch?: number;
  targetFov?: number;
  // showHideElement
  targetElementId?: string;
  toggleMode?: "show" | "hide" | "toggle";
  // downloadFile
  fileUrl?: string;
  fileName?: string;
  // embedContent
  embedCode?: string;
  // legacy / callback
  lotId?: string;
  callbackName?: string;
  payload?: Record<string, unknown>;
}

export interface OverlayAsset {
  id: string;
  name: string;
  sourceType: "svg" | "png" | "tsx" | "geojson" | "pdf";
  sourceUrl: string;
  createdAt: string;
}

export interface SceneOverlay {
  id: string;
  sceneId: string;
  assetId: string;
  name: string;
  visible: boolean;
  locked: boolean;
  zIndex: number;
  opacity: number;
  position: { x: number; y: number };
  scale: { x: number; y: number };
  rotation: number;
}

export interface PolygonPoint {
  x: number;
  y: number;
}

export interface PolygonStyle {
  strokeColor: string;
  fillColor: string;
  opacity: number;
  strokeWidth: number;
  glowOpacity?: number;
  hoverColor: string;
  selectedColor: string;
}

export interface PolygonHotspot {
  id: string;
  sceneId: string;
  type: "polygon";
  shape?: "polygon" | "polyline";
  space?: "aerial" | "panorama";
  name: string;
  points: PolygonPoint[];
  visible: boolean;
  locked: boolean;
  layer: string;
  zIndex: number;
  tooltip?: string;
  style: PolygonStyle;
  actionConfig: ActionConfig[];
  metadata: Record<string, unknown>;
  lotId?: string;
}

export interface PointHotspot {
  id: string;
  sceneId: string;
  type: "point";
  name: string;
  visible: boolean;
  locked: boolean;
  position: PolygonPoint;
  yaw?: number;
  pitch?: number;
  tooltip?: string;
  icon?: string;
  color?: string;
  borderColor?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  size?: number;
  opacity?: number;
  glow?: number;
  glowColor?: string;
  actionConfig: ActionConfig[];
  metadata: Record<string, unknown>;
}

export interface TextHotspot {
  id: string;
  sceneId: string;
  type: "text";
  name: string;
  visible: boolean;
  locked: boolean;
  position: PolygonPoint;
  text: string;
  yaw?: number;
  pitch?: number;
  color?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  opacity?: number;
  glow?: number;
  glowColor?: string;
  actionConfig: ActionConfig[];
  metadata: Record<string, unknown>;
}

export interface ImageHotspot {
  id: string;
  sceneId: string;
  type: "image";
  name: string;
  visible: boolean;
  locked: boolean;
  position: PolygonPoint;
  imageUrl: string;
  actionConfig: ActionConfig[];
  metadata: Record<string, unknown>;
}

export type Hotspot = PolygonHotspot | PointHotspot | TextHotspot | ImageHotspot;

export interface SceneConnection {
  id: string;
  fromSceneId: string;
  toSceneId: string;
  hotspotId?: string;
  destinationCamera?: CameraState;
}

export interface FloorPlanMarker {
  id: string;
  floorPlanSceneId: string;
  targetSceneId: string;
  x: number;
  y: number;
  icon?: string;
  label?: string;
}

export interface Scene {
  id: string;
  name: string;
  type: SceneType;
  width: number;
  height: number;
  imageUrl: string;
  thumbnailUrl: string;
  localAssetId?: string;
  createdAt: string;
  updatedAt: string;
  camera: CameraState;
  polygonIds: string[];
  hotspotIds: string[];
  overlayIds: string[];
  description?: string;
  autoRotate?: number | null;
}

export interface Lot {
  id: string;
  lotId: string;
  codeId?: string;
  name: string;
  manzana?: string;
  number?: string;
  area?: number;
  price?: number;
  status: LotStatus;
  description?: string;
  colorByStatus?: string;
  metadata: Record<string, unknown>;
}

export interface ThemeConfig {
  name: string;
  primary: string;
  accent: string;
  background: string;
  panel: string;
  text: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  initialSceneId?: string;
  sceneOrder: string[];
  assets: OverlayAsset[];
  branding: {
    logoUrl?: string;
    brandName?: string;
  };
  theme: ThemeConfig;
  autoRotate?: number;
  showSceneTitle?: boolean;
  showNavBar?: boolean;
}

// ─── Modal System ─────────────────────────────────────────────────────────────

export type ModalBlockType = "heading" | "text" | "image" | "video" | "button" | "divider";

export interface ModalBlock {
  id: string;
  type: ModalBlockType;
  // heading / text
  content?: string;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  color?: string;
  align?: "left" | "center" | "right";
  // image
  imageUrl?: string;
  imageAlt?: string;
  // video (YouTube / Vimeo embed or direct mp4)
  videoUrl?: string;
  videoAspect?: "16/9" | "4/3" | "1/1";
  // button
  buttonLabel?: string;
  buttonUrl?: string;
  buttonStyle?: "primary" | "secondary" | "ghost";
  // shared
  paddingTop?: number;
  paddingBottom?: number;
}

export interface ModalContent {
  id: string;
  name: string;
  title?: string;
  width?: number;
  backgroundColor?: string;
  borderRadius?: number;
  overlayOpacity?: number;
  padding?: number;
  blocks: ModalBlock[];
  closeOnOverlay?: boolean;
  showCloseButton?: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─── Skin / UI Overlay Elements ───────────────────────────────────────────────

export type SkinElementType = "button" | "logo" | "label" | "compass";

export interface SkinElement {
  id: string;
  type: SkinElementType;
  name: string;
  visible: boolean;
  locked: boolean;
  zIndex: number;
  x: number;
  y: number;
  anchorX: "left" | "center" | "right";
  anchorY: "top" | "center" | "bottom";
  width?: number;
  height?: number;
  opacity?: number;
  label?: string;
  imageUrl?: string;
  color?: string;
  backgroundColor?: string;
  borderRadius?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  actionConfig?: ActionConfig[];
  sceneIds?: string[];
}

// ─── Presets ──────────────────────────────────────────────────────────────────

export interface HotspotPreset {
  id: string;
  name: string;
  elementType: "point" | "text" | "polygon";
  style: Record<string, unknown>;
  thumbnail?: string;
  createdAt: string;
}
