import { useState } from "react";
import {
  Plus, Trash2, ChevronUp, ChevronDown, X, Edit2, Type,
  Heading, Image, Video, MousePointerClick, Minus,
} from "lucide-react";
import type { ModalBlock, ModalBlockType, ModalContent } from "@/types/domain";
import { useEditorStore } from "@/store/editor-store";
import { uid } from "@/lib/utils";
import { nowIso } from "@/lib/utils";

const BLOCK_META: Record<ModalBlockType, { label: string; icon: React.ElementType; color: string }> = {
  heading:  { label: "Título",   icon: Heading,           color: "text-amber-400" },
  text:     { label: "Texto",    icon: Type,              color: "text-slate-400" },
  image:    { label: "Imagen",   icon: Image,             color: "text-emerald-400" },
  video:    { label: "Video",    icon: Video,             color: "text-orange-400" },
  button:   { label: "Botón",    icon: MousePointerClick, color: "text-sky-400" },
  divider:  { label: "Divisor",  icon: Minus,             color: "text-slate-600" },
};

function createDefaultBlock(type: ModalBlockType): ModalBlock {
  const id = uid("block");
  switch (type) {
    case "heading":  return { id, type, content: "Título del modal", fontSize: 22, fontWeight: 700, color: "#111827", align: "center" };
    case "text":     return { id, type, content: "Descripción del contenido.", fontSize: 14, color: "#374151", align: "left" };
    case "image":    return { id, type, imageUrl: "", imageAlt: "" };
    case "video":    return { id, type, videoUrl: "", videoAspect: "16/9" };
    case "button":   return { id, type, buttonLabel: "Ver más", buttonUrl: "", buttonStyle: "primary" };
    case "divider":  return { id, type };
    default:         return { id, type: "text", content: "" };
  }
}

function ModalBlockEditor({ block, onChange, onRemove, onMoveUp, onMoveDown, isFirst, isLast }: {
  block: ModalBlock;
  onChange: (patch: Partial<ModalBlock>) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const meta = BLOCK_META[block.type];
  const Icon = meta.icon;

  return (
    <div className="rounded-lg border border-white/10 bg-white/3">
      <div className="flex items-center gap-2 px-3 py-2">
        <Icon className={`h-3.5 w-3.5 flex-shrink-0 ${meta.color}`} />
        <span className="flex-1 text-xs font-medium text-slate-300">{meta.label}</span>
        <div className="flex items-center gap-0.5">
          <button type="button" disabled={isFirst} onClick={onMoveUp} className="rounded p-0.5 hover:bg-white/10 disabled:opacity-30">
            <ChevronUp className="h-3 w-3 text-slate-400" />
          </button>
          <button type="button" disabled={isLast} onClick={onMoveDown} className="rounded p-0.5 hover:bg-white/10 disabled:opacity-30">
            <ChevronDown className="h-3 w-3 text-slate-400" />
          </button>
          <button type="button" onClick={onRemove} className="rounded p-0.5 hover:bg-red-500/30 hover:text-red-400">
            <Trash2 className="h-3 w-3 text-slate-500" />
          </button>
        </div>
      </div>

      <div className="border-t border-white/8 px-3 py-2 space-y-2">
        {(block.type === "heading" || block.type === "text") && (
          <>
            <textarea
              className="w-full resize-none rounded border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
              rows={block.type === "heading" ? 1 : 3}
              value={block.content ?? ""}
              onChange={(e) => onChange({ content: e.target.value })}
              placeholder={block.type === "heading" ? "Título..." : "Texto del bloque..."}
            />
            <div className="grid grid-cols-3 gap-1.5">
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-500">Tamaño</label>
                <input type="number" min={10} max={64}
                  className="w-full rounded border border-white/10 bg-slate-900 px-2 py-0.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                  value={block.fontSize ?? (block.type === "heading" ? 22 : 14)}
                  onChange={(e) => onChange({ fontSize: parseInt(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-500">Color</label>
                <input type="color"
                  className="h-6 w-full cursor-pointer rounded border border-white/10 bg-transparent"
                  value={block.color ?? "#111827"}
                  onChange={(e) => onChange({ color: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] text-slate-500">Alinear</label>
                <select
                  className="w-full rounded border border-white/10 bg-slate-900 px-1 py-0.5 text-xs text-slate-100 outline-none"
                  value={block.align ?? "left"}
                  onChange={(e) => onChange({ align: e.target.value as "left" | "center" | "right" })}
                >
                  <option value="left">Izq</option>
                  <option value="center">Centro</option>
                  <option value="right">Der</option>
                </select>
              </div>
            </div>
          </>
        )}

        {block.type === "image" && (
          <div className="space-y-1.5">
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">URL de imagen</label>
              <input
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={block.imageUrl ?? ""}
                placeholder="https://..."
                onChange={(e) => onChange({ imageUrl: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">Texto alternativo</label>
              <input
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={block.imageAlt ?? ""}
                onChange={(e) => onChange({ imageAlt: e.target.value })}
              />
            </div>
            {block.imageUrl && (
              <img src={block.imageUrl} alt={block.imageAlt ?? ""} className="h-24 w-full rounded object-cover" />
            )}
          </div>
        )}

        {block.type === "video" && (
          <div className="space-y-1.5">
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">URL del video (YouTube / Vimeo / mp4)</label>
              <input
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={block.videoUrl ?? ""}
                placeholder="https://www.youtube.com/watch?v=..."
                onChange={(e) => onChange({ videoUrl: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">Aspecto</label>
              <select
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-0.5 text-xs text-slate-100 outline-none"
                value={block.videoAspect ?? "16/9"}
                onChange={(e) => onChange({ videoAspect: e.target.value as "16/9" | "4/3" | "1/1" })}
              >
                <option value="16/9">16:9</option>
                <option value="4/3">4:3</option>
                <option value="1/1">1:1</option>
              </select>
            </div>
          </div>
        )}

        {block.type === "button" && (
          <div className="space-y-1.5">
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">Texto del botón</label>
              <input
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={block.buttonLabel ?? ""}
                placeholder="Ver más"
                onChange={(e) => onChange({ buttonLabel: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">URL destino</label>
              <input
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
                value={block.buttonUrl ?? ""}
                placeholder="https://..."
                onChange={(e) => onChange({ buttonUrl: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] text-slate-500">Estilo</label>
              <select
                className="w-full rounded border border-white/10 bg-slate-900 px-2 py-0.5 text-xs text-slate-100 outline-none"
                value={block.buttonStyle ?? "primary"}
                onChange={(e) => onChange({ buttonStyle: e.target.value as "primary" | "secondary" | "ghost" })}
              >
                <option value="primary">Primario</option>
                <option value="secondary">Secundario</option>
                <option value="ghost">Ghost</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ModalForm({ modal, onSave, onCancel }: {
  modal: ModalContent;
  onSave: (patch: Partial<ModalContent>) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<ModalContent>({ ...modal, blocks: [...modal.blocks] });

  function update(patch: Partial<ModalContent>) {
    setForm((f) => ({ ...f, ...patch }));
  }

  function addBlock(type: ModalBlockType) {
    update({ blocks: [...form.blocks, createDefaultBlock(type)] });
  }

  function updateBlock(index: number, patch: Partial<ModalBlock>) {
    const next = form.blocks.map((b, i) => i === index ? { ...b, ...patch } : b);
    update({ blocks: next });
  }

  function removeBlock(index: number) {
    update({ blocks: form.blocks.filter((_, i) => i !== index) });
  }

  function moveBlock(from: number, to: number) {
    const next = [...form.blocks];
    [next[from], next[to]] = [next[to], next[from]];
    update({ blocks: next });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="flex-1 space-y-1">
          <label className="block text-[10px] text-slate-400">Nombre del modal</label>
          <input
            className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-sm text-slate-100 outline-none focus:border-sky-500"
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder="Mi modal"
          />
        </div>
        <button type="button" onClick={onCancel} className="mt-4 rounded p-1 hover:bg-white/10 text-slate-400">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-1">
        <label className="block text-[10px] text-slate-400">Título visible</label>
        <input
          className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
          value={form.title ?? ""}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="Título del modal (opcional)"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="block text-[10px] text-slate-400">Ancho (px)</label>
          <input type="number" min={280} max={1200}
            className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none"
            value={form.width ?? 560}
            onChange={(e) => update({ width: parseInt(e.target.value) })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[10px] text-slate-400">Opacidad overlay</label>
          <input type="number" min={0} max={1} step={0.05}
            className="w-full rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none"
            value={form.overlayOpacity ?? 0.6}
            onChange={(e) => update({ overlayOpacity: parseFloat(e.target.value) })}
          />
        </div>
      </div>

      {/* Blocks */}
      <div className="space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Bloques de contenido</p>
        {form.blocks.map((block, i) => (
          <ModalBlockEditor
            key={block.id}
            block={block}
            onChange={(patch) => updateBlock(i, patch)}
            onRemove={() => removeBlock(i)}
            onMoveUp={() => moveBlock(i, i - 1)}
            onMoveDown={() => moveBlock(i, i + 1)}
            isFirst={i === 0}
            isLast={i === form.blocks.length - 1}
          />
        ))}
      </div>

      {/* Add block palette */}
      <div className="space-y-1">
        <p className="text-[10px] text-slate-500">Agregar bloque</p>
        <div className="flex flex-wrap gap-1">
          {(Object.keys(BLOCK_META) as ModalBlockType[]).map((type) => {
            const m = BLOCK_META[type];
            const Icon = m.icon;
            return (
              <button
                key={type}
                type="button"
                onClick={() => addBlock(type)}
                className="flex items-center gap-1 rounded border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
              >
                <Icon className={`h-3 w-3 ${m.color}`} />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Save */}
      <button
        type="button"
        className="w-full rounded-lg bg-sky-500 py-2 text-sm font-semibold text-white hover:bg-sky-400"
        onClick={() => onSave(form)}
      >
        Guardar modal
      </button>
    </div>
  );
}

export function ModalManager() {
  const modals = useEditorStore((s) => s.modals);
  const addModal = useEditorStore((s) => s.addModal);
  const updateModal = useEditorStore((s) => s.updateModal);
  const removeModal = useEditorStore((s) => s.removeModal);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const modalList = Object.values(modals);

  function startCreate() {
    setCreating(true);
    setEditingId(null);
  }

  function handleCreate(form: Partial<ModalContent>) {
  addModal({
    name: form.name ?? "Nuevo modal",
    title: form.title ?? "",
    width: form.width ?? 560,
    overlayOpacity: form.overlayOpacity ?? 0.6,
    blocks: form.blocks ?? [],
    showCloseButton: true,
  });
 
  setCreating(false);
}

  function handleSave(id: string, patch: Partial<ModalContent>) {
    updateModal(id, patch);
    setEditingId(null);
  }

  const newModalTemplate: ModalContent = {
    id: "",
    name: "Nuevo modal",
    title: "",
    width: 560,
    overlayOpacity: 0.6,
    blocks: [createDefaultBlock("heading"), createDefaultBlock("text")],
    showCloseButton: true,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  if (creating) {
    return (
      <ModalForm
        modal={newModalTemplate}
        onSave={handleCreate}
        onCancel={() => setCreating(false)}
      />
    );
  }

  if (editingId) {
    const modal = modals[editingId];
    if (!modal) { setEditingId(null); return null; }
    return (
      <ModalForm
        modal={modal}
        onSave={(patch) => handleSave(editingId, patch)}
        onCancel={() => setEditingId(null)}
      />
    );
  }

  return (
    <div className="space-y-2">
      {modalList.length === 0 && (
        <p className="text-center text-xs text-slate-500 py-2">
          No hay modales creados todavia. Crea uno para reutilizarlo en hotspots y acciones.
        </p>
      )}
      {modalList.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/4 px-3 py-2">
          <div className="flex-1 min-w-0">
            <p className="truncate text-xs font-medium text-slate-200">{m.name}</p>
            <p className="text-[10px] text-slate-500">{m.blocks.length} bloques · ID: {m.id.slice(-6)}</p>
          </div>
          <button type="button" onClick={() => setEditingId(m.id)} className="rounded p-1 hover:bg-white/10 text-slate-400" title="Editar modal">
            <Edit2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => removeModal(m.id)} className="rounded p-1 hover:bg-red-500/30 text-slate-500 hover:text-red-400" title="Eliminar modal">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={startCreate}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-slate-400 transition-colors hover:border-sky-500/50 hover:text-sky-300"
      >
        <Plus className="h-3.5 w-3.5" />
        Crear nuevo modal
      </button>
    </div>
  );
}

