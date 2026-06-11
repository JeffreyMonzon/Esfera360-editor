import { useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface NewProjectDialogProps {
  onClose: () => void;
  onCreate: (name: string) => Promise<{ id: string }>;
}

export function NewProjectDialog({ onClose, onCreate }: NewProjectDialogProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setLoading(true);

    try {
      const project = await onCreate(name.trim());
      window.location.href = `/?sp=${project.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el proyecto.");
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_32px_64px_rgba(148,163,184,0.24)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Nuevo proyecto</h2>
          <button
            type="button"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            onClick={onClose}
            title="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-slate-600">Nombre del proyecto</label>
            <Input
              type="text"
              autoFocus
              required
              placeholder="Ej: Hotel Las Palmas - Recorrido 360"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {error ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">{error}</p>
          ) : null}
          {loading && !error ? (
            <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-medium text-sky-700">
              Creando proyecto y abriendo el editor...
            </p>
          ) : null}

          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || !name.trim()} className="justify-center">
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Crear y abrir editor"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
