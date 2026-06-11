import { useState } from "react";
import { ExternalLink, MoreHorizontal, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Project } from "@/types/supabase";

function formatRelativeDate(dateString: string) {
  const date = new Date(dateString);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMin < 2) return "Ahora";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  if (diffHours < 24) return `Hace ${diffHours}h`;
  if (diffDays === 1) return "Ayer";
  if (diffDays < 7) return `Hace ${diffDays} dias`;
  if (diffDays < 30) return `Hace ${Math.floor(diffDays / 7)} sem`;
  return date.toLocaleDateString("es", { day: "numeric", month: "short" });
}

interface ProjectCardProps {
  project: Project;
  onDelete: (id: string) => void;
}

export function ProjectCard({ project, onDelete }: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const openEditor = () => {
    window.location.href = `/?sp=${project.id}`;
  };

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    onDelete(project.id);
  };

  return (
    <div
      className="group relative cursor-pointer rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(148,163,184,0.10)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(148,163,184,0.18)]"
      onClick={openEditor}
    >
      <div className="relative aspect-video overflow-hidden rounded-t-2xl bg-[linear-gradient(135deg,#e2e8f0,#cbd5e1)]">
        {project.cover_url ? (
          <img
            src={project.cover_url}
            alt={project.name}
            className="h-full w-full object-cover transition group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="select-none text-3xl font-bold text-slate-300/70">360</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition group-hover:bg-slate-900/25 group-hover:opacity-100">
          <div className="flex items-center gap-1.5 rounded-full border border-white/30 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow backdrop-blur-sm">
            <ExternalLink className="h-3.5 w-3.5" />
            Abrir editor
          </div>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-800">{project.name}</p>
            <p className="mt-0.5 text-xs text-slate-400">{formatRelativeDate(project.updated_at)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant={project.is_published ? "success" : "muted"}>
              {project.is_published ? "Publicado" : "Borrador"}
            </Badge>

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                onClick={() => setMenuOpen((v) => !v)}
                title="Abrir opciones"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-7 z-20 min-w-[140px] rounded-xl border border-slate-200 bg-white py-1 shadow-[0_12px_24px_rgba(148,163,184,0.2)]">
                    <button
                      type="button"
                      className={`flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-sm transition ${
                        confirmDelete ? "bg-rose-50 font-semibold text-rose-600" : "text-slate-600 hover:bg-slate-50"
                      }`}
                      onClick={handleDeleteClick}
                      title={confirmDelete ? "Confirmar eliminacion" : "Eliminar proyecto"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {confirmDelete ? "Confirmar" : "Eliminar"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
