import type { FloorPlanMarker, Hotspot, Lot, ModalContent, PolygonHotspot, Project, Scene, SceneConnection, SceneOverlay } from "../types/domain.js";

interface ProjectSnapshotData {
  project: Project;
  scenes: Record<string, Scene>;
  polygons: Record<string, PolygonHotspot>;
  hotspots: Record<string, Hotspot>;
  floorPlanMarkers?: Record<string, FloorPlanMarker>;
  sceneOverlays: Record<string, SceneOverlay>;
  lots: Record<string, Lot>;
  connections: SceneConnection[];
  modals?: Record<string, ModalContent>;
}

export interface PublishedTourPayload extends ProjectSnapshotData {
  version: 1;
  publishedAt: string;
}

export interface CloudProjectPayload extends ProjectSnapshotData {
  version: 1;
  savedAt: string;
}

function getCurrentPathname() {
  const browserWindow = (globalThis as { window?: { location?: { pathname?: string } } }).window;
  return browserWindow?.location?.pathname || "/";
}

export function getTourProjectIdFromPath(pathname = getCurrentPathname()) {
  const match = pathname.match(/\/tour\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function isTourPath(pathname = getCurrentPathname()) {
  return Boolean(getTourProjectIdFromPath(pathname));
}

export function getCloudProjectIdFromSearch(search = (globalThis as { window?: { location?: { search?: string } } }).window?.location?.search || "") {
  const params = new URLSearchParams(search);
  return params.get("project");
}

export function buildPublicTourUrl(origin: string, projectId: string) {
  return `${origin.replace(/\/$/, "")}/tour/${encodeURIComponent(projectId)}`;
}

export function buildCloudEditorUrl(origin: string, projectId: string) {
  return `${origin.replace(/\/$/, "")}/?project=${encodeURIComponent(projectId)}`;
}
