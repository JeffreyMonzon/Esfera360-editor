import type { SceneType } from "@/types/domain";

export interface AutoSceneSource {
  id: string;
  imageUrl: string;
  name: string;
  type: SceneType;
}

export function getAutoSceneSources(): AutoSceneSource[] {
  return [];
}
