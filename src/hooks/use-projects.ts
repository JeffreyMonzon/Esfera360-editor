import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Project } from "@/types/supabase";

export function useProjects(userId: string | undefined) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .eq("owner_id", userId)
      .order("updated_at", { ascending: false });

    if (error) setError(error.message);
    else setProjects(data ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const createProject = async (name: string, description?: string) => {
    if (!userId) throw new Error("No autenticado");
    const { data, error } = await supabase
      .from("projects")
      .insert({ owner_id: userId, name, description: description ?? null })
      .select()
      .single();
    if (error) throw new Error(error.message);
    setProjects((prev) => [data, ...prev]);
    return data;
  };

  const deleteProject = async (id: string) => {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) throw new Error(error.message);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  return { projects, loading, error, createProject, deleteProject, refresh: load };
}
