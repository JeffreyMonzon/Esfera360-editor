import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleDot,
  DoorOpen,
  Info,
  Link2,
  Play,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import type { EditorMode, Hotspot, PointHotspot, PolygonHotspot, PolygonPoint, TextHotspot } from "@/types/domain";
import { createPanoramaProjector, projectPanoramaAngles, samplePanoramaPath, type PanoramaViewState } from "@/lib/panorama";

const iconMap: Record<string, LucideIcon> = {
  "arrow-up": ArrowUp,
  "arrow-right": ArrowRight,
  "arrow-left": ArrowLeft,
  "arrow-down": ArrowDown,
  link: Link2,
  info: Info,
  audio: Volume2,
  play: Play,
  door: DoorOpen,
  dot: CircleDot,
};

function toAlphaColor(color: string | undefined, alpha: number, fallback: string) {
  if (!color || color === "transparent") return "transparent";
  if (color.startsWith("rgba(") || color.startsWith("rgb(")) return color;
  const value = color.startsWith("#") ? color.slice(1) : color;
  const normalized = value.length === 3 ? value.split("").map((char) => char + char).join("") : value;
  if (normalized.length !== 6) return fallback;
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

interface DragVertexState {
  polygonId: string;
  vertexIndex: number;
}

interface DragPolygonState {
  polygonId: string;
  lastPoint: PolygonPoint;
}

interface DragHotspotState {
  hotspotId: string;
}

interface PanoramaOverlayLayerProps {
  getViewState: () => PanoramaViewState | null;
  polygons: PolygonHotspot[];
  hotspots: Hotspot[];
  selectedPolygonId: string | null;
  selectedHotspotId: string | null;
  draftPoints: PolygonPoint[];
  editorMode: EditorMode;
  toolMode: "select" | "polygon" | "polyline" | "hotspot" | "text";
  getPointFromClient: (clientX: number, clientY: number) => { point: PolygonPoint; yaw: number; pitch: number } | null;
  onAddDraftPoint: (point: PolygonPoint) => void;
  onSelectPolygon: (polygonId: string | null) => void;
  onSelectHotspot: (hotspotId: string | null) => void;
  onUpdateVertex: (polygonId: string, vertexIndex: number, point: PolygonPoint) => void;
  onMovePolygon: (polygonId: string, delta: PolygonPoint) => void;
  onMoveHotspot: (hotspotId: string, point: PolygonPoint, coords: { yaw?: number; pitch?: number }) => void;
  onCheckpointHistory: () => void;
  onActivateHotspot: (hotspot: PointHotspot) => void;
  onActivatePolygon?: (polygon: PolygonHotspot) => void;
  onPlacePendingHotspot: (coords: { point: PolygonPoint; yaw: number; pitch: number }) => void;
  onPlacePendingText: (coords: { point: PolygonPoint; yaw: number; pitch: number }) => void;
  onFinishDraft: () => void;
}

export function PanoramaOverlayLayer({
  getViewState,
  polygons,
  hotspots,
  selectedPolygonId,
  selectedHotspotId,
  draftPoints,
  editorMode,
  toolMode,
  getPointFromClient,
  onAddDraftPoint,
  onSelectPolygon,
  onSelectHotspot,
  onUpdateVertex,
  onMovePolygon,
  onMoveHotspot,
  onCheckpointHistory,
  onActivateHotspot,
  onActivatePolygon,
  onPlacePendingHotspot,
  onPlacePendingText,
  onFinishDraft,
}: PanoramaOverlayLayerProps) {
  const [dragVertex, setDragVertex] = useState<DragVertexState | null>(null);
  const [dragPolygon, setDragPolygon] = useState<DragPolygonState | null>(null);
  const [dragHotspot, setDragHotspot] = useState<DragHotspotState | null>(null);
  const [cursorPoint, setCursorPoint] = useState<PolygonPoint | null>(null);
  const polygonBaseRefs = useRef<Record<string, SVGPolygonElement | SVGPolylineElement | null>>({});
  const polygonGlowRefs = useRef<Record<string, SVGPolygonElement | SVGPolylineElement | null>>({});
  const polygonSelectedRefs = useRef<Record<string, SVGPolygonElement | SVGPolylineElement | null>>({});
  const polygonVertexRefs = useRef<Record<string, Array<SVGCircleElement | null>>>({});
  const pointHotspotRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const textHotspotRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const draftLineRef = useRef<SVGPolylineElement | null>(null);
  const draftPointRefs = useRef<Array<SVGCircleElement | null>>([]);
  const cursorCircleRef = useRef<SVGCircleElement | null>(null);
  const hotspotPreviewRef = useRef<HTMLDivElement | null>(null);
  const textPreviewRef = useRef<HTMLDivElement | null>(null);
  const captureCanvasEvents =
    editorMode === "edit" && (toolMode === "polygon" || toolMode === "polyline" || toolMode === "hotspot" || toolMode === "text");

  const panoramaPolygons = useMemo(
    () =>
      polygons
        .filter((polygon) => (polygon.space || "aerial") === "panorama")
        .sort((left, right) => left.zIndex - right.zIndex),
    [polygons]
  );
  const pointHotspots = useMemo(
    () => hotspots.filter((hotspot): hotspot is PointHotspot => hotspot.type === "point"),
    [hotspots]
  );
  const textHotspots = useMemo(
    () => hotspots.filter((hotspot): hotspot is TextHotspot => hotspot.type === "text"),
    [hotspots]
  );
  const sampledPolygons = useMemo(
    () =>
      panoramaPolygons.map((polygon) => ({
        polygon,
        sampledPoints:
          polygon.metadata?.pathMode === "curved"
            ? samplePanoramaPath(polygon.points, {
                closed: polygon.shape !== "polyline",
              })
            : polygon.points,
      })),
    [panoramaPolygons]
  );

  const onCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (editorMode !== "edit") return;
    const coords = getPointFromClient(event.clientX, event.clientY);
    if (!coords) return;
    setCursorPoint(coords.point);

    if (toolMode === "polygon" || toolMode === "polyline") {
      onAddDraftPoint(coords.point);
      return;
    }

    if (toolMode === "hotspot") {
      onPlacePendingHotspot(coords);
      return;
    }

    if (toolMode === "text") {
      onPlacePendingText(coords);
      return;
    }

    onSelectPolygon(null);
    onSelectHotspot(null);
  };

  const onCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const coords = getPointFromClient(event.clientX, event.clientY);
    setCursorPoint(coords?.point ?? null);
  };

  useEffect(() => {
    if (!captureCanvasEvents) {
      setCursorPoint(null);
    }
  }, [captureCanvasEvents]);

  useEffect(() => {
    if (!dragVertex && !dragPolygon && !dragHotspot) return;

    const onWindowPointerMove = (event: PointerEvent) => {
      const coords = getPointFromClient(event.clientX, event.clientY);
      if (!coords) return;

      if (dragVertex) {
        onUpdateVertex(dragVertex.polygonId, dragVertex.vertexIndex, coords.point);
        return;
      }

      if (dragPolygon) {
        onMovePolygon(dragPolygon.polygonId, {
          x: coords.point.x - dragPolygon.lastPoint.x,
          y: coords.point.y - dragPolygon.lastPoint.y,
        });
        setDragPolygon((current) => (current ? { ...current, lastPoint: coords.point } : current));
        return;
      }

      if (dragHotspot) {
        onMoveHotspot(dragHotspot.hotspotId, coords.point, { yaw: coords.yaw, pitch: coords.pitch });
      }
    };

    const clearDragState = () => {
      setDragVertex(null);
      setDragPolygon(null);
      setDragHotspot(null);
    };

    window.addEventListener("pointermove", onWindowPointerMove);
    window.addEventListener("pointerup", clearDragState);
    window.addEventListener("pointercancel", clearDragState);

    return () => {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", clearDragState);
      window.removeEventListener("pointercancel", clearDragState);
    };
  }, [dragHotspot, dragPolygon, dragVertex, getPointFromClient, onMoveHotspot, onMovePolygon, onUpdateVertex]);

  useEffect(() => {
    let animation = 0;

    const applyTransform = (element: HTMLElement, x: number, y: number) => {
      const snappedX = Math.round(x * 1000) / 1000;
      const snappedY = Math.round(y * 1000) / 1000;
      element.style.transform = `translate3d(${snappedX}px, ${snappedY}px, 0) translate(-50%, -50%)`;
    };

    const sync = () => {
      const viewState = getViewState();
      if (viewState) {
        const projector = createPanoramaProjector(viewState);

        sampledPolygons.forEach(({ polygon, sampledPoints }) => {
          const projectedSamples = sampledPoints.map((point) => {
            const projected = projector(point);
            return projected && projected.visible ? projected : null;
          });

          const contiguousSegments: Array<Array<{ x: number; y: number }>> = [];
          let currentSegment: Array<{ x: number; y: number }> = [];

          projectedSamples.forEach((projected) => {
            if (projected) {
              currentSegment.push(projected);
              return;
            }

            if (currentSegment.length > 0) {
              contiguousSegments.push(currentSegment);
              currentSegment = [];
            }
          });

          if (currentSegment.length > 0) {
            contiguousSegments.push(currentSegment);
          }

          const projectedPathPoints =
            polygon.shape === "polyline"
              ? [...contiguousSegments].sort((left, right) => right.length - left.length)[0] || []
              : (projectedSamples.filter(Boolean) as Array<{ x: number; y: number }>);

          const pathPoints = projectedPathPoints.map((point) => `${point.x},${point.y}`).join(" ");
          const minimumPoints = polygon.shape === "polyline" ? 2 : 3;
          const visible = projectedPathPoints.length >= minimumPoints;
          const baseElement = polygonBaseRefs.current[polygon.id];
          const glowElement = polygonGlowRefs.current[polygon.id];
          const selectedElement = polygonSelectedRefs.current[polygon.id];

          [baseElement, glowElement, selectedElement].forEach((element) => {
            if (!element) return;
            element.style.display = visible ? "" : "none";
            if (visible) {
              element.setAttribute("points", pathPoints);
            }
          });

          const vertexRefs = polygonVertexRefs.current[polygon.id] || [];
          vertexRefs.forEach((element, index) => {
            if (!element) return;
            const point = polygon.points[index];
            const projected = projector(point);
            const vertexVisible = editorMode === "edit" && !!projected && projected.visible;
            element.style.display = vertexVisible ? "" : "none";
            if (vertexVisible && projected) {
              element.setAttribute("cx", String(projected.x));
              element.setAttribute("cy", String(projected.y));
            }
          });
        });

        pointHotspots.forEach((hotspot) => {
          const element = pointHotspotRefs.current[hotspot.id];
          if (!element) return;
          const projected =
            typeof hotspot.yaw === "number" && typeof hotspot.pitch === "number"
              ? projectPanoramaAngles(hotspot.yaw, hotspot.pitch, viewState)
              : projector(hotspot.position);
          const visible = !!projected && projected.visible;
          element.style.display = visible ? "flex" : "none";
          if (visible && projected) {
            applyTransform(element, projected.x, projected.y);
          }
        });

        textHotspots.forEach((hotspot) => {
          const element = textHotspotRefs.current[hotspot.id];
          if (!element) return;
          const projected =
            typeof hotspot.yaw === "number" && typeof hotspot.pitch === "number"
              ? projectPanoramaAngles(hotspot.yaw, hotspot.pitch, viewState)
              : projector(hotspot.position);
          const visible = !!projected && projected.visible;
          element.style.display = visible ? "block" : "none";
          if (visible && projected) {
            applyTransform(element, projected.x, projected.y);
          }
        });

        if (draftLineRef.current) {
          const draftProjectedPoints = draftPoints
            .map((point) => {
              const projected = projector(point);
              return projected && projected.visible ? projected : null;
            })
            .filter(Boolean) as Array<{ x: number; y: number }>;
          const projectedCursorPoint = cursorPoint ? projector(cursorPoint) : null;
          const linePoints = [...draftProjectedPoints, ...(projectedCursorPoint?.visible ? [projectedCursorPoint] : [])];
          draftLineRef.current.style.display = linePoints.length >= 2 ? "" : "none";
          if (linePoints.length >= 2) {
            draftLineRef.current.setAttribute("points", linePoints.map((point) => `${point.x},${point.y}`).join(" "));
          }

          draftPointRefs.current.forEach((element, index) => {
            if (!element) return;
            const projected = draftProjectedPoints[index];
            const visible = !!projected;
            element.style.display = visible ? "" : "none";
            if (visible && projected) {
              element.setAttribute("cx", String(projected.x));
              element.setAttribute("cy", String(projected.y));
            }
          });

          if (cursorCircleRef.current) {
            const visible = !!projectedCursorPoint && projectedCursorPoint.visible;
            cursorCircleRef.current.style.display = visible ? "" : "none";
            if (visible && projectedCursorPoint) {
              cursorCircleRef.current.setAttribute("cx", String(projectedCursorPoint.x));
              cursorCircleRef.current.setAttribute("cy", String(projectedCursorPoint.y));
            }
          }
        }

        const projectedCursorPoint = cursorPoint ? projector(cursorPoint) : null;
        if (hotspotPreviewRef.current) {
          const visible = toolMode === "hotspot" && !!projectedCursorPoint && projectedCursorPoint.visible;
          hotspotPreviewRef.current.style.display = visible ? "flex" : "none";
          if (visible && projectedCursorPoint) {
            applyTransform(hotspotPreviewRef.current, projectedCursorPoint.x, projectedCursorPoint.y);
          }
        }

        if (textPreviewRef.current) {
          const visible = toolMode === "text" && !!projectedCursorPoint && projectedCursorPoint.visible;
          textPreviewRef.current.style.display = visible ? "block" : "none";
          if (visible && projectedCursorPoint) {
            applyTransform(textPreviewRef.current, projectedCursorPoint.x, projectedCursorPoint.y);
          }
        }
      }

      animation = window.requestAnimationFrame(sync);
    };

    animation = window.requestAnimationFrame(sync);
    return () => window.cancelAnimationFrame(animation);
  }, [cursorPoint, draftPoints, editorMode, getViewState, pointHotspots, sampledPolygons, textHotspots, toolMode]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {captureCanvasEvents && (
        <div
          className="pointer-events-auto absolute inset-0 cursor-crosshair"
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onDoubleClick={() => {
            if (toolMode === "polygon" || toolMode === "polyline") {
              onFinishDraft();
            }
          }}
          onPointerLeave={() => setCursorPoint(null)}
        />
      )}

      <svg className="absolute inset-0 h-full w-full [shape-rendering:geometricPrecision]" style={{ pointerEvents: "none" }}>
        <defs>
          <filter id="editor360-glow-soft" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {sampledPolygons.map(({ polygon }) => {
          const selected = editorMode === "edit" && polygon.id === selectedPolygonId;
          const glowOpacity = polygon.style.glowOpacity || 0;
          return (
            <g key={polygon.id}>
              {glowOpacity > 0 && (
                polygon.shape === "polyline" ? (
                  <polyline
                    ref={(node) => {
                      polygonGlowRefs.current[polygon.id] = node;
                    }}
                    points=""
                    fill="none"
                    stroke={polygon.style.strokeColor}
                    strokeWidth={polygon.style.strokeWidth + 10}
                    strokeOpacity={glowOpacity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#editor360-glow-soft)"
                  />
                ) : (
                  <polygon
                    ref={(node) => {
                      polygonGlowRefs.current[polygon.id] = node;
                    }}
                    points=""
                    fill={polygon.style.strokeColor}
                    fillOpacity={glowOpacity * 0.5}
                    stroke={polygon.style.strokeColor}
                    strokeWidth={polygon.style.strokeWidth + 8}
                    strokeOpacity={glowOpacity}
                    filter="url(#editor360-glow-soft)"
                  />
                )
              )}
              {polygon.shape === "polyline" ? (
                <>
                  <polyline
                    ref={(node) => {
                      polygonBaseRefs.current[polygon.id] = node;
                    }}
                    points=""
                    fill="none"
                    stroke={polygon.style.strokeColor}
                    strokeWidth={polygon.style.strokeWidth}
                    strokeOpacity={polygon.style.opacity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: editorMode === "edit" || !!onActivatePolygon ? "auto" : "none" }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      event.preventDefault();
                      if (editorMode !== "edit") {
                        onActivatePolygon?.(polygon);
                        return;
                      }
                      const coords = getPointFromClient(event.clientX, event.clientY);
                      if (!coords) return;
                      onSelectPolygon(polygon.id);
                      onCheckpointHistory();
                      setDragPolygon({ polygonId: polygon.id, lastPoint: coords.point });
                    }}
                  />
                  {selected && (
                    <polyline
                      ref={(node) => {
                        polygonSelectedRefs.current[polygon.id] = node;
                      }}
                      points=""
                      fill="none"
                      stroke={polygon.style.selectedColor}
                      strokeWidth={polygon.style.strokeWidth + 3}
                      strokeOpacity={0.88}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </>
              ) : (
                <>
                  <polygon
                    ref={(node) => {
                      polygonBaseRefs.current[polygon.id] = node;
                    }}
                    points=""
                    fill={polygon.style.fillColor}
                    fillOpacity={polygon.style.opacity}
                    stroke={polygon.style.strokeColor}
                    strokeWidth={polygon.style.strokeWidth}
                    strokeOpacity={polygon.style.opacity}
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: editorMode === "edit" || !!onActivatePolygon ? "auto" : "none" }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      event.preventDefault();
                      if (editorMode !== "edit") {
                        onActivatePolygon?.(polygon);
                        return;
                      }
                      const coords = getPointFromClient(event.clientX, event.clientY);
                      if (!coords) return;
                      onSelectPolygon(polygon.id);
                      onCheckpointHistory();
                      setDragPolygon({ polygonId: polygon.id, lastPoint: coords.point });
                    }}
                  />
                  {selected && (
                    <polygon
                      ref={(node) => {
                        polygonSelectedRefs.current[polygon.id] = node;
                      }}
                      points=""
                      fill="none"
                      stroke={polygon.style.selectedColor}
                      strokeWidth={polygon.style.strokeWidth + 2}
                      strokeOpacity={0.9}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </>
              )}

              {editorMode === "edit" &&
                polygon.points.map((_, index) => {
                  return (
                    <circle
                      key={`${polygon.id}-${index}`}
                      ref={(node) => {
                        const list = polygonVertexRefs.current[polygon.id] || [];
                        list[index] = node;
                        polygonVertexRefs.current[polygon.id] = list;
                      }}
                      cx={0}
                      cy={0}
                      r={selected ? 7 : 6}
                      fill="#ffffff"
                      stroke={polygon.style.strokeColor}
                      strokeWidth={2}
                      style={{ pointerEvents: editorMode === "edit" ? "auto" : "none" }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        event.preventDefault();
                        onSelectPolygon(polygon.id);
                        onCheckpointHistory();
                        setDragVertex({ polygonId: polygon.id, vertexIndex: index });
                      }}
                    />
                  );
                })}
            </g>
          );
        })}

        {(toolMode === "polygon" || toolMode === "polyline") && draftPoints.length > 0 && (
          <>
            <polyline
              ref={draftLineRef}
              points=""
              fill="none"
              stroke="#38bdf8"
              strokeWidth={toolMode === "polyline" ? 4 : 3}
              strokeOpacity={0.95}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {draftPoints.map((_point, index) => {
              const isClosePoint = toolMode === "polygon" && index === 0 && draftPoints.length >= 3;
              return (
                <circle
                  key={`draft-${index}`}
                  ref={(node) => {
                    draftPointRefs.current[index] = node;
                  }}
                  cx={0}
                  cy={0}
                  r={isClosePoint ? 8 : 5}
                  fill={isClosePoint ? "#38bdf8" : "#ffffff"}
                  stroke="#38bdf8"
                  strokeWidth={2}
                  style={{ pointerEvents: isClosePoint ? "auto" : "none" }}
                  onPointerDown={(event) => {
                    if (!isClosePoint) return;
                    event.stopPropagation();
                    event.preventDefault();
                    onFinishDraft();
                  }}
                />
              );
            })}
            <circle ref={cursorCircleRef} cx={0} cy={0} r={5} fill="#38bdf8" fillOpacity={0.8} stroke="#ffffff" strokeWidth={2} />
          </>
        )}
      </svg>

      {toolMode === "hotspot" && (
        <div
          ref={hotspotPreviewRef}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-dashed border-sky-300/90 bg-sky-500/20"
          style={{
            left: 0,
            top: 0,
            width: 46,
            height: 46,
          }}
        >
          <ArrowUp className="h-5 w-5 text-white" />
        </div>
      )}

      {toolMode === "text" && (
        <div
          ref={textPreviewRef}
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border border-dashed border-sky-300/90 bg-white/92 px-3 py-2 text-sm font-semibold text-slate-700"
          style={{
            left: 0,
            top: 0,
          }}
        >
          Texto
        </div>
      )}

      {(toolMode === "polygon" || toolMode === "polyline") && draftPoints.length > 0 && (
        <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-sky-200 bg-white/94 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-[0_14px_28px_rgba(148,163,184,0.18)] backdrop-blur">
          {toolMode === "polygon"
            ? "Click para seguir. Doble click, Enter o click en el primer punto para cerrar."
            : "Click para seguir. Doble click o Enter para cerrar la línea."}
        </div>
      )}

      {pointHotspots.map((hotspot) => {
        const Icon = iconMap[hotspot.icon || "arrow-up"] || ArrowUp;
        const isSelected = editorMode === "edit" && hotspot.id === selectedHotspotId;
        const glowColor = hotspot.glowColor || hotspot.color || "#38bdf8";
        const borderColor = hotspot.borderColor || "#ffffff";
        return (
          <button
            key={hotspot.id}
            ref={(node) => {
              pointHotspotRefs.current[hotspot.id] = node;
            }}
            type="button"
            className="pointer-events-auto absolute flex items-center justify-center rounded-full border"
            style={{
              left: 0,
              top: 0,
              width: hotspot.size || 46,
              height: hotspot.size || 46,
              borderColor: isSelected ? "#38bdf8" : borderColor,
              background:
                hotspot.backgroundColor === "transparent"
                  ? "transparent"
                  : toAlphaColor(hotspot.backgroundColor, hotspot.backgroundOpacity ?? 0.72, "rgba(15, 23, 42, 0.72)"),
              color: hotspot.color || "#ffffff",
              opacity: hotspot.opacity ?? 1,
              boxShadow: isSelected
                ? `0 0 0 6px ${toAlphaColor(glowColor, 0.2, "rgba(56,189,248,0.2)")}`
                : `0 10px 24px rgba(2,6,23,0.35), 0 0 0 ${Math.max(0, (hotspot.glow ?? 0) * 18)}px ${toAlphaColor(
                    glowColor,
                    hotspot.glow ?? 0,
                    `rgba(56,189,248,${hotspot.glow ?? 0})`
                  )}`,
              backdropFilter: hotspot.backgroundColor === "transparent" ? "none" : "blur(10px)",
              willChange: "transform",
              transition: "none",
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onSelectHotspot(hotspot.id);
              if (editorMode === "edit") {
                onCheckpointHistory();
                setDragHotspot({ hotspotId: hotspot.id });
              }
            }}
            onClick={(event) => {
              event.stopPropagation();
              if (editorMode === "preview") {
                onActivateHotspot(hotspot);
              }
            }}
            title={hotspot.tooltip || hotspot.name}
          >
            <Icon className="h-5 w-5" />
          </button>
        );
      })}

      {textHotspots.map((hotspot) => {
        const transparentBackground = hotspot.backgroundColor === "transparent" || (hotspot.backgroundOpacity ?? 0.82) <= 0;
        const isSelected = editorMode === "edit" && hotspot.id === selectedHotspotId;
        const glowColor = hotspot.glowColor || hotspot.color || "#ffffff";

        return (
          <div
            key={hotspot.id}
            ref={(node) => {
              textHotspotRefs.current[hotspot.id] = node;
            }}
            className={`pointer-events-auto absolute ${
              transparentBackground ? "" : "rounded-xl border px-3 py-2 shadow-lg"
            }`}
            style={{
              left: 0,
              top: 0,
              color: hotspot.color || "#ffffff",
              background: transparentBackground
                ? "transparent"
                : toAlphaColor(hotspot.backgroundColor, hotspot.backgroundOpacity ?? 0.82, "rgba(15, 23, 42, 0.82)"),
              borderColor: transparentBackground
                ? "transparent"
                : isSelected
                  ? "#38bdf8"
                  : "rgba(255,255,255,0.2)",
              fontSize: hotspot.fontSize || 20,
              fontFamily: hotspot.fontFamily || "Inter",
              fontWeight: hotspot.fontWeight || 700,
              opacity: hotspot.opacity ?? 1,
              boxShadow: transparentBackground
                ? "none"
                : `0 10px 30px rgba(2,6,23,0.22), 0 0 0 ${Math.max(0, (hotspot.glow ?? 0) * 16)}px ${toAlphaColor(
                    glowColor,
                    (hotspot.glow ?? 0) * 0.55,
                    `rgba(255,255,255,${(hotspot.glow ?? 0) * 0.55})`
                  )}`,
              backdropFilter: transparentBackground ? "none" : "blur(14px)",
              borderRadius: transparentBackground ? 0 : undefined,
              padding: transparentBackground ? 0 : undefined,
              textShadow:
                transparentBackground
                  ? `0 2px 10px rgba(2,6,23,0.85), 0 0 ${Math.max(0, (hotspot.glow ?? 0) * 18)}px ${toAlphaColor(
                      glowColor,
                      (hotspot.glow ?? 0) * 0.7,
                      `rgba(255,255,255,${(hotspot.glow ?? 0) * 0.7})`
                    )}`
                  : undefined,
              outline: transparentBackground && isSelected ? "2px solid rgba(56, 189, 248, 0.55)" : "none",
              outlineOffset: transparentBackground && isSelected ? "6px" : undefined,
              willChange: "transform",
              transition: "none",
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onSelectHotspot(hotspot.id);
              if (editorMode === "edit") {
                onCheckpointHistory();
                setDragHotspot({ hotspotId: hotspot.id });
              }
            }}
          >
            {hotspot.text}
          </div>
        );
      })}
    </div>
  );
}
