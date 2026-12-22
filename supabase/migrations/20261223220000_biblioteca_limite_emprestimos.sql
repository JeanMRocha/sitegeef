begin;

alter table public.biblioteca_configuracoes
  add column limite_emprestimos_pessoa integer not null default 0
  check (limite_emprestimos_pessoa between 0 and 100);

create or replace function public.biblioteca_validar_limite_emprestimos_pessoa()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_limite integer; v_emprestimos_abertos integer;
begin
  select limite_emprestimos_pessoa into v_limite
  from public.biblioteca_configuracoes where id is true;
  if coalesce(v_limite, 0) = 0 then return new; end if;

  perform 1 from public.pessoas where id = new.pessoa_id for update;
  select count(*) into v_emprestimos_abertos
  from public.emprestimos
  where pessoa_id = new.pessoa_id and status = 'em_aberto';
  if v_emprestimos_abertos >= v_limite then
    raise check_violation using message = 'A pessoa atingiu o limite de empréstimos simultâneos da Biblioteca.';
  end if;
  return new;
end;
$$;
create trigger emprestimos_limite_biblioteca_por_pessoa
before insert on public.emprestimos
for each row execute function public.biblioteca_validar_limite_emprestimos_pessoa();
revoke all on function public.biblioteca_validar_limite_emprestimos_pessoa() from public, anon, authenticated;

commit;
