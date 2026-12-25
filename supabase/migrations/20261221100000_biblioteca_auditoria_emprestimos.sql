begin;

create table if not exists public.biblioteca_emprestimo_eventos (
  id uuid primary key default gen_random_uuid(),
  emprestimo_id uuid not null references public.emprestimos(id) on delete restrict,
  tipo text not null check (tipo in ('criado', 'alterado', 'devolvido')),
  dados_anteriores jsonb,
  dados_novos jsonb,
  ator_id uuid references auth.users(id) on delete set null,
  ocorrido_em timestamptz not null default now()
);

create index if not exists biblioteca_emprestimo_eventos_timeline_idx
  on public.biblioteca_emprestimo_eventos (emprestimo_id, ocorrido_em desc);

alter table public.biblioteca_emprestimo_eventos enable row level security;
revoke all on public.biblioteca_emprestimo_eventos from anon, authenticated;
grant select on public.biblioteca_emprestimo_eventos to authenticated;
drop policy if exists biblioteca_emprestimo_eventos_staff_select on public.biblioteca_emprestimo_eventos;
create policy biblioteca_emprestimo_eventos_staff_select
  on public.biblioteca_emprestimo_eventos for select to authenticated
  using (public.can_access_library_module('biblioteca'));

create or replace function public.audit_library_loan_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_tipo text;
  v_antes jsonb;
  v_depois jsonb;
begin
  if tg_op = 'INSERT' then
    v_tipo := 'criado';
    v_depois := jsonb_build_object(
      'pessoa_id', new.pessoa_id,
      'exemplar_id', new.exemplar_id,
      'data_retirada', new.data_retirada,
      'prazo_devolucao', new.prazo_devolucao,
      'status', new.status
    );
  elsif tg_op = 'UPDATE' then
    if old.prazo_devolucao is not distinct from new.prazo_devolucao
       and old.observacao is not distinct from new.observacao
       and old.status is not distinct from new.status
       and old.data_devolucao is not distinct from new.data_devolucao then
      return new;
    end if;
    v_tipo := case when old.status is distinct from new.status and new.status = 'devolvido' then 'devolvido' else 'alterado' end;
    v_antes := jsonb_build_object(
      'prazo_devolucao', old.prazo_devolucao,
      'observacao', old.observacao,
      'status', old.status,
      'data_devolucao', old.data_devolucao
    );
    v_depois := jsonb_build_object(
      'prazo_devolucao', new.prazo_devolucao,
      'observacao', new.observacao,
      'status', new.status,
      'data_devolucao', new.data_devolucao
    );
  else
    return old;
  end if;

  insert into public.biblioteca_emprestimo_eventos (emprestimo_id, tipo, dados_anteriores, dados_novos, ator_id)
  values (new.id, v_tipo, v_antes, v_depois, auth.uid());
  return new;
end;
$$;

drop trigger if exists emprestimos_audit_after_insert_update on public.emprestimos;
create trigger emprestimos_audit_after_insert_update
  after insert or update on public.emprestimos
  for each row execute function public.audit_library_loan_change();

revoke all on function public.audit_library_loan_change() from public, anon, authenticated;

commit;
