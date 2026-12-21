begin;

alter table public.biblioteca_seriado_eventos drop constraint biblioteca_seriado_eventos_acao_check;
alter table public.biblioteca_seriado_eventos add constraint biblioteca_seriado_eventos_acao_check
  check (acao in ('assinatura_encerrada','assinatura_atualizada','fasciculo_cancelado'));
alter table public.biblioteca_seriado_eventos drop constraint biblioteca_seriado_eventos_check;
alter table public.biblioteca_seriado_eventos add constraint biblioteca_seriado_eventos_check
  check ((acao = 'fasciculo_cancelado') = (fasciculo_id is not null));

create or replace function public.biblioteca_seriado_atualizar_assinatura(
  p_assinatura_id uuid, p_fornecedor text, p_fim_em date, p_periodicidade text,
  p_intervalo smallint, p_motivo text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_assinatura public.biblioteca_assinaturas_seriados%rowtype; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then raise exception 'Acesso negado' using errcode = '42501'; end if;
  if length(v_motivo) not between 3 and 500 or p_intervalo not between 1 and 24
    or p_periodicidade not in ('semanal','quinzenal','mensal','bimestral','trimestral','semestral','anual') then
    raise exception 'Dados da assinatura inválidos' using errcode = '22023';
  end if;
  select * into v_assinatura from public.biblioteca_assinaturas_seriados where id = p_assinatura_id for update;
  if not found or not v_assinatura.ativo then raise exception 'Assinatura não encontrada ou encerrada' using errcode = '22023'; end if;
  if p_fim_em is not null and p_fim_em < v_assinatura.inicio_em then raise exception 'Fim da assinatura anterior ao início' using errcode = '22023'; end if;
  update public.biblioteca_assinaturas_seriados set fornecedor = nullif(btrim(p_fornecedor), ''), fim_em = p_fim_em,
    periodicidade = p_periodicidade, intervalo = p_intervalo, atualizado_em = now() where id = p_assinatura_id;
  insert into public.biblioteca_seriado_eventos (assinatura_id, acao, motivo, realizado_por)
  values (p_assinatura_id, 'assinatura_atualizada', v_motivo, auth.uid());
  return true;
end;
$$;

create or replace function public.biblioteca_seriado_relatorio()
returns table (
  assinatura_id uuid, titulo text, fornecedor text, ativa boolean,
  previstos bigint, atrasados bigint, recebidos bigint, cancelados bigint,
  ultimo_recebimento timestamptz
)
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select assinatura.id, livro.titulo, assinatura.fornecedor, assinatura.ativo,
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto' and fasciculo.previsto_para < current_date),
    count(fasciculo.id) filter (where fasciculo.situacao = 'recebido'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'cancelado'),
    max(fasciculo.recebido_em)
  from public.biblioteca_assinaturas_seriados assinatura
  join public.catalogo_livros livro on livro.id = assinatura.livro_id
  left join public.biblioteca_fasciculos_seriados fasciculo on fasciculo.assinatura_id = assinatura.id
  where public.has_system_permission('pode_biblioteca')
  group by assinatura.id, livro.titulo, assinatura.fornecedor, assinatura.ativo
  order by assinatura.ativo desc, livro.titulo;
$$;

revoke all on function public.biblioteca_seriado_atualizar_assinatura(uuid, text, date, text, smallint, text) from public, anon;
revoke all on function public.biblioteca_seriado_relatorio() from public, anon;
grant execute on function public.biblioteca_seriado_atualizar_assinatura(uuid, text, date, text, smallint, text) to authenticated;
grant execute on function public.biblioteca_seriado_relatorio() to authenticated;

commit;
