import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { ChevronDown, ChevronUp, Copy, ImagePlus, LoaderCircle, Trash2, X } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { SceneType } from "@/types/domain";
import { cn } from "@/lib/utils";

const sceneTypeLabel: Record<SceneType, string> = {
  panorama360: "Panorama 360",
  aerialImage: "Imagen aerea",
};

export function SceneLibrary({ onHide }: { onHide?: () => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [sceneFilter, setSceneFilter] = useState<SceneType | "all">("all");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadTone, setUploadTone] = useState<"success" | "error" | "info">("info");
  const order = useEditorStore((state) => state.project.sceneOrder);
  const scenes = useEditorStore((state) => state.scenes);
  const activeSceneId = useEditorStore((state) => state.activeSceneId);
  const addSceneFromFile = useEditorStore((state) => state.addSceneFromFile);
  const setSceneType = useEditorStore((state) => state.setSceneType);
  const selectScene = useEditorStore((state) => state.selectScene);
  const duplicateScene = useEditorStore((state) => state.duplicateScene);
  const removeScene = useEditorStore((state) => state.removeScene);
  const moveScene = useEditorStore((state) => state.moveScene);

  const sceneItems = useMemo(
    () =>
      order
        .map((id) => scenes[id])
        .filter(Boolean)
        .filter((scene) => sceneFilter === "all" || scene.type === sceneFilter),
    [order, sceneFilter, scenes]
  );

  const onPickScene = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;

    setIsUploading(true);
    setUploadTone("info");
    setUploadMessage(files.length === 1 ? "Cargando escena..." : `Cargando ${files.length} escenas...`);

    try {
      for (const file of files) {
        const type: SceneType = /360|pano|equirectangular/i.test(file.name) ? "panorama360" : "aerialImage";
        await addSceneFromFile(file, type);
      }

      setUploadTone("success");
      setUploadMessage(
        files.length === 1
          ? "Escena cargada. Ya puedes editarla en el visor."
          : `${files.length} escenas cargadas. Ya estan listas en la biblioteca.`
      );
    } catch (error) {
      setUploadTone("error");
      setUploadMessage(error instanceof Error ? error.message : "No se pudieron cargar las escenas.");
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  };

  return (
    <aside className="flex h-full min-h-0 flex-col gap-3 overflow-hidden border-r border-slate-200 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.96))] p-3 backdrop-blur-2xl">
      <div className="flex items-center justify-between px-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">Biblioteca</p>
          <p className="text-sm font-semibold text-slate-800">Escenas</p>
        </div>
        {onHide && (
          <button
            type="button"
            className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100"
            onClick={onHide}
            aria-label="Ocultar panel de escenas"
            title="Ocultar biblioteca"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <Card className="shrink-0">
        <CardHeader>
          <CardTitle>Subir escenas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Button className="w-full" onClick={() => inputRef.current?.click()} disabled={isUploading}>
            {isUploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {isUploading ? "Cargando..." : "Cargar escenas"}
          </Button>
          <input ref={inputRef} type="file" hidden accept="image/*" multiple onChange={onPickScene} />
          <p className="text-xs text-slate-500">
            Tip: puedes subir varias a la vez. Nombres con <code>360</code> o <code>pano</code> entran en modo panorama.
          </p>
          {uploadMessage ? (
            <p
              className={`text-xs font-medium ${
                uploadTone === "error"
                  ? "text-rose-600"
                  : uploadTone === "success"
                    ? "text-emerald-600"
                    : "text-slate-500"
              }`}
            >
              {uploadMessage}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {!sceneItems.length && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
            <p className="font-medium text-slate-700">No hay escenas cargadas.</p>
            <p className="mt-1">Sube tu primera imagen para empezar a armar el recorrido.</p>
          </div>
        )}

        {sceneItems.map((scene) => {
          const isActive = scene.id === activeSceneId;
          return (
            <div
              key={scene.id}
              className={cn(
                "w-full rounded-2xl border p-2 text-left transition backdrop-blur-xl",
                isActive
                  ? "border-sky-300/65 bg-sky-50 shadow-[0_12px_28px_rgba(56,189,248,0.12)]"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
              )}
            >
              <button type="button" className="block w-full text-left" onClick={() => selectScene(scene.id)}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="line-clamp-1 text-sm font-semibold text-slate-800">{scene.name}</p>
                  <select
                    value={scene.type}
                    className="cursor-pointer rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-[0_8px_20px_rgba(148,163,184,0.1)] backdrop-blur-xl"
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => setSceneType(scene.id, event.target.value as SceneType)}
                    title="Cambiar tipo de escena"
                  >
                    <option value="panorama360">{sceneTypeLabel.panorama360}</option>
                    <option value="aerialImage">{sceneTypeLabel.aerialImage}</option>
                  </select>
                </div>
                <img
                  src={scene.thumbnailUrl}
                  alt={scene.name}
                  className="mb-2 h-24 w-full rounded-xl border border-slate-200 object-cover"
                />
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <span>
                    {scene.width}x{scene.height}
                  </span>
                  <span className="text-right">{scene.polygonIds.length} poligonos</span>
                </div>
              </button>
              <div className="mt-2 grid grid-cols-4 gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Mover escena hacia arriba"
                  onClick={(event) => {
                    event.stopPropagation();
                    moveScene(scene.id, "up");
                  }}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Mover escena hacia abajo"
                  onClick={(event) => {
                    event.stopPropagation();
                    moveScene(scene.id, "down");
                  }}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Duplicar escena"
                  onClick={(event) => {
                    event.stopPropagation();
                    duplicateScene(scene.id);
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Eliminar escena"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeScene(scene.id);
                  }}
                >
                  <Trash2 className="h-4 w-4 text-rose-400" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <Card className="mt-auto shrink-0">
        <CardContent className="space-y-2">
          <p className="text-xs font-semibold text-slate-600">Filtro rapido</p>
          <Select value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value as SceneType | "all")}>
            <option value="all">Todas</option>
            <option value="panorama360">Panorama 360</option>
            <option value="aerialImage">Imagen aerea</option>
          </Select>
        </CardContent>
      </Card>
    </aside>
  );
}
