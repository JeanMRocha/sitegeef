begin;

alter table public.biblioteca_associacao_eventos
  drop constraint if exists biblioteca_associacao_eventos_acao_check;
alter table public.biblioteca_associacao_eventos
  add constraint biblioteca_associacao_eventos_acao_check
  check (acao in ('historico_importado', 'estado_base', 'criada', 'status_alterado', 'tipo_alterado', 'vigencia_alterada', 'dados_alterados'));

alter table public.biblioteca_associacao_eventos
  add column status_anterior text,
  add column status_novo text,
  add column inicio_anterior date,
  add column inicio_novo date,
  add column fim_anterior date,
  add column fim_novo date;

create index biblioteca_associacao_eventos_estado_idx
  on public.biblioteca_associacao_eventos (associacao_id, ocorrido_em desc, id desc)
  where status_novo is not null;

insert into public.biblioteca_associacao_eventos (
  associacao_id, ator_id, acao, campos_alterados,
  status_novo, inicio_novo, fim_novo, ocorrido_em
)
select associacao.id, null, 'estado_base', array['status', 'inicio_em', 'fim_em'],
  associacao.status, associacao.inicio_em, associacao.fim_em, now()
from public.biblioteca_associacoes associacao;

create or replace function public.biblioteca_auditar_associacao()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_campos text[] := '{}';
  v_acao text;
begin
  if tg_op = 'INSERT' then
    insert into public.biblioteca_associacao_eventos (
      associacao_id, ator_id, acao, campos_alterados,
      status_novo, inicio_novo, fim_novo
    ) values (
      new.id, auth.uid(), 'criada', array['status', 'inicio_em', 'fim_em', 'tipo_associacao_id'],
      new.status, new.inicio_em, new.fim_em
    );
    return new;
  end if;

  if old.status is distinct from new.status then v_campos := array_append(v_campos, 'status'); end if;
  if old.tipo_associacao_id is distinct from new.tipo_associacao_id then v_campos := array_append(v_campos, 'tipo_associacao_id'); end if;
  if old.inicio_em is distinct from new.inicio_em then v_campos := array_append(v_campos, 'inicio_em'); end if;
  if old.fim_em is distinct from new.fim_em then v_campos := array_append(v_campos, 'fim_em'); end if;
  if old.observacoes is distinct from new.observacoes then v_campos := array_append(v_campos, 'observacoes'); end if;

  if cardinality(v_campos) = 0 then return new; end if;
  if 'status' = any(v_campos) then
    v_acao := 'status_alterado';
  elsif 'tipo_associacao_id' = any(v_campos) then
    v_acao := 'tipo_alterado';
  elsif 'inicio_em' = any(v_campos) or 'fim_em' = any(v_campos) then
    v_acao := 'vigencia_alterada';
  else
    v_acao := 'dados_alterados';
  end if;

  insert into public.biblioteca_associacao_eventos (
    associacao_id, ator_id, acao, campos_alterados,
    status_anterior, status_novo, inicio_anterior, inicio_novo, fim_anterior, fim_novo
  ) values (
    new.id, auth.uid(), v_acao, v_campos,
    old.status, new.status, old.inicio_em, new.inicio_em, old.fim_em, new.fim_em
  );
  return new;
end;
$$;

create or replace function public.library_report_association_breakdown(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (
  grupo text,
  emprestimos bigint,
  pessoas bigint,
  devolvidos bigint,
  em_aberto bigint,
  atrasados bigint
)
language plpgsql
stable
security definer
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
  with circulacao as (
    select
      emprestimo.pessoa_id,
      emprestimo.status,
      emprestimo.prazo_devolucao,
      case
        when exists (
          select 1
          from public.biblioteca_associacoes associacao
          join lateral (
            select evento.status_novo, evento.inicio_novo, evento.fim_novo
            from public.biblioteca_associacao_eventos evento
            where evento.associacao_id = associacao.id
              and evento.status_novo is not null
              and evento.ocorrido_em::date <= emprestimo.data_retirada
            order by evento.ocorrido_em desc, evento.id desc
            limit 1
          ) estado on true
          where associacao.pessoa_id = emprestimo.pessoa_id
            and estado.status_novo = 'ativo'
            and (estado.inicio_novo is null or estado.inicio_novo <= emprestimo.data_retirada)
            and (estado.fim_novo is null or estado.fim_novo >= emprestimo.data_retirada)
        ) then 'Dentro da vigência cadastrada'
        when exists (
          select 1
          from public.biblioteca_associacoes associacao
          join public.biblioteca_associacao_eventos evento
            on evento.associacao_id = associacao.id
            and evento.status_novo is not null
            and evento.ocorrido_em::date <= emprestimo.data_retirada
          where associacao.pessoa_id = emprestimo.pessoa_id
        ) then 'Fora da vigência cadastrada'
        when exists (
          select 1 from public.biblioteca_associacoes associacao
          where associacao.pessoa_id = emprestimo.pessoa_id
        ) then 'Histórico de situação indisponível'
        else 'Fora da vigência cadastrada'
      end as grupo
    from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or emprestimo.data_retirada >= p_data_inicio)
      and (p_data_fim is null or emprestimo.data_retirada <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
  ), grupos as (
    select * from (values
      ('Dentro da vigência cadastrada'),
      ('Fora da vigência cadastrada'),
      ('Histórico de situação indisponível')
    ) as grupo(label)
  )
  select
    grupos.label,
    count(circulacao.pessoa_id)::bigint,
    count(distinct circulacao.pessoa_id)::bigint,
    count(*) filter (where circulacao.status = 'devolvido')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto' and circulacao.prazo_devolucao < current_date)::bigint
  from grupos
  left join circulacao on circulacao.grupo = grupos.label
  group by grupos.label
  order by grupos.label;
end;
$$;

revoke all on function public.biblioteca_auditar_associacao() from public, anon, authenticated;
revoke all on function public.library_report_association_breakdown(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_association_breakdown(date, date, uuid, uuid) to authenticated;

commit;
