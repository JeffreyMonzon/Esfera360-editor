import type { SceneType } from "@/types/domain";

const PANORAMA_RATIO = 2;
const PANORAMA_RATIO_TOLERANCE = 0.12;

export function isPanoramaAspectRatio(width: number, height: number) {
  if (!width || !height) return false;
  const ratio = width / height;
  return Math.abs(ratio - PANORAMA_RATIO) <= PANORAMA_RATIO_TOLERANCE;
}

export function inferSceneType(name: string, width: number, height: number): SceneType {
  if (isPanoramaAspectRatio(width, height)) return "panorama360";
  if (/360|pano|equirectangular|vr/i.test(name)) return "panorama360";
  return "aerialImage";
}
