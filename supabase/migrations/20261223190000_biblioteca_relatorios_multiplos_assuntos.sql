begin;

create or replace function public.biblioteca_livro_tem_assunto(p_livro_id uuid, p_assunto_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select p_assunto_id is null or exists (
    select 1 from public.catalogo_livro_assuntos rel
    where rel.livro_id = p_livro_id and rel.assunto_id = p_assunto_id
  ) or exists (
    select 1 from public.catalogo_livros livro
    where livro.id = p_livro_id and livro.assunto_principal_id = p_assunto_id
  );
$$;
revoke all on function public.biblioteca_livro_tem_assunto(uuid, uuid) from public, anon, authenticated;

create or replace function public.biblioteca_inventario_iniciar(
  p_titulo text, p_observacao text default null, p_localizacao_id uuid default null,
  p_assunto_id uuid default null, p_situacao_exemplar text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_titulo, ''))) not between 2 and 160 then raise exception 'Informe um título entre 2 e 160 caracteres' using errcode = '22023'; end if;
  if p_localizacao_id is not null and not exists (select 1 from public.biblioteca_localizacoes where id = p_localizacao_id and ativo) then raise exception 'Localização de inventário inválida ou inativa' using errcode = '22023'; end if;
  if p_assunto_id is not null and not exists (select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo) then raise exception 'Assunto de inventário inválido ou inativo' using errcode = '22023'; end if;
  if p_situacao_exemplar is not null and not exists (select 1 from public.biblioteca_situacoes_exemplares where codigo = p_situacao_exemplar and ativo) then raise exception 'Situação de exemplar inválida' using errcode = '22023'; end if;
  insert into public.biblioteca_inventarios (titulo, iniciado_por, observacao, localizacao_id, assunto_id, situacao_exemplar)
  values (btrim(p_titulo), auth.uid(), nullif(btrim(p_observacao), ''), p_localizacao_id, p_assunto_id, p_situacao_exemplar) returning id into v_id;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo)
  select v_id, exemplar.id, exemplar.codigo
  from public.exemplares exemplar
  join public.obras obra on obra.id = exemplar.obra_id
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  left join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
  where (p_localizacao_id is null or exemplar.localizacao_id = p_localizacao_id)
    and (p_assunto_id is null or public.biblioteca_livro_tem_assunto(livro.id, p_assunto_id))
    and (p_situacao_exemplar is null or exemplar.situacao = p_situacao_exemplar)
    and coalesce(situacao.ignorar_inventario, false) is false
  order by exemplar.codigo;
  update public.biblioteca_inventarios set total_snapshot = (select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id) where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) to authenticated;

create or replace function public.library_report_breakdown(
  p_dimension text,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (label text, obras bigint, exemplares bigint)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_dimension is null or p_dimension not in ('assunto', 'tipo_material', 'colecao', 'idioma', 'serie', 'localizacao', 'situacao') then
    raise exception 'Dimensão de relatório inválida.' using errcode = '22023';
  end if;
  return query
  select coalesce(case p_dimension
      when 'assunto' then coalesce(nullif(btrim(assunto.nome), ''), nullif(btrim(livro.categoria), ''))
      when 'tipo_material' then nullif(btrim(livro.tipo_material), '')
      when 'colecao' then nullif(btrim(livro.colecao), '')
      when 'idioma' then nullif(btrim(livro.idioma), '')
      when 'serie' then nullif(btrim(livro.serie), '')
      when 'localizacao' then coalesce(nullif(btrim(exemplar.localizacao), ''), '(Sem localização)')
      when 'situacao' then coalesce(nullif(btrim(exemplar.situacao), ''), '(Sem situação)')
    end, '(Não informado)') as label,
    count(distinct obra.id)::bigint as obras,
    count(distinct exemplar.id)::bigint as exemplares
  from public.obras obra
  join public.catalogo_livros livro on livro.id = obra.livro_id
  left join public.catalogo_livro_assuntos rel on rel.livro_id = livro.id
  left join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id and assunto.ativo
  left join public.exemplares exemplar on exemplar.obra_id = obra.id
  where obra.ativo is true and livro.ativo is true
    and (p_location_id is null or exemplar.localizacao_id = p_location_id)
    and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
    and (p_dimension not in ('localizacao', 'situacao') or exemplar.id is not null)
  group by 1 order by exemplares desc, obras desc, label;
end;
$$;
revoke all on function public.library_report_breakdown(text, uuid, uuid) from public, anon;
grant execute on function public.library_report_breakdown(text, uuid, uuid) to authenticated;

create or replace function public.library_report_monthly_trend(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (mes date, emprestimos bigint, devolucoes bigint)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
declare v_referencia date := coalesce(p_data_fim, p_data_inicio, current_date); v_inicio date; v_fim date;
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then raise exception 'Período de tendência inválido.' using errcode = '22023'; end if;
  v_inicio := case when p_data_inicio is not null then date_trunc('month', p_data_inicio)::date else (date_trunc('month', v_referencia) - interval '11 months')::date end;
  v_fim := case when p_data_fim is not null then date_trunc('month', p_data_fim)::date else (date_trunc('month', v_inicio) + interval '11 months')::date end;
  if v_fim > (date_trunc('month', v_inicio) + interval '59 months')::date then raise exception 'O período de tendência não pode exceder 60 meses.' using errcode = '22023'; end if;
  return query
  with meses as (select generate_series(v_inicio, v_fim, interval '1 month')::date as mes),
  retiradas as (
    select date_trunc('month', emprestimo.data_retirada)::date as mes, count(*)::bigint as total
    from public.emprestimos emprestimo join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id join public.catalogo_livros livro on livro.id = obra.livro_id
    where emprestimo.data_retirada >= v_inicio and emprestimo.data_retirada < (v_fim + interval '1 month')::date
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
    group by 1
  ), devolucoes as (
    select date_trunc('month', emprestimo.data_devolucao)::date as mes, count(*)::bigint as total
    from public.emprestimos emprestimo join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id join public.catalogo_livros livro on livro.id = obra.livro_id
    where emprestimo.data_devolucao >= v_inicio and emprestimo.data_devolucao < (v_fim + interval '1 month')::date
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
    group by 1
  )
  select calendario.mes, coalesce(retiradas.total, 0), coalesce(devolucoes.total, 0)
  from meses calendario left join retiradas on retiradas.mes = calendario.mes
  left join devolucoes on devolucoes.mes = calendario.mes order by calendario.mes;
end;
$$;
revoke all on function public.library_report_monthly_trend(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_monthly_trend(date, date, uuid, uuid) to authenticated;

create or replace function public.library_report_financial_summary(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (multas_geradas bigint, valor_multas_geradas numeric, multas_pendentes bigint, valor_multas_pendentes numeric, recebimentos bigint, valor_recebido numeric)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then raise exception 'Período do relatório inválido.' using errcode = '22023'; end if;
  return query
  with multas_periodo as (
    select multa.id, multa.status, multa.valor_total
    from public.biblioteca_multas multa join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or multa.criada_em::date >= p_data_inicio) and (p_data_fim is null or multa.criada_em::date <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
  ), multas_escopo as (
    select multa.id from public.biblioteca_multas multa join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
  ), recebimentos_periodo as (
    select movimento.id, movimento.valor from public.movimentos_financeiros movimento join multas_escopo multa on multa.id = movimento.origem_id
    where movimento.origem_modulo = 'biblioteca' and movimento.origem_tipo = 'multa_biblioteca'
      and (p_data_inicio is null or movimento.data >= p_data_inicio) and (p_data_fim is null or movimento.data <= p_data_fim)
  )
  select count(multas_periodo.id)::bigint, coalesce(sum(multas_periodo.valor_total), 0)::numeric,
    count(multas_periodo.id) filter (where multas_periodo.status = 'pendente')::bigint,
    coalesce(sum(multas_periodo.valor_total) filter (where multas_periodo.status = 'pendente'), 0)::numeric,
    (select count(*)::bigint from recebimentos_periodo),
    (select coalesce(sum(recebimentos_periodo.valor), 0)::numeric from recebimentos_periodo)
  from multas_periodo;
end;
$$;
revoke all on function public.library_report_financial_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_financial_summary(date, date, uuid, uuid) to authenticated;

create or replace function public.library_report_association_breakdown(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (grupo text, emprestimos bigint, pessoas bigint, devolvidos bigint, em_aberto bigint, atrasados bigint)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then raise exception 'Período do relatório inválido.' using errcode = '22023'; end if;
  return query
  with circulacao as (
    select emprestimo.pessoa_id, emprestimo.status, emprestimo.prazo_devolucao,
      case
        when exists (
          select 1 from public.biblioteca_associacoes associacao
          join lateral (
            select evento.status_novo, evento.inicio_novo, evento.fim_novo
            from public.biblioteca_associacao_eventos evento
            where evento.associacao_id = associacao.id and evento.status_novo is not null
              and evento.ocorrido_em::date <= emprestimo.data_retirada
            order by evento.ocorrido_em desc, evento.id desc limit 1
          ) estado on true
          where associacao.pessoa_id = emprestimo.pessoa_id and estado.status_novo = 'ativo'
            and (estado.inicio_novo is null or estado.inicio_novo <= emprestimo.data_retirada)
            and (estado.fim_novo is null or estado.fim_novo >= emprestimo.data_retirada)
        ) then 'Dentro da vigência cadastrada'
        when exists (
          select 1 from public.biblioteca_associacoes associacao join public.biblioteca_associacao_eventos evento
            on evento.associacao_id = associacao.id and evento.status_novo is not null
            and evento.ocorrido_em::date <= emprestimo.data_retirada
          where associacao.pessoa_id = emprestimo.pessoa_id
        ) then 'Fora da vigência cadastrada'
        when exists (select 1 from public.biblioteca_associacoes associacao where associacao.pessoa_id = emprestimo.pessoa_id)
          then 'Histórico de situação indisponível'
        else 'Fora da vigência cadastrada'
      end as grupo
    from public.emprestimos emprestimo join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or emprestimo.data_retirada >= p_data_inicio)
      and (p_data_fim is null or emprestimo.data_retirada <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
  ), grupos as (
    select * from (values ('Dentro da vigência cadastrada'), ('Fora da vigência cadastrada'), ('Histórico de situação indisponível')) as grupo(label)
  )
  select grupos.label, count(circulacao.pessoa_id)::bigint, count(distinct circulacao.pessoa_id)::bigint,
    count(*) filter (where circulacao.status = 'devolvido')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto' and circulacao.prazo_devolucao < current_date)::bigint
  from grupos left join circulacao on circulacao.grupo = grupos.label
  group by grupos.label order by grupos.label;
end;
$$;
revoke all on function public.library_report_association_breakdown(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_association_breakdown(date, date, uuid, uuid) to authenticated;

commit;
