begin;

create or replace function public.can_access_library_module(module_name text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.usuarios_sistema usuario
    where usuario.id = auth.uid()
      and (
        usuario.perfil = 'administrador'
        or (module_name = 'biblioteca' and (usuario.perfil = 'bibliotecario' or usuario.pode_biblioteca))
        or (module_name = 'livraria' and (usuario.perfil = 'livraria' or usuario.pode_livraria))
      )
  );
$$;

revoke all on function public.can_access_library_module(text) from public, anon;
grant execute on function public.can_access_library_module(text) to authenticated;

alter table public.obras enable row level security;
alter table public.exemplares enable row level security;
alter table public.emprestimos enable row level security;
alter table public.reservas enable row level security;
alter table public.produtos_livraria enable row level security;
alter table public.movimentos_livraria enable row level security;

drop policy if exists obras_public_catalog_select on public.obras;
create policy obras_public_catalog_select
  on public.obras for select to anon, authenticated
  using (ativo is true);

drop policy if exists obras_biblioteca_staff_all on public.obras;
create policy obras_biblioteca_staff_all
  on public.obras for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

drop policy if exists exemplares_public_available_select on public.exemplares;
create policy exemplares_public_available_select
  on public.exemplares for select to anon, authenticated
  using (situacao = 'disponivel');

drop policy if exists exemplares_biblioteca_staff_all on public.exemplares;
create policy exemplares_biblioteca_staff_all
  on public.exemplares for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

drop policy if exists emprestimos_biblioteca_staff_all on public.emprestimos;
create policy emprestimos_biblioteca_staff_all
  on public.emprestimos for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

drop policy if exists reservas_biblioteca_staff_all on public.reservas;
create policy reservas_biblioteca_staff_all
  on public.reservas for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

drop policy if exists produtos_livraria_staff_all on public.produtos_livraria;
create policy produtos_livraria_staff_all
  on public.produtos_livraria for all to authenticated
  using (public.can_access_library_module('livraria'))
  with check (public.can_access_library_module('livraria'));

drop policy if exists movimentos_livraria_staff_all on public.movimentos_livraria;
create policy movimentos_livraria_staff_all
  on public.movimentos_livraria for all to authenticated
  using (public.can_access_library_module('livraria'))
  with check (public.can_access_library_module('livraria'));

grant select on public.obras, public.exemplares to anon, authenticated;
grant select, insert, update, delete on
  public.obras,
  public.exemplares,
  public.emprestimos,
  public.reservas,
  public.produtos_livraria,
  public.movimentos_livraria
to authenticated;

commit;
