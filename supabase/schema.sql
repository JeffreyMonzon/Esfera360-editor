-- ============================================================
-- Esfera360 Editor — Supabase Schema
-- ============================================================
-- Ejecutar en el SQL Editor de Supabase (nuevo proyecto vacío)
-- ============================================================

-- ── Extensions ──────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Tipos enumerados ────────────────────────────────────────
create type lot_status as enum (
  'disponible',
  'separado',
  'vendido',
  'bloqueado',
  'promocion'
);

create type plan_slug as enum ('basic', 'pro', 'agency', 'enterprise');

create type member_role as enum ('owner', 'editor', 'viewer');

-- ── Tabla: plans ────────────────────────────────────────────
create table public.plans (
  id            uuid primary key default gen_random_uuid(),
  slug          plan_slug not null unique,
  name          text not null,

  -- Límites (-1 = ilimitado)
  max_projects        integer not null default 3,
  max_published_tours integer not null default 1,
  max_scenes_per_tour integer not null default 10,
  max_storage_gb      integer not null default 1,
  max_team_members    integer not null default 1,
  max_lots_per_tour   integer not null default 0,

  -- Precio en centavos (0 = pendiente de definición)
  price_cents_monthly integer not null default 0,
  currency            text    not null default 'USD',

  created_at    timestamptz not null default now()
);

-- Seed de planes
insert into public.plans (slug, name, max_projects, max_published_tours, max_scenes_per_tour, max_storage_gb, max_team_members, max_lots_per_tour) values
  ('basic',      'Basic',      3,   1,  10,   1, 1,   0),
  ('pro',        'Pro',       10,   5,  50,   5, 1, 500),
  ('agency',     'Agency',    50,  20, 200,  20, 5,  -1),
  ('enterprise', 'Enterprise', -1, -1,  -1, 100, -1, -1);

-- ── Tabla: profiles ─────────────────────────────────────────
-- Extiende auth.users de Supabase (1-a-1)
create table public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  full_name           text,
  avatar_url          text,
  plan_id             uuid not null references public.plans(id),
  storage_used_bytes  bigint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Auto-crear perfil cuando se registra un usuario nuevo
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  basic_plan_id uuid;
begin
  select id into basic_plan_id from public.plans where slug = 'basic' limit 1;
  insert into public.profiles (id, plan_id)
  values (new.id, basic_plan_id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── Tabla: folders ──────────────────────────────────────────
create table public.folders (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── Tabla: projects ─────────────────────────────────────────
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  folder_id     uuid references public.folders(id) on delete set null,

  name          text not null,
  description   text,

  -- Blob URL del JSON del proyecto (Vercel Blob)
  blob_url      text,

  -- Blob URL del tour publicado (null = no publicado)
  published_url text,
  published_at  timestamptz,

  -- Thumbnail de portada (primera escena)
  cover_url     text,

  is_published  boolean not null default false,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ── Tabla: project_members ──────────────────────────────────
-- Miembros del equipo por proyecto (plan Agency/Enterprise)
create table public.project_members (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        member_role not null default 'editor',
  invited_at  timestamptz not null default now(),
  unique (project_id, user_id)
);

-- ── Tabla: lots ─────────────────────────────────────────────
-- Base de datos de lotes vinculada a proyectos
-- Realtime habilitado en esta tabla
create table public.lots (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,

  lot_code    text not null,           -- Ej: "L-42", "MZ3-L10"
  area_m2     numeric(10,2),
  price       numeric(14,2),
  currency    text not null default 'USD',
  status      lot_status not null default 'disponible',
  description text,
  extra       jsonb,                   -- Campos personalizados (CSV import)

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  unique (project_id, lot_code)
);

-- ── Tabla: storage_files ────────────────────────────────────
-- Registro de archivos subidos a Vercel Blob (para control de cuota)
create table public.storage_files (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete set null,

  blob_url    text not null unique,
  filename    text not null,
  mime_type   text,
  size_bytes  bigint not null,

  uploaded_at timestamptz not null default now()
);

-- ── Función: touch updated_at ───────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.touch_updated_at();

create trigger trg_folders_updated_at
  before update on public.folders
  for each row execute procedure public.touch_updated_at();

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute procedure public.touch_updated_at();

create trigger trg_lots_updated_at
  before update on public.lots
  for each row execute procedure public.touch_updated_at();

-- ── Función: actualizar storage_used_bytes en profiles ──────
create or replace function public.update_storage_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.profiles
    set storage_used_bytes = storage_used_bytes + new.size_bytes
    where id = new.owner_id;
  elsif (tg_op = 'DELETE') then
    update public.profiles
    set storage_used_bytes = greatest(0, storage_used_bytes - old.size_bytes)
    where id = old.owner_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger trg_storage_files_usage
  after insert or delete on public.storage_files
  for each row execute procedure public.update_storage_usage();

-- ── Índices ─────────────────────────────────────────────────
create index idx_projects_owner      on public.projects(owner_id);
create index idx_projects_folder     on public.projects(folder_id);
create index idx_lots_project        on public.lots(project_id);
create index idx_lots_status         on public.lots(status);
create index idx_storage_owner       on public.storage_files(owner_id);
create index idx_members_project     on public.project_members(project_id);
create index idx_members_user        on public.project_members(user_id);

-- ── Row Level Security ──────────────────────────────────────
alter table public.plans              enable row level security;
alter table public.profiles           enable row level security;
alter table public.folders            enable row level security;
alter table public.projects           enable row level security;
alter table public.project_members    enable row level security;
alter table public.lots               enable row level security;
alter table public.storage_files      enable row level security;

-- plans: todos pueden leer (es catálogo público)
create policy "planes visibles para todos"
  on public.plans for select
  using (true);

-- profiles: cada usuario solo ve y edita el suyo
create policy "perfil propio"
  on public.profiles for select
  using (auth.uid() = id);

create policy "actualizar perfil propio"
  on public.profiles for update
  using (auth.uid() = id);

-- folders: solo el dueño
create policy "carpetas propias"
  on public.folders for all
  using (auth.uid() = owner_id);

-- projects: dueño + tours publicados (sin consultar project_members para evitar recursión)
create policy "proyectos propios o publicados"
  on public.projects for select
  using (auth.uid() = owner_id or is_published = true);

create policy "crear proyecto propio"
  on public.projects for insert
  with check (auth.uid() = owner_id);

create policy "actualizar proyecto propio"
  on public.projects for update
  using (auth.uid() = owner_id);

create policy "eliminar proyecto propio"
  on public.projects for delete
  using (auth.uid() = owner_id);

-- project_members: sin auto-referencia a project_members
create policy "ver mis membresías o las de mi proyecto"
  on public.project_members for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "gestionar miembros si soy dueño"
  on public.project_members for insert, update, delete
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

-- lots: solo dueño del proyecto + tours publicados (sin consultar project_members)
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

-- storage_files: solo el dueño
create policy "archivos propios"
  on public.storage_files for all
  using (auth.uid() = owner_id);

-- ── Realtime ────────────────────────────────────────────────
-- Habilitar en Supabase Dashboard → Database → Replication → lots
-- O vía SQL:
alter publication supabase_realtime add table public.lots;
