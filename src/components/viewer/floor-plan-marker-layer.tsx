import { useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type PointerEventHandler } from "react";
import { MapPin } from "lucide-react";
import type { EditorMode, FloorPlanMarker, PolygonPoint } from "@/types/domain";

const DEBUG_EDITOR_LOOP = true;

function debugFloorPlanMarkerLayer(label: string, payload?: Record<string, unknown>) {
  if (!DEBUG_EDITOR_LOOP) return;
  console.count(`[FloorPlanMarkerLayer] ${label}`);
  if (payload) {
    console.debug(`[FloorPlanMarkerLayer] ${label}`, payload);
  }
}

interface FloorPlanMarkerLayerProps {
  markers: FloorPlanMarker[];
  selectedMarkerId: string | null;
  editorMode: EditorMode;
  toolMode: "select" | "marker";
  interactive?: boolean;
  getPointFromClient: (clientX: number, clientY: number) => PolygonPoint | null;
  onAddMarker?: (point: PolygonPoint) => void;
  onSelectMarker?: (markerId: string | null) => void;
  onMoveMarker?: (markerId: string, point: PolygonPoint) => void;
  onActivateMarker?: (marker: FloorPlanMarker) => void;
  onCheckpointHistory?: () => void;
}

interface DragState {
  markerId: string;
}

function stopEvent(event: ReactPointerEvent<HTMLElement> | ReactMouseEvent<HTMLElement>) {
  event.preventDefault();
  event.stopPropagation();
}

export function FloorPlanMarkerLayer({
  markers,
  selectedMarkerId,
  editorMode,
  toolMode,
  interactive = true,
  getPointFromClient,
  onAddMarker,
  onSelectMarker,
  onMoveMarker,
  onActivateMarker,
  onCheckpointHistory,
}: FloorPlanMarkerLayerProps) {
  debugFloorPlanMarkerLayer("render", {
    markerCount: markers.length,
    selectedMarkerId,
    editorMode,
    toolMode,
    interactive,
  });
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const handleLayerPointerDown: PointerEventHandler<HTMLDivElement> = (event) => {
    debugFloorPlanMarkerLayer("event:layer-pointer-down", {
      editorMode,
      toolMode,
      interactive,
    });
    if (!interactive) return;
    if (event.target !== layerRef.current) return;

    const point = getPointFromClient(event.clientX, event.clientY);
    if (!point) return;

    if (editorMode === "edit" && toolMode === "marker") {
      onAddMarker?.(point);
      return;
    }

    if (editorMode === "edit") {
      onSelectMarker?.(null);
    }
  };

  const handleLayerPointerMove: PointerEventHandler<HTMLDivElement> = (event) => {
    debugFloorPlanMarkerLayer("event:layer-pointer-move", {
      dragMarkerId: dragState?.markerId ?? null,
      editorMode,
    });
    if (!dragState || editorMode !== "edit") return;
    const point = getPointFromClient(event.clientX, event.clientY);
    if (!point) return;
    onMoveMarker?.(dragState.markerId, point);
  };

  const handleLayerPointerUp: PointerEventHandler<HTMLDivElement> = () => {
    debugFloorPlanMarkerLayer("event:layer-pointer-up", {
      dragMarkerId: dragState?.markerId ?? null,
    });
    setDragState(null);
  };

  return (
    <div
      ref={layerRef}
      className={`absolute inset-0 z-40 ${interactive ? "" : "pointer-events-none"}`}
      onPointerDown={handleLayerPointerDown}
      onPointerMove={handleLayerPointerMove}
      onPointerUp={handleLayerPointerUp}
      onPointerLeave={handleLayerPointerUp}
    >
      {markers.map((marker) => {
        const selected = marker.id === selectedMarkerId;
        return (
          <button
            key={marker.id}
            type="button"
            className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition ${
              selected ? "scale-105" : "hover:scale-105"
            }`}
            style={{
              left: `${marker.x * 100}%`,
              top: `${marker.y * 100}%`,
            }}
            onPointerDown={(event) => {
              debugFloorPlanMarkerLayer("event:marker-pointer-down", {
                markerId: marker.id,
                editorMode,
                toolMode,
              });
              stopEvent(event);
              if (editorMode === "edit") {
                onSelectMarker?.(marker.id);
                onCheckpointHistory?.();
                setDragState({ markerId: marker.id });
              }
            }}
            onClick={(event) => {
              debugFloorPlanMarkerLayer("event:marker-click", {
                markerId: marker.id,
                editorMode,
                toolMode,
              });
              stopEvent(event);
              if (editorMode === "preview") {
                onActivateMarker?.(marker);
                return;
              }
              if (editorMode === "edit" && toolMode !== "marker") {
                onSelectMarker?.(marker.id);
              }
            }}
            title={marker.label || "Marcador"}
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-lg backdrop-blur ${
                selected
                  ? "border-sky-300 bg-sky-500 text-white shadow-sky-500/35"
                  : "border-white/70 bg-slate-950/78 text-white shadow-black/35"
              }`}
            >
              <MapPin className="h-5 w-5" />
            </span>
            {marker.label ? (
              <span className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 rounded-full border border-white/15 bg-slate-950/88 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg">
                {marker.label}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
