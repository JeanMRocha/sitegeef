begin;

create table if not exists public.biblioteca_servidores_p2p (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  url_base text not null check (url_base ~ '^https://[^[:space:]]+$'),
  ativo boolean not null default true,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint biblioteca_servidores_p2p_url_base_key unique (url_base)
);

alter table public.biblioteca_servidores_p2p enable row level security;
revoke all on public.biblioteca_servidores_p2p from anon, authenticated;
grant select, insert, update, delete on public.biblioteca_servidores_p2p to authenticated;

drop policy if exists biblioteca_servidores_p2p_staff on public.biblioteca_servidores_p2p;
create policy biblioteca_servidores_p2p_staff
  on public.biblioteca_servidores_p2p
  for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

commit;
