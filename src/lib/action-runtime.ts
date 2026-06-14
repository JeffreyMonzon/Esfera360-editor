import type { ActionConfig, PointHotspot, PolygonHotspot } from "@/types/domain";

function hasProtocol(value: string) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value);
}

export function getEnabledActions(actions: ActionConfig[]) {
  return actions.filter((action) => action.enabled);
}

export function getTargetSceneIdFromActions(
  item: Pick<PointHotspot | PolygonHotspot, "actionConfig" | "metadata">
) {
  return (
    item.actionConfig.find((action) => action.type === "openScene" && action.enabled)?.targetSceneId ||
    String(item.metadata?.targetSceneId || "")
  );
}

export function normalizeActionUrl(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return hasProtocol(trimmed) ? trimmed : `https://${trimmed}`;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string | undefined) {
  const digits = (phone || "").replace(/[^\d]/g, "");
  if (!digits) return null;

  const url = new URL(`https://wa.me/${digits}`);
  const normalizedMessage = message?.trim();
  if (normalizedMessage) {
    url.searchParams.set("text", normalizedMessage);
  }

  return url.toString();
}
