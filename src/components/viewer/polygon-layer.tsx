import { useMemo, useRef, useState, type PointerEventHandler } from "react";
import { pointInPolygon } from "@/lib/geometry";
import type { EditorMode, PolygonHotspot, PolygonPoint } from "@/types/domain";

interface DragVertex {
  polygonId: string;
  vertexIndex: number;
}

interface DragPolygon {
  polygonId: string;
  last: PolygonPoint;
}

interface PolygonLayerProps {
  polygons: PolygonHotspot[];
  selectedPolygonId: string | null;
  draftPoints: PolygonPoint[];
  editorMode: EditorMode;
  toolMode: "select" | "polygon";
  interactive?: boolean;
  getPointFromClient?: (clientX: number, clientY: number) => PolygonPoint | null;
  onAddDraftPoint: (point: PolygonPoint) => void;
  onSelectPolygon: (polygonId: string | null) => void;
  onUpdateVertex: (polygonId: string, vertexIndex: number, point: PolygonPoint) => void;
  onMovePolygon: (polygonId: string, delta: PolygonPoint) => void;
  onCheckpointHistory?: () => void;
  onActivatePolygon?: (polygon: PolygonHotspot) => void;
}

function toPixel(point: PolygonPoint, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

function toNormalized(clientX: number, clientY: number, rect: DOMRect) {
  return {
    x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
  };
}

export function PolygonLayer({
  polygons,
  selectedPolygonId,
  draftPoints,
  editorMode,
  toolMode,
  interactive = true,
  getPointFromClient,
  onAddDraftPoint,
  onSelectPolygon,
  onUpdateVertex,
  onMovePolygon,
  onCheckpointHistory,
  onActivatePolygon,
}: PolygonLayerProps) {
  const layerRef = useRef<SVGSVGElement | null>(null);
  const [dragVertex, setDragVertex] = useState<DragVertex | null>(null);
  const [dragPolygon, setDragPolygon] = useState<DragPolygon | null>(null);

  const polygonOrder = useMemo(
    () => [...polygons].sort((a, b) => a.zIndex - b.zIndex).filter((polygon) => polygon.visible),
    [polygons]
  );

  const findPolygonAt = (point: PolygonPoint) => {
    const layer = layerRef.current;
    if (!layer) return null;
    const rect = layer.getBoundingClientRect();
    const px = toPixel(point, rect.width, rect.height);

    const reversed = [...polygonOrder].reverse();
    for (const polygon of reversed) {
      if (polygon.locked && editorMode === "edit") continue;
      const pixelPolygon = polygon.points.map((p) => toPixel(p, rect.width, rect.height));
      if (pointInPolygon(px, pixelPolygon)) return polygon;
    }
    return null;
  };

  const findVertexAt = (point: PolygonPoint) => {
    const layer = layerRef.current;
    if (!layer || !selectedPolygonId) return null;
    const polygon = polygons.find((item) => item.id === selectedPolygonId);
    if (!polygon || polygon.locked) return null;

    const rect = layer.getBoundingClientRect();
    const px = toPixel(point, rect.width, rect.height);
    for (let index = 0; index < polygon.points.length; index += 1) {
      const v = toPixel(polygon.points[index], rect.width, rect.height);
      const distance = Math.hypot(v.x - px.x, v.y - px.y);
      if (distance <= 10) return { polygonId: polygon.id, vertexIndex: index };
    }
    return null;
  };

  const onPointerDown: PointerEventHandler<SVGSVGElement> = (event) => {
    const layer = layerRef.current;
    if (!layer) return;
    const rect = layer.getBoundingClientRect();
    const point = getPointFromClient?.(event.clientX, event.clientY) || toNormalized(event.clientX, event.clientY, rect);

    if (editorMode !== "edit") {
      const polygonHit = findPolygonAt(point);
      if (polygonHit) {
        onActivatePolygon?.(polygonHit);
      }
      return;
    }

    if (toolMode === "polygon") {
      onAddDraftPoint(point);
      return;
    }

    const vertexHit = findVertexAt(point);
    if (vertexHit) {
      onCheckpointHistory?.();
      setDragVertex(vertexHit);
      event.preventDefault();
      return;
    }

    const polygonHit = findPolygonAt(point);
    if (polygonHit) {
      onSelectPolygon(polygonHit.id);
      if (!polygonHit.locked) {
        onCheckpointHistory?.();
        setDragPolygon({ polygonId: polygonHit.id, last: point });
      }
    } else {
      onSelectPolygon(null);
    }
  };

  const onPointerMove: PointerEventHandler<SVGSVGElement> = (event) => {
    const layer = layerRef.current;
    if (!layer) return;
    const rect = layer.getBoundingClientRect();
    const point = getPointFromClient?.(event.clientX, event.clientY) || toNormalized(event.clientX, event.clientY, rect);

    if (dragVertex) {
      onUpdateVertex(dragVertex.polygonId, dragVertex.vertexIndex, point);
      return;
    }
    if (dragPolygon) {
      onMovePolygon(dragPolygon.polygonId, {
        x: point.x - dragPolygon.last.x,
        y: point.y - dragPolygon.last.y,
      });
      setDragPolygon({ ...dragPolygon, last: point });
    }
  };

  const onPointerUp: PointerEventHandler<SVGSVGElement> = () => {
    setDragVertex(null);
    setDragPolygon(null);
  };

  return (
    <svg
      ref={layerRef}
      className={`absolute inset-0 z-30 h-full w-full ${interactive ? "" : "pointer-events-none"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      {polygonOrder.map((polygon) => {
        const points = polygon.points.map((point) => `${point.x * 100} ${point.y * 100}`).join(", ");
        const selected = editorMode === "edit" && polygon.id === selectedPolygonId;
        const fillColor = polygon.style.fillColor;
        const strokeColor = polygon.style.strokeColor;
        const glowOpacity = polygon.style.glowOpacity || 0;
        return (
          <g key={polygon.id}>
            {glowOpacity > 0 && (
              <polygon
                points={points}
                fill={polygon.shape === "polyline" ? "transparent" : strokeColor}
                fillOpacity={polygon.shape === "polyline" ? 0 : glowOpacity * 0.4}
                stroke={strokeColor}
                strokeOpacity={glowOpacity}
                strokeWidth={polygon.style.strokeWidth + 10}
                className="blur-[6px]"
              />
            )}
            {polygon.shape === "polyline" ? (
              <polyline
                points={points}
                fill="none"
                stroke={strokeColor}
                strokeWidth={polygon.style.strokeWidth}
                strokeOpacity={polygon.style.opacity}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="cursor-pointer"
              />
            ) : (
              <polygon
                points={points}
                fill={fillColor}
                fillOpacity={polygon.style.opacity}
                stroke={strokeColor}
                strokeWidth={polygon.style.strokeWidth}
                className="cursor-pointer"
              />
            )}
            {selected &&
              (polygon.shape === "polyline" ? (
                <polyline
                  points={points}
                  fill="none"
                  stroke={polygon.style.selectedColor}
                  strokeWidth={polygon.style.strokeWidth + 3}
                  strokeOpacity={0.88}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <polygon
                  points={points}
                  fill="none"
                  stroke={polygon.style.selectedColor}
                  strokeWidth={polygon.style.strokeWidth + 2}
                  strokeOpacity={0.92}
                />
              ))}
          </g>
        );
      })}

      {toolMode === "polygon" && draftPoints.length > 0 && (
        <>
          <polyline
            points={draftPoints.map((point) => `${point.x * 100} ${point.y * 100}`).join(" ")}
            fill="rgba(56,189,248,.2)"
            stroke="#38bdf8"
            strokeWidth={2}
          />
          {draftPoints.map((point, index) => (
            <circle
              key={`draft-${index}`}
              cx={point.x * 100}
              cy={point.y * 100}
              r={4}
              fill="#22d3ee"
              stroke="#f8fafc"
              strokeWidth={1.5}
            />
          ))}
        </>
      )}

      {editorMode === "edit" &&
        selectedPolygonId &&
          polygons
          .find((item) => item.id === selectedPolygonId)
          ?.points.map((point, index) => (
            <circle
              key={`vertex-${index}`}
              cx={point.x * 100}
              cy={point.y * 100}
              r={5}
              fill="#facc15"
              stroke="#020617"
              strokeWidth={2}
            />
          ))}
    </svg>
  );
}
