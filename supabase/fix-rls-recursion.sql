-- ============================================================
-- Fix: infinite recursion en RLS de project_members / projects
-- Ejecutar en Supabase SQL Editor
-- ============================================================

-- ── Eliminar políticas con recursión circular ───────────────

drop policy if exists "proyectos propios o como miembro"      on public.projects;
drop policy if exists "actualizar proyecto propio o como editor" on public.projects;
drop policy if exists "ver miembros si eres del proyecto"      on public.project_members;
drop policy if exists "gestionar miembros si eres dueño"       on public.project_members;
drop policy if exists "lotes de proyecto visible"              on public.lots;
drop policy if exists "insertar lotes del proyecto propio o como editor" on public.lots;
drop policy if exists "actualizar lotes del proyecto propio o como editor" on public.lots;
drop policy if exists "eliminar lotes del proyecto propio o como editor"  on public.lots;

-- ── Recrear políticas sin referencias cruzadas ─────────────

-- projects: solo dueño + tours publicados (sin consultar project_members)
create policy "proyectos propios o publicados"
  on public.projects for select
  using (auth.uid() = owner_id or is_published = true);

create policy "actualizar proyecto propio"
  on public.projects for update
  using (auth.uid() = owner_id);

-- project_members: el usuario ve sus propias membresías,
--                  el dueño del proyecto ve todos sus miembros
--                  (sin auto-referencia a project_members)
create policy "ver mis membresías o las de mi proyecto"
  on public.project_members for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "agregar miembros si soy dueño"
  on public.project_members for insert
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "editar miembros si soy dueño"
  on public.project_members for update
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "eliminar miembros si soy dueño"
  on public.project_members for delete
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

-- lots: dueño del proyecto o tour publicado (sin consultar project_members)
create policy "lotes visibles si soy dueño o tour publicado"
  on public.lots for select
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id
        and (p.owner_id = auth.uid() or p.is_published = true)
    )
  );

create policy "insertar lotes si soy dueño"
  on public.lots for insert
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "actualizar lotes si soy dueño"
  on public.lots for update
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "eliminar lotes si soy dueño"
  on public.lots for delete
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );
