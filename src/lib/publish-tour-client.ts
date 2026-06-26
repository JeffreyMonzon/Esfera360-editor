import { upload } from "@vercel/blob/client";
import { useEditorStore } from "@/store/editor-store";
import type { CloudProjectPayload, PublishedTourPayload } from "@/lib/published-tour";
import type { Scene } from "@/types/domain";

interface PublishResponse {
  projectId: string;
  tourBlobUrl: string;
  publicUrl: string;
}

interface SaveProjectResponse {
  projectId: string;
  blobUrl: string;
  editorUrl: string;
}

interface UploadedSceneAssets {
  imageUrl: string;
  thumbnailUrl: string;
}

function sanitizeFileName(value: string) {
  return value.replace(/[^a-z0-9._-]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function roundEven(value: number) {
  const rounded = Math.round(value);
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

function createCanvas(width: number, height: number) {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function canvasToBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  type: string,
  quality: number
) {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type, quality });
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("No se pudo optimizar la imagen para publicación."));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

async function optimizeSceneBlobForDelivery(
  blob: Blob,
  scene: Scene,
  namespace: "projects" | "tours"
) {
  if (namespace === "tours") {
    const contentType = blob.type || "image/jpeg";
    const extension = contentType.split("/")[1] || "jpg";
    return {
      blob,
      extension,
      contentType,
    };
  }

  const isPanorama = scene.type === "panorama360";
  const targetMaxWidth = isPanorama ? 4096 : 2560;
  const quality = 0.8;
  const shouldResize = scene.width > targetMaxWidth;
  const shouldReencode = blob.size > 4 * 1024 * 1024 || blob.type !== "image/webp";

  if (!shouldResize && !shouldReencode) {
    return {
      blob,
      extension: blob.type.split("/")[1] || "webp",
      contentType: blob.type || "image/webp",
    };
  }

  const sourceBitmap = await createImageBitmap(blob);
  const aspectRatio = sourceBitmap.width / sourceBitmap.height || scene.width / scene.height || 2;
  const targetWidth = shouldResize ? clamp(roundEven(targetMaxWidth), 1024, sourceBitmap.width) : sourceBitmap.width;
  const targetHeight = shouldResize
    ? clamp(roundEven(targetWidth / aspectRatio), 512, sourceBitmap.height)
    : sourceBitmap.height;

  const canvas = createCanvas(targetWidth, targetHeight);
  const context = canvas.getContext("2d");
  if (!context) {
    sourceBitmap.close();
    throw new Error("No se pudo preparar el canvas para optimizar la escena.");
  }

  context.drawImage(sourceBitmap, 0, 0, targetWidth, targetHeight);
  sourceBitmap.close();

  const optimizedBlob = await canvasToBlob(canvas, "image/webp", quality);
  return {
    blob: optimizedBlob,
    extension: "webp",
    contentType: "image/webp",
  };
}

async function optimizeSceneThumbnailForDelivery(blob: Blob, scene: Scene) {
  const isPanorama = scene.type === "panorama360";
  const sourceBitmap = await createImageBitmap(blob);
  const aspectRatio = sourceBitmap.width / sourceBitmap.height || scene.width / scene.height || 2;
  const targetWidth = clamp(roundEven(isPanorama ? 960 : 720), 480, sourceBitmap.width);
  const targetHeight = clamp(roundEven(targetWidth / aspectRatio), 320, sourceBitmap.height);

  const canvas = createCanvas(targetWidth, targetHeight);
  const context = canvas.getContext("2d");
  if (!context) {
    sourceBitmap.close();
    throw new Error("No se pudo preparar la preview de la escena.");
  }

  context.drawImage(sourceBitmap, 0, 0, targetWidth, targetHeight);
  sourceBitmap.close();

  const optimizedBlob = await canvasToBlob(canvas, "image/webp", 0.5);
  return {
    blob: optimizedBlob,
    extension: "webp",
    contentType: "image/webp",
  };
}

function buildPublishedPayload(): PublishedTourPayload {
  const state = useEditorStore.getState();
  return {
    version: 1,
    publishedAt: new Date().toISOString(),
    project: state.project,
    scenes: state.scenes,
    polygons: state.polygons,
    hotspots: state.hotspots,
    floorPlanMarkers: state.floorPlanMarkers,
    sceneOverlays: state.sceneOverlays,
    lots: state.lots,
    connections: state.connections,
    modals: state.modals,
  };
}

function buildCloudProjectPayload(): CloudProjectPayload {
  const state = useEditorStore.getState();
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    project: state.project,
    scenes: state.scenes,
    polygons: state.polygons,
    hotspots: state.hotspots,
    floorPlanMarkers: state.floorPlanMarkers,
    sceneOverlays: state.sceneOverlays,
    lots: state.lots,
    connections: state.connections,
    modals: state.modals,
  };
}

async function materializeSceneBlob(imageUrl: string, sceneName: string) {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`No se pudo leer la escena ${sceneName}.`);
  }

  return response.blob();
}

async function uploadSceneAssetsToCloud(
  namespace: "projects" | "tours",
  projectId: string,
  scenes: PublishedTourPayload["scenes"] | CloudProjectPayload["scenes"]
) {
  const entries = await Promise.all(
    Object.values(scenes).map(async (scene) => {
      const blob = await materializeSceneBlob(scene.imageUrl, scene.name);
      const optimized = await optimizeSceneBlobForDelivery(blob, scene, namespace);
      const thumbnail = await optimizeSceneThumbnailForDelivery(blob, scene);
      const extension = optimized.extension;
      const fileName = sanitizeFileName(`${scene.id}-${scene.name || "scene"}.${extension}`) || `${scene.id}.jpg`;
      const pathname = `${namespace}/${projectId}/assets/${fileName}`;
      const thumbnailName =
        sanitizeFileName(`${scene.id}-${scene.name || "scene"}-preview.${thumbnail.extension}`) || `${scene.id}-preview.webp`;
      const thumbnailPath = `${namespace}/${projectId}/assets/${thumbnailName}`;

      const [uploaded, uploadedThumbnail] = await Promise.all([
        upload(pathname, optimized.blob, {
          access: "public",
          contentType: optimized.contentType,
          handleUploadUrl: "/api/blob/upload",
          multipart: true,
        }),
        upload(thumbnailPath, thumbnail.blob, {
          access: "public",
          contentType: thumbnail.contentType,
          handleUploadUrl: "/api/blob/upload",
          multipart: true,
        }),
      ]);

      return [
        scene.id,
        {
          imageUrl: uploaded.url,
          thumbnailUrl: uploadedThumbnail.url,
        },
      ] as const;
    })
  );

  return new Map(entries);
}

function withSceneUrls<T extends PublishedTourPayload | CloudProjectPayload>(
  payload: T,
  sceneUrlMap: Map<string, UploadedSceneAssets>
) {
  return {
    ...payload,
    scenes: Object.fromEntries(
      Object.entries(payload.scenes).map(([sceneId, scene]) => {
        const uploaded = sceneUrlMap.get(sceneId);
        return [
          sceneId,
          {
            ...scene,
            imageUrl: uploaded?.imageUrl || scene.imageUrl,
            thumbnailUrl: uploaded?.thumbnailUrl || scene.thumbnailUrl || scene.imageUrl,
          },
        ];
      })
    ),
  } as T;
}

function syncStoreSceneUrls(sceneUrlMap: Map<string, UploadedSceneAssets>) {
  useEditorStore.setState((state) => ({
    scenes: Object.fromEntries(
      Object.entries(state.scenes).map(([sceneId, scene]) => {
        const uploaded = sceneUrlMap.get(sceneId);
        if (!uploaded) {
          return [sceneId, scene];
        }
        return [
          sceneId,
          {
            ...scene,
            imageUrl: uploaded.imageUrl,
            thumbnailUrl: uploaded.thumbnailUrl,
          },
        ];
      })
    ),
  }));
}

export async function saveProjectToCloud() {
  const payload = buildCloudProjectPayload();
  const sceneUrlMap = await uploadSceneAssetsToCloud("projects", payload.project.id, payload.scenes);
  syncStoreSceneUrls(sceneUrlMap);

  const response = await fetch("/api/projects/save", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      payload: withSceneUrls(payload, sceneUrlMap),
    }),
  });

  if (!response.ok) {
    throw new Error((await response.text()) || "No se pudo guardar el proyecto en la nube.");
  }

  return (await response.json()) as SaveProjectResponse;
}

export async function publishCurrentTour() {
  const payload = buildPublishedPayload();
  const sceneUrlMap = await uploadSceneAssetsToCloud("tours", payload.project.id, payload.scenes);
  syncStoreSceneUrls(sceneUrlMap);

  const response = await fetch("/api/tours/publish", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      payload: withSceneUrls(payload, sceneUrlMap),
    }),
  });

  if (!response.ok) {
    throw new Error((await response.text()) || "No se pudo publicar el recorrido.");
  }

  return (await response.json()) as PublishResponse;
}
