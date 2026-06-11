import { useState } from "react";
import {
  ChevronDown, ChevronUp, Plus, Trash2, Navigation, ExternalLink,
  MessageCircle, Eye, Camera, Video, Image, Download, Code2,
  Layers, ToggleLeft, Globe,
} from "lucide-react";
import type { ActionConfig, ActionType, Scene } from "@/types/domain";
import { uid } from "@/lib/utils";

const ACTION_META: Record<ActionType, { label: string; icon: React.ElementType; color: string; fields: string[] }> = {
  openScene:       { label: "Ir a escena",       icon: Navigation,    color: "text-sky-400",    fields: ["targetSceneId"] },
  openModal:       { label: "Abrir modal",        icon: Layers,        color: "text-purple-400", fields: ["modalId"] },
  openImage:       { label: "Abrir imagen",       icon: Image,         color: "text-emerald-400",fields: ["imageUrl", "imageCaption"] },
  openVideo:       { label: "Reproducir video",   icon: Video,         color: "text-orange-400", fields: ["videoUrl", "videoCaption"] },
  openUrl:         { label: "Abrir URL",          icon: Globe,         color: "text-blue-400",   fields: ["url", "urlTarget"] },
  openWhatsApp:    { label: "WhatsApp",           icon: MessageCircle, color: "text-green-400",  fields: ["phone", "message"] },
  showTooltip:     { label: "Mostrar tooltip",    icon: Eye,           color: "text-yellow-400", fields: ["tooltipText"] },
  focusCamera:     { label: "Mover cámara",       icon: Camera,        color: "text-cyan-400",   fields: ["targetYaw", "targetPitch", "targetFov"] },
  showHideElement: { label: "Mostrar/Ocultar",    icon: ToggleLeft,    color: "text-pink-400",   fields: ["targetElementId", "toggleMode"] },
  downloadFile:    { label: "Descargar archivo",  icon: Download,      color: "text-slate-400",  fields: ["fileUrl", "fileName"] },
  embedContent:    { label: "Contenido embed",    icon: Code2,         color: "text-violet-400", fields: ["embedCode"] },
  highlightRelated:{ label: "Destacar relacionado",icon: ExternalLink, color: "text-amber-400",  fields: ["targetElementId"] },
  showLotInfo:     { label: "Info de lote",       icon: Layers,        color: "text-teal-400",   fields: ["lotId"] },
  localCallback:   { label: "Callback local",     icon: Code2,         color: "text-gray-400",   fields: ["callbackName"] },
};

const ACTION_TYPES = Object.keys(ACTION_META) as ActionType[];

interface ActionBuilderProps {
  actions: ActionConfig[];
  onChange: (actions: ActionConfig[]) => void;
  scenes?: Record<string, Scene>;
  modals?: Record<string, { id: string; name: string }>;
}

function ActionRow({
  action,
  index,
  total,
  scenes,
  modals,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  action: ActionConfig;
  index: number;
  total: number;
  scenes?: Record<string, Scene>;
  modals?: Record<string, { id: string; name: string }>;
  onChange: (patch: Partial<ActionConfig>) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const meta = ACTION_META[action.type] ?? ACTION_META.openUrl;
  const Icon = meta.icon;

  return (
    <div className={`rounded-lg border ${action.enabled ? "border-white/10 bg-white/4" : "border-white/5 bg-white/2 opacity-55"}`}>
      <div className="flex items-center gap-2 px-2.5 py-2">
        {/* Enable toggle */}
        <button
          type="button"
          className={`h-4 w-4 flex-shrink-0 rounded border transition-colors ${action.enabled ? "border-sky-500 bg-sky-500" : "border-slate-600 bg-transparent"}`}
          onClick={() => onChange({ enabled: !action.enabled })}
          title={action.enabled ? "Desactivar" : "Activar"}
        >
          {action.enabled && <span className="flex h-full w-full items-center justify-center text-white text-[8px]">✓</span>}
        </button>

        <Icon className={`h-3.5 w-3.5 flex-shrink-0 ${meta.color}`} />

        {/* Type selector */}
        <select
          className="flex-1 truncate bg-transparent text-xs text-slate-200 outline-none"
          value={action.type}
          onChange={(e) => onChange({ type: e.target.value as ActionType })}
        >
          {ACTION_TYPES.map((t) => (
            <option key={t} value={t} className="bg-slate-800">
              {ACTION_META[t].label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-0.5 ml-auto">
          <button type="button" className="rounded p-0.5 hover:bg-white/10" onClick={onMoveUp} disabled={index === 0} title="Subir">
            <ChevronUp className="h-3 w-3 text-slate-500" />
          </button>
          <button type="button" className="rounded p-0.5 hover:bg-white/10" onClick={onMoveDown} disabled={index === total - 1} title="Bajar">
            <ChevronDown className="h-3 w-3 text-slate-500" />
          </button>
          <button type="button" className="rounded p-0.5 hover:bg-white/10" onClick={() => setExpanded((v) => !v)} title="Expandir">
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <button type="button" className="rounded p-0.5 hover:bg-red-500/30 hover:text-red-400" onClick={onRemove} title="Eliminar acción">
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-white/8 px-2.5 py-2 space-y-2">
          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400">Etiqueta (opcional)</label>
            <input
              className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
              value={action.label ?? ""}
              placeholder="Texto del botón o tooltip"
              onChange={(e) => onChange({ label: e.target.value })}
            />
          </div>

          {/* Type-specific fields */}
          {action.type === "openScene" && (
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Escena destino</label>
              <select
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={action.targetSceneId ?? ""}
                onChange={(e) => onChange({ targetSceneId: e.target.value })}
              >
                <option value="">— seleccionar escena —</option>
                {Object.values(scenes ?? {}).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          {action.type === "openModal" && (
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Modal</label>
              <select
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={action.modalId ?? ""}
                onChange={(e) => onChange({ modalId: e.target.value })}
              >
                <option value="">— seleccionar modal —</option>
                {Object.values(modals ?? {}).map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
          )}

          {action.type === "openImage" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">URL de imagen</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.imageUrl ?? ""}
                  placeholder="https://..."
                  onChange={(e) => onChange({ imageUrl: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Pie de foto (opcional)</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.imageCaption ?? ""}
                  onChange={(e) => onChange({ imageCaption: e.target.value })}
                />
              </div>
            </div>
          )}

          {action.type === "openVideo" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">URL de video (YouTube / Vimeo / mp4)</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.videoUrl ?? ""}
                  placeholder="https://..."
                  onChange={(e) => onChange({ videoUrl: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Título del video</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.videoCaption ?? ""}
                  onChange={(e) => onChange({ videoCaption: e.target.value })}
                />
              </div>
            </div>
          )}

          {action.type === "openUrl" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">URL</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.url ?? ""}
                  placeholder="https://..."
                  onChange={(e) => onChange({ url: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Abrir en</label>
                <select
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.urlTarget ?? "_blank"}
                  onChange={(e) => onChange({ urlTarget: e.target.value as "_blank" | "_self" })}
                >
                  <option value="_blank">Nueva pestaña</option>
                  <option value="_self">Misma pestaña</option>
                </select>
              </div>
            </div>
          )}

          {action.type === "openWhatsApp" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Teléfono (con código de país)</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.phone ?? ""}
                  placeholder="+573001234567"
                  onChange={(e) => onChange({ phone: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Mensaje predefinido</label>
                <textarea
                  className="w-full resize-none rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  rows={2}
                  value={action.message ?? ""}
                  placeholder="Hola, me interesa saber más..."
                  onChange={(e) => onChange({ message: e.target.value })}
                />
              </div>
            </div>
          )}

          {action.type === "showTooltip" && (
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Texto del tooltip</label>
              <textarea
                className="w-full resize-none rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                rows={2}
                value={action.tooltipText ?? ""}
                onChange={(e) => onChange({ tooltipText: e.target.value })}
              />
            </div>
          )}

          {action.type === "focusCamera" && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { key: "targetYaw", label: "Yaw", min: -180, max: 180 },
                { key: "targetPitch", label: "Pitch", min: -90, max: 90 },
                { key: "targetFov", label: "FOV", min: 30, max: 120 },
              ].map(({ key, label, min, max }) => (
                <div key={key} className="space-y-1">
                  <label className="block text-[10px] text-slate-400">{label}</label>
                  <input
                    type="number"
                    className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                    min={min}
                    max={max}
                    value={(action as unknown as Record<string, number>)[key] ?? 0}
                    onChange={(e) => onChange({ [key]: parseFloat(e.target.value) })}
                  />
                </div>
              ))}
            </div>
          )}

          {action.type === "showHideElement" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">ID del elemento</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.targetElementId ?? ""}
                  onChange={(e) => onChange({ targetElementId: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Modo</label>
                <select
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.toggleMode ?? "toggle"}
                  onChange={(e) => onChange({ toggleMode: e.target.value as "show" | "hide" | "toggle" })}
                >
                  <option value="toggle">Alternar</option>
                  <option value="show">Mostrar</option>
                  <option value="hide">Ocultar</option>
                </select>
              </div>
            </div>
          )}

          {action.type === "downloadFile" && (
            <div className="space-y-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">URL del archivo</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.fileUrl ?? ""}
                  placeholder="https://..."
                  onChange={(e) => onChange({ fileUrl: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-400">Nombre del archivo</label>
                <input
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={action.fileName ?? ""}
                  placeholder="documento.pdf"
                  onChange={(e) => onChange({ fileName: e.target.value })}
                />
              </div>
            </div>
          )}

          {action.type === "embedContent" && (
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Código embed (iframe)</label>
              <textarea
                className="w-full resize-none rounded border border-white/10 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
                rows={3}
                value={action.embedCode ?? ""}
                placeholder='<iframe src="...">'
                onChange={(e) => onChange({ embedCode: e.target.value })}
              />
            </div>
          )}

          {/* Delay */}
          <div className="flex items-center gap-2">
            <label className="text-[10px] text-slate-400 flex-1">Delay (ms)</label>
            <input
              type="number"
              className="w-20 rounded border border-white/10 bg-slate-900 px-2 py-0.5 text-xs text-slate-100 outline-none focus:border-sky-500"
              value={action.delay ?? 0}
              min={0}
              max={10000}
              step={100}
              onChange={(e) => onChange({ delay: parseInt(e.target.value) || 0 })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function ActionBuilder({ actions, onChange, scenes, modals }: ActionBuilderProps) {
  function addAction() {
    const newAction: ActionConfig = {
      id: uid("action"),
      type: "openScene",
      enabled: true,
      order: actions.length,
    };
    onChange([...actions, newAction]);
  }

  function updateAction(index: number, patch: Partial<ActionConfig>) {
    const next = actions.map((a, i) => (i === index ? { ...a, ...patch } : a));
    onChange(next);
  }

  function removeAction(index: number) {
    onChange(actions.filter((_, i) => i !== index));
  }

  function moveUp(index: number) {
    if (index <= 0) return;
    const next = [...actions];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  }

  function moveDown(index: number) {
    if (index >= actions.length - 1) return;
    const next = [...actions];
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    onChange(next);
  }

  return (
    <div className="space-y-1.5">
      {actions.map((action, index) => (
        <ActionRow
          key={action.id}
          action={action}
          index={index}
          total={actions.length}
          scenes={scenes}
          modals={modals}
          onChange={(patch) => updateAction(index, patch)}
          onRemove={() => removeAction(index)}
          onMoveUp={() => moveUp(index)}
          onMoveDown={() => moveDown(index)}
        />
      ))}
      <button
        type="button"
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-slate-400 hover:border-sky-500/50 hover:text-sky-300 transition-colors"
        onClick={addAction}
      >
        <Plus className="h-3.5 w-3.5" />
        Agregar acción
      </button>
    </div>
  );
}
