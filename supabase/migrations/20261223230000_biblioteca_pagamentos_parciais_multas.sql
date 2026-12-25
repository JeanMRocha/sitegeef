begin;

create table public.biblioteca_multa_pagamentos (
  id uuid primary key default gen_random_uuid(),
  multa_id uuid not null references public.biblioteca_multas(id) on delete restrict,
  pessoa_id uuid not null references public.pessoas(id) on delete restrict,
  valor numeric(10,2) not null check (valor > 0),
  forma_pagamento text not null check (length(btrim(forma_pagamento)) between 1 and 40),
  chave_idempotencia uuid not null default gen_random_uuid() unique,
  movimento_financeiro_id uuid unique references public.movimentos_financeiros(id) on delete restrict,
  registrado_por uuid references auth.users(id) on delete set null,
  registrado_em timestamptz not null default now()
);
create index biblioteca_multa_pagamentos_multa_idx
  on public.biblioteca_multa_pagamentos (multa_id, registrado_em, id);
create index biblioteca_multa_pagamentos_pessoa_idx
  on public.biblioteca_multa_pagamentos (pessoa_id, registrado_em desc);

alter table public.biblioteca_multa_pagamentos enable row level security;
revoke all on public.biblioteca_multa_pagamentos from anon, authenticated;
grant select on public.biblioteca_multa_pagamentos to authenticated;
create policy biblioteca_multa_pagamentos_staff_select
  on public.biblioteca_multa_pagamentos for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_finance_module());
create policy biblioteca_multa_pagamentos_reader_own_select
  on public.biblioteca_multa_pagamentos for select to authenticated
  using (exists (
    select 1 from public.usuarios_sistema usuario
    where usuario.id = auth.uid() and usuario.pessoa_id = biblioteca_multa_pagamentos.pessoa_id
  ));

-- Preserva a conciliação dos pagamentos integrais anteriores à mudança.
insert into public.biblioteca_multa_pagamentos (
  multa_id, pessoa_id, valor, forma_pagamento, movimento_financeiro_id,
  registrado_por, registrado_em
)
select multa.id, multa.pessoa_id, multa.valor_total,
  coalesce(nullif(multa.forma_pagamento, ''), 'legado'), movimento.id,
  movimento.lancado_por, coalesce(multa.paga_em, movimento.criado_em, now())
from public.biblioteca_multas multa
join public.movimentos_financeiros movimento
  on movimento.origem_modulo = 'biblioteca'
  and movimento.origem_tipo = 'multa_biblioteca'
  and movimento.origem_id = multa.id
where multa.status = 'paga'
on conflict (movimento_financeiro_id) do nothing;

create or replace function public.finance_configure_biblioteca_multas(
  p_conta_receita_id uuid, p_centro_custo_id uuid default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_conta_receita_id is not null and not exists (
    select 1 from public.plano_contas where id = p_conta_receita_id and tipo = 'receita' and status = 'ativo'
  ) then raise check_violation using message = 'Selecione uma conta de receita ativa.'; end if;
  if p_centro_custo_id is not null and not exists (
    select 1 from public.centros_custo where id = p_centro_custo_id and ativo is true
  ) then raise check_violation using message = 'Selecione um centro de custo ativo.'; end if;
  insert into public.biblioteca_financeiro_configuracoes
    (id, conta_receita_id, centro_custo_id, atualizado_por, atualizado_em)
  values (true, p_conta_receita_id, p_centro_custo_id, auth.uid(), now())
  on conflict (id) do update set conta_receita_id = excluded.conta_receita_id,
    centro_custo_id = excluded.centro_custo_id, atualizado_por = excluded.atualizado_por,
    atualizado_em = excluded.atualizado_em;
  update public.movimentos_financeiros
  set conta_id = p_conta_receita_id, centro_custo_id = p_centro_custo_id
  where origem_modulo = 'biblioteca'
    and origem_tipo in ('multa_biblioteca', 'pagamento_multa_biblioteca');
  return true;
end;
$$;

create or replace function public.biblioteca_registrar_pagamento_parcial_multa(
  p_multa_id uuid, p_valor numeric, p_forma_pagamento text, p_chave_idempotencia uuid
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_multa public.biblioteca_multas%rowtype;
  v_pagamento public.biblioteca_multa_pagamentos%rowtype;
  v_pago numeric(10,2);
  v_conta_id uuid;
  v_centro_id uuid;
  v_movimento_id uuid;
  v_pagamento_id uuid;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_valor is null or p_valor <= 0 or round(p_valor, 2) <> p_valor then
    raise check_violation using message = 'Informe um valor positivo com até duas casas decimais.';
  end if;
  if p_forma_pagamento is null
    or p_forma_pagamento not in ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia') then
    raise check_violation using message = 'Informe uma forma de pagamento válida.';
  end if;
  if p_chave_idempotencia is null then
    raise check_violation using message = 'Chave de idempotência obrigatória.';
  end if;

  select * into v_multa from public.biblioteca_multas where id = p_multa_id for update;
  if not found then raise check_violation using message = 'Multa não encontrada.'; end if;
  select * into v_pagamento from public.biblioteca_multa_pagamentos
  where chave_idempotencia = p_chave_idempotencia;
  if found then
    if v_pagamento.multa_id <> p_multa_id or v_pagamento.valor <> p_valor
      or v_pagamento.forma_pagamento <> btrim(p_forma_pagamento) then
      raise check_violation using message = 'A chave já foi usada em outro pagamento.';
    end if;
    return true;
  end if;

  select coalesce(sum(pagamento.valor), 0)::numeric(10,2) into v_pago
  from public.biblioteca_multa_pagamentos pagamento where pagamento.multa_id = p_multa_id;
  if v_multa.status = 'paga' then
    raise check_violation using message = 'A multa já foi quitada.';
  end if;
  if p_valor > v_multa.valor_total - v_pago then
    raise check_violation using message = 'O pagamento excede o saldo pendente da multa.';
  end if;

  select conta_receita_id, centro_custo_id into v_conta_id, v_centro_id
  from public.biblioteca_financeiro_configuracoes where id is true;
  insert into public.biblioteca_multa_pagamentos
    (multa_id, pessoa_id, valor, forma_pagamento, chave_idempotencia, registrado_por)
  values (p_multa_id, v_multa.pessoa_id, p_valor, btrim(p_forma_pagamento), p_chave_idempotencia, auth.uid())
  returning id into v_pagamento_id;

  insert into public.movimentos_financeiros (
    tipo, conta_id, categoria, descricao, valor, data, centro_custo_id,
    pessoa_id, lancado_por, origem_modulo, origem_tipo, origem_id
  ) values (
    'entrada', v_conta_id, 'multa_biblioteca', 'Pagamento de multa da Biblioteca', p_valor,
    current_date, v_centro_id, v_multa.pessoa_id, auth.uid(),
    'biblioteca', 'pagamento_multa_biblioteca', v_pagamento_id
  ) returning id into v_movimento_id;

  update public.biblioteca_multa_pagamentos
  set movimento_financeiro_id = v_movimento_id where id = v_pagamento_id;
  update public.biblioteca_multas
  set status = case when v_pago + p_valor = valor_total then 'paga' else 'pendente' end,
      paga_em = case when v_pago + p_valor = valor_total then now() else null end,
      forma_pagamento = btrim(p_forma_pagamento)
  where id = p_multa_id;
  return true;
end;
$$;

create or replace function public.biblioteca_registrar_pagamento_multa(
  p_multa_id uuid, p_forma_pagamento text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_multa public.biblioteca_multas%rowtype;
  v_pago numeric(10,2);
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  select * into v_multa from public.biblioteca_multas where id = p_multa_id for update;
  if not found then raise check_violation using message = 'Multa não encontrada.'; end if;
  if v_multa.status = 'paga' then
    return exists (
      select 1 from public.biblioteca_multa_pagamentos
      where multa_id = p_multa_id and movimento_financeiro_id is not null
    ) or exists (
      select 1 from public.movimentos_financeiros
      where origem_modulo = 'biblioteca' and origem_tipo = 'multa_biblioteca' and origem_id = p_multa_id
    );
  end if;
  select coalesce(sum(pagamento.valor), 0)::numeric(10,2) into v_pago
  from public.biblioteca_multa_pagamentos pagamento where pagamento.multa_id = p_multa_id;
  return public.biblioteca_registrar_pagamento_parcial_multa(
    p_multa_id, v_multa.valor_total - v_pago, p_forma_pagamento, gen_random_uuid()
  );
end;
$$;

create or replace function public.library_report_financial_summary(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (
  multas_geradas bigint, valor_multas_geradas numeric,
  multas_pendentes bigint, valor_multas_pendentes numeric,
  recebimentos bigint, valor_recebido numeric
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then
    raise exception 'Período do relatório inválido.' using errcode = '22023';
  end if;
  return query
  with multas_periodo as (
    select multa.id, multa.status, multa.valor_total,
      coalesce((select sum(pagamento.valor) from public.biblioteca_multa_pagamentos pagamento
        where pagamento.multa_id = multa.id), 0)::numeric as valor_pago
    from public.biblioteca_multas multa
    join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or multa.criada_em::date >= p_data_inicio)
      and (p_data_fim is null or multa.criada_em::date <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
  ), multas_escopo as (
    select multa.id from public.biblioteca_multas multa
    join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
  ), recebimentos_periodo as (
    select movimento.id, movimento.valor
    from public.movimentos_financeiros movimento
    join multas_escopo multa on multa.id = (
      case when movimento.origem_tipo = 'multa_biblioteca' then movimento.origem_id
        else (select pagamento.multa_id from public.biblioteca_multa_pagamentos pagamento
          where pagamento.id = movimento.origem_id) end
    )
    where movimento.origem_modulo = 'biblioteca'
      and movimento.origem_tipo in ('multa_biblioteca', 'pagamento_multa_biblioteca')
      and (p_data_inicio is null or movimento.data >= p_data_inicio)
      and (p_data_fim is null or movimento.data <= p_data_fim)
  )
  select count(multas_periodo.id)::bigint,
    coalesce(sum(multas_periodo.valor_total), 0)::numeric,
    count(multas_periodo.id) filter (where multas_periodo.status = 'pendente')::bigint,
    coalesce(sum(greatest(0, multas_periodo.valor_total - multas_periodo.valor_pago))
      filter (where multas_periodo.status = 'pendente'), 0)::numeric,
    (select count(*)::bigint from recebimentos_periodo),
    (select coalesce(sum(recebimentos_periodo.valor), 0)::numeric from recebimentos_periodo)
  from multas_periodo;
end;
$$;

revoke all on function public.finance_configure_biblioteca_multas(uuid, uuid) from public, anon;
revoke all on function public.biblioteca_registrar_pagamento_parcial_multa(uuid, numeric, text, uuid) from public, anon;
revoke all on function public.biblioteca_registrar_pagamento_multa(uuid, text) from public, anon;
revoke all on function public.library_report_financial_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.finance_configure_biblioteca_multas(uuid, uuid) to authenticated;
grant execute on function public.biblioteca_registrar_pagamento_parcial_multa(uuid, numeric, text, uuid) to authenticated;
grant execute on function public.biblioteca_registrar_pagamento_multa(uuid, text) to authenticated;
grant execute on function public.library_report_financial_summary(date, date, uuid, uuid) to authenticated;

commit;
