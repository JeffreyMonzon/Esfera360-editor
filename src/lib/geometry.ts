import type { PolygonPoint } from "@/types/domain";

export function pointInPolygon(point: PolygonPoint, polygon: PolygonPoint[]) {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function normalizePoint(point: PolygonPoint) {
  return {
    x: Math.max(0, Math.min(1, point.x)),
    y: Math.max(0, Math.min(1, point.y)),
  };
}

export function centroid(points: PolygonPoint[]) {
  if (!points.length) return { x: 0, y: 0 };
  const sum = points.reduce((acc, current) => {
    acc.x += current.x;
    acc.y += current.y;
    return acc;
  }, { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}
