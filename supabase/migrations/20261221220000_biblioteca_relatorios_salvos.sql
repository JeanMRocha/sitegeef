begin;

create table if not exists public.biblioteca_relatorios_salvos (
  id uuid primary key default gen_random_uuid(),
  criado_por uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 3 and 80),
  filtros jsonb not null default '{}'::jsonb check (
    jsonb_typeof(filtros) = 'object'
    and filtros - array['from', 'to', 'locationId', 'subjectId']::text[] = '{}'::jsonb
  ),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists biblioteca_relatorios_salvos_owner_idx
  on public.biblioteca_relatorios_salvos (criado_por, atualizado_em desc);

alter table public.biblioteca_relatorios_salvos enable row level security;
revoke all on public.biblioteca_relatorios_salvos from anon, authenticated;
grant select, insert, update, delete on public.biblioteca_relatorios_salvos to authenticated;

drop policy if exists biblioteca_relatorios_salvos_owner on public.biblioteca_relatorios_salvos;
create policy biblioteca_relatorios_salvos_owner
  on public.biblioteca_relatorios_salvos for all to authenticated
  using (criado_por = (select auth.uid()) and public.can_access_library_module('biblioteca'))
  with check (criado_por = (select auth.uid()) and public.can_access_library_module('biblioteca'));

commit;
