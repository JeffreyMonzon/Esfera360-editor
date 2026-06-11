import { useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  ChevronDown,
  ChevronRight,
  Shapes,
  MapPin,
  Type,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Image,
} from "lucide-react";
import type { Hotspot, PolygonHotspot, Scene } from "@/types/domain";
import { useEditorStore } from "@/store/editor-store";

interface LayerRow {
  id: string;
  kind: "polygon" | "hotspot";
  name: string;
  subtype: string;
  visible: boolean;
  locked: boolean;
  zIndex: number;
}

const HOTSPOT_ICONS: Record<string, React.ElementType> = {
  point: MapPin,
  text: Type,
  image: Image,
  polygon: Shapes,
};

function typeLabel(h: Hotspot | PolygonHotspot): string {
  if (h.type === "polygon") return (h as PolygonHotspot).shape === "polyline" ? "Linea" : "Poligono";
  if (h.type === "point") return "Hotspot";
  if (h.type === "text") return "Texto";
  return "Imagen";
}

interface LayerPanelProps {
  scene: Scene;
  selectedId: string | null;
  selectedType: "polygon" | "hotspot" | null;
  onSelect: (id: string, kind: "polygon" | "hotspot") => void;
}

export function LayerPanel({ scene, selectedId, selectedType, onSelect }: LayerPanelProps) {
  const polygons = useEditorStore((s) => s.polygons);
  const hotspots = useEditorStore((s) => s.hotspots);
  const updatePolygon = useEditorStore((s) => s.updatePolygon);
  const updateHotspot = useEditorStore((s) => s.updateHotspot);
  const deletePolygon = useEditorStore((s) => s.deletePolygon);
  const removeHotspot = useEditorStore((s) => s.removeHotspot);
  const duplicatePolygon = useEditorStore((s) => s.duplicatePolygon);
  const setElementZIndex = useEditorStore((s) => s.setElementZIndex);

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const polyRows: LayerRow[] = scene.polygonIds
    .map((id) => polygons[id])
    .filter(Boolean)
    .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0))
    .map((p) => ({
      id: p.id,
      kind: "polygon" as const,
      name: p.name,
      subtype: p.shape === "polyline" ? "Linea" : "Poligono",
      visible: p.visible,
      locked: p.locked,
      zIndex: p.zIndex ?? 0,
    }));

  const hotspotRows: LayerRow[] = scene.hotspotIds
    .map((id) => hotspots[id])
    .filter(Boolean)
    .map((h) => ({
      id: h.id,
      kind: "hotspot" as const,
      name: h.name,
      subtype: typeLabel(h),
      visible: h.visible,
      locked: h.locked,
      zIndex: (h as PolygonHotspot).zIndex ?? 0,
    }));

  const allRows: LayerRow[] = [...polyRows, ...hotspotRows];

  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleVisible(row: LayerRow) {
    if (row.kind === "polygon") {
      updatePolygon(row.id, { visible: !row.visible }, { history: false });
      return;
    }

    updateHotspot(row.id, { visible: !row.visible }, { history: false });
  }

  function toggleLock(row: LayerRow) {
    if (row.kind === "polygon") {
      updatePolygon(row.id, { locked: !row.locked }, { history: false });
      return;
    }

    updateHotspot(row.id, { locked: !row.locked }, { history: false });
  }

  function handleDelete(row: LayerRow) {
    if (row.kind === "polygon") deletePolygon(row.id);
    else removeHotspot(row.id);
  }

  function handleDuplicate(row: LayerRow) {
    if (row.kind === "polygon") duplicatePolygon(row.id);
  }

  function moveUp(row: LayerRow, list: LayerRow[]) {
    const idx = list.findIndex((r) => r.id === row.id);
    if (idx <= 0) return;
    const newZ = list[idx - 1].zIndex + 1;
    setElementZIndex(row.kind, row.id, newZ);
  }

  function moveDown(row: LayerRow, list: LayerRow[]) {
    const idx = list.findIndex((r) => r.id === row.id);
    if (idx < 0 || idx >= list.length - 1) return;
    const newZ = Math.max(0, list[idx + 1].zIndex - 1);
    setElementZIndex(row.kind, row.id, newZ);
  }

  if (allRows.length === 0) {
    return (
      <div className="rounded-lg border border-white/8 bg-slate-950/40 px-3 py-4 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-300">No hay elementos en esta escena.</p>
        <p className="mt-1">Usa las herramientas de arriba para agregar poligonos o hotspots.</p>
      </div>
    );
  }

  const renderGroup = (title: string, rows: LayerRow[], key: string) => {
    if (rows.length === 0) return null;
    const collapsed = collapsedGroups[key];

    return (
      <div key={key} className="mb-1">
        <button
          type="button"
          className="flex w-full cursor-pointer items-center gap-1.5 px-1 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500 hover:text-slate-300"
          onClick={() => toggleGroup(key)}
        >
          {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {title} <span className="ml-auto font-normal normal-case text-slate-600">{rows.length}</span>
        </button>

        {!collapsed && (
          <div className="space-y-0.5">
            {rows.map((row) => {
              const Icon =
                HOTSPOT_ICONS[row.kind === "polygon" ? "polygon" : (hotspots[row.id] as Hotspot | undefined)?.type ?? "point"] ?? Shapes;
              const isSelected =
                row.id === selectedId &&
                ((row.kind === "polygon" && selectedType === "polygon") ||
                  (row.kind === "hotspot" && selectedType === "hotspot"));

              return (
                <div
                  key={row.id}
                  className={`group flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors ${
                    isSelected ? "bg-sky-500/20 text-sky-200" : "text-slate-300 hover:bg-white/6"
                  } ${!row.visible ? "opacity-40" : ""}`}
                  onClick={() => onSelect(row.id, row.kind)}
                >
                  <GripVertical className="h-3 w-3 flex-shrink-0 text-slate-600 opacity-0 group-hover:opacity-100" />
                  <Icon className={`h-3.5 w-3.5 flex-shrink-0 ${isSelected ? "text-sky-400" : "text-slate-400"}`} />
                  <span className="min-w-0 flex-1 truncate leading-none">{row.name}</span>
                  <span className="hidden text-[10px] text-slate-600 group-hover:block">{row.subtype}</span>

                  <div className="ml-auto hidden items-center gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      className="cursor-pointer rounded p-0.5 hover:bg-white/10"
                      title="Subir capa"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveUp(row, rows);
                      }}
                    >
                      <ArrowUp className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer rounded p-0.5 hover:bg-white/10"
                      title="Bajar capa"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveDown(row, rows);
                      }}
                    >
                      <ArrowDown className="h-2.5 w-2.5" />
                    </button>
                    {row.kind === "polygon" && (
                      <button
                        type="button"
                        className="cursor-pointer rounded p-0.5 hover:bg-white/10"
                        title="Duplicar"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicate(row);
                        }}
                      >
                        <Copy className="h-2.5 w-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="cursor-pointer rounded p-0.5 hover:bg-red-500/30 hover:text-red-400"
                      title="Eliminar"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(row);
                      }}
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5 group-hover:hidden">
                    <button
                      type="button"
                      className="cursor-pointer rounded p-0.5 hover:bg-white/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleVisible(row);
                      }}
                      title={row.visible ? "Ocultar" : "Mostrar"}
                    >
                      {row.visible ? (
                        <Eye className="h-3 w-3 text-slate-400" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-slate-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer rounded p-0.5 hover:bg-white/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLock(row);
                      }}
                      title={row.locked ? "Desbloquear" : "Bloquear"}
                    >
                      {row.locked ? (
                        <Lock className="h-3 w-3 text-amber-500" />
                      ) : (
                        <LockOpen className="h-3 w-3 text-slate-600" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-0.5">
      {renderGroup("Poligonos", polyRows, "polygons")}
      {renderGroup("Hotspots", hotspotRows, "hotspots")}
    </div>
  );
}
