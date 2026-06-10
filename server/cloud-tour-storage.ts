import { head, put } from "@vercel/blob";
import type { CloudProjectPayload, PublishedTourPayload } from "../src/lib/published-tour.js";
import { buildCloudEditorUrl, buildPublicTourUrl } from "../src/lib/published-tour.js";

function getReadWriteToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error("Falta configurar BLOB_READ_WRITE_TOKEN en el proyecto del editor 360.");
  }
  return token;
}

function normalizeOrigin(origin: string) {
  return origin.replace(/\/$/, "");
}

async function putJsonBlob(pathname: string, data: unknown) {
  return put(pathname, JSON.stringify(data, null, 2), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json; charset=utf-8",
    token: getReadWriteToken(),
  });
}

async function readJsonBlob<T>(pathname: string) {
  try {
    const metadata = await head(pathname, {
      token: getReadWriteToken(),
    });

    const response = await fetch(metadata.url, {
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function getTourBlobPath(projectId: string) {
  return `tours/${projectId}/project.json`;
}

export function getProjectBlobPath(projectId: string) {
  return `projects/${projectId}/project.json`;
}

export async function savePublishedTour(payload: PublishedTourPayload, origin: string) {
  const projectId = payload.project.id;
  const uploaded = await putJsonBlob(getTourBlobPath(projectId), payload);

  return {
    projectId,
    tourBlobUrl: uploaded.url,
    publicUrl: buildPublicTourUrl(normalizeOrigin(origin), projectId),
  };
}

export async function saveCloudProject(payload: CloudProjectPayload, origin: string) {
  const projectId = payload.project.id;
  const uploaded = await putJsonBlob(getProjectBlobPath(projectId), payload);

  return {
    projectId,
    blobUrl: uploaded.url,
    editorUrl: buildCloudEditorUrl(normalizeOrigin(origin), projectId),
  };
}

export function loadPublishedTour(projectId: string) {
  return readJsonBlob<PublishedTourPayload>(getTourBlobPath(projectId));
}

export function loadCloudProject(projectId: string) {
  return readJsonBlob<CloudProjectPayload>(getProjectBlobPath(projectId));
}
