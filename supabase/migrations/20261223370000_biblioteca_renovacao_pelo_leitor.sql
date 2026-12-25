begin;

create or replace function public.library_reader_renew_loan(p_emprestimo_id uuid)
returns public.emprestimos
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
  v_emprestimo public.emprestimos%rowtype;
  v_politica record;
  v_exige_associacao boolean;
  v_novo_prazo date;
begin
  select usuario.pessoa_id into v_pessoa_id
  from public.usuarios_sistema usuario
  where usuario.id = auth.uid();

  if v_pessoa_id is null then
    raise insufficient_privilege using message = 'Sua conta não está vinculada a uma pessoa GEEF.';
  end if;

  select * into v_emprestimo
  from public.emprestimos emprestimo
  where emprestimo.id = p_emprestimo_id
    and emprestimo.pessoa_id = v_pessoa_id
  for update;

  if not found or v_emprestimo.status is distinct from 'em_aberto' then
    raise check_violation using message = 'Empréstimo não encontrado ou indisponível para renovação.';
  end if;

  select * into v_politica
  from public.biblioteca_obter_regra_circulacao_privada(
    v_emprestimo.pessoa_id,
    v_emprestimo.exemplar_id,
    current_date
  );

  if v_emprestimo.renovacoes >= v_politica.max_renovacoes then
    raise check_violation using message = 'O limite de renovações da regra aplicável foi atingido.';
  end if;

  select exige_associacao_ativa into v_exige_associacao
  from public.biblioteca_configuracoes
  where id is true;

  if coalesce(v_exige_associacao, false) and not exists (
    select 1
    from public.biblioteca_associacoes associacao
    where associacao.pessoa_id = v_emprestimo.pessoa_id
      and associacao.status = 'ativo'
      and (associacao.inicio_em is null or associacao.inicio_em <= current_date)
      and (associacao.fim_em is null or associacao.fim_em >= current_date)
  ) then
    raise check_violation using message = 'É necessária uma associação ativa para renovar.';
  end if;

  if v_politica.prazo_dias is null or v_politica.prazo_dias < 1 or v_politica.prazo_dias > 365 then
    raise check_violation using message = 'A regra de circulação não contém um prazo válido.';
  end if;
  v_novo_prazo := current_date + v_politica.prazo_dias;
  while exists (
    select 1 from public.biblioteca_datas_fechadas fechamento where fechamento.data = v_novo_prazo
  ) loop
    v_novo_prazo := v_novo_prazo + 1;
  end loop;

  update public.emprestimos
  set prazo_devolucao = v_novo_prazo,
      renovacoes = renovacoes + 1
  where id = v_emprestimo.id
  returning * into v_emprestimo;

  return v_emprestimo;
end;
$$;

revoke all on function public.library_reader_renew_loan(uuid) from public, anon;
grant execute on function public.library_reader_renew_loan(uuid) to authenticated;

comment on function public.library_reader_renew_loan(uuid) is
  'Renova apenas empréstimo aberto da pessoa vinculada à sessão, aplicando regras da Biblioteca e registrando a alteração na auditoria.';

commit;
