begin;

create table if not exists public.biblioteca_datas_fechadas (
  data date primary key,
  motivo text not null check (char_length(trim(motivo)) between 3 and 200),
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

alter table public.biblioteca_datas_fechadas enable row level security;
revoke all on public.biblioteca_datas_fechadas from anon, authenticated;
grant select, insert, delete on public.biblioteca_datas_fechadas to authenticated;
drop policy if exists biblioteca_datas_fechadas_staff on public.biblioteca_datas_fechadas;
create policy biblioteca_datas_fechadas_staff
  on public.biblioteca_datas_fechadas for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create or replace function public.library_calculate_due_date(p_data_retirada date, p_dias integer)
returns date
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  v_prazo date;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_retirada is null or p_dias is null or p_dias < 1 or p_dias > 365 then
    raise check_violation using message = 'Informe uma retirada e um prazo entre 1 e 365 dias.';
  end if;
  v_prazo := p_data_retirada + p_dias;
  while exists (select 1 from public.biblioteca_datas_fechadas where data = v_prazo) loop
    v_prazo := v_prazo + 1;
  end loop;
  return v_prazo;
end;
$$;
revoke all on function public.library_calculate_due_date(date, integer) from public, anon;
grant execute on function public.library_calculate_due_date(date, integer) to authenticated;

create or replace function public.biblioteca_adjust_due_date_for_closure()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  while exists (select 1 from public.biblioteca_datas_fechadas where data = new.prazo_devolucao) loop
    new.prazo_devolucao := new.prazo_devolucao + 1;
  end loop;
  return new;
end;
$$;

drop trigger if exists biblioteca_adjust_due_date_for_closure on public.emprestimos;
create trigger biblioteca_adjust_due_date_for_closure
  before insert or update of prazo_devolucao on public.emprestimos
  for each row execute function public.biblioteca_adjust_due_date_for_closure();

commit;
