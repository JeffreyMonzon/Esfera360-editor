import { useState } from "react";
import { FolderOpen, LoaderCircle, LogOut, Plus } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProjectCard } from "@/components/dashboard/project-card";
import { NewProjectDialog } from "@/components/dashboard/new-project-dialog";
import { useProjects } from "@/hooks/use-projects";
import { useAuth } from "@/context/auth-context";

interface DashboardAppProps {
  user: User;
}

export function DashboardApp({ user }: DashboardAppProps) {
  const { signOut } = useAuth();
  const { projects, loading, createProject, deleteProject } = useProjects(user.id);
  const [showNewProject, setShowNewProject] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    window.location.reload();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[linear-gradient(180deg,#f8fafc,#f3f6fb_55%,#eef2f7)]">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] px-4 py-3 backdrop-blur-2xl">
        <div>
          <span className="font-bold tracking-tight text-slate-900">Esfera360</span>
          <p className="text-xs text-slate-500">Panel de proyectos</p>
        </div>
        <Badge variant="muted">Basic</Badge>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:block">{user.email}</span>
          <Button variant="ghost" size="icon" title="Cerrar sesion" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-800">Mis proyectos</h1>
            <p className="mt-1 text-sm text-slate-500">Abre un recorrido existente o crea uno nuevo para seguir editando.</p>
          </div>
          <Button onClick={() => setShowNewProject(true)}>
            <Plus className="h-4 w-4" />
            Nuevo proyecto
          </Button>
        </div>

        {loading ? (
          <div className="mt-24 flex justify-center">
            <LoaderCircle className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : projects.length === 0 ? (
          <div className="mt-28 flex flex-col items-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm">
              <FolderOpen className="h-7 w-7 text-slate-400" />
            </div>
            <div>
              <p className="font-semibold text-slate-700">Todavia no hay proyectos creados</p>
              <p className="mt-1 text-sm text-slate-400">
                Crea tu primer recorrido virtual para empezar a cargar escenas y publicar mas adelante.
              </p>
            </div>
            <Button onClick={() => setShowNewProject(true)}>
              <Plus className="h-4 w-4" />
              Crear primer proyecto
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} onDelete={deleteProject} />
            ))}
          </div>
        )}
      </main>

      {showNewProject && (
        <NewProjectDialog onClose={() => setShowNewProject(false)} onCreate={(name) => createProject(name)} />
      )}
    </div>
  );
}
