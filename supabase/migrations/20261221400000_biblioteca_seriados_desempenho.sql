begin;

create or replace function public.biblioteca_seriado_desempenho_fornecedor(
  p_data_inicio date default null, p_data_fim date default null
)
returns table (
  fornecedor text, assinaturas bigint, fasciculos_esperados bigint,
  recebidos bigint, pendentes bigint, atrasados bigint,
  taxa_recebimento numeric, atraso_medio_dias numeric, atraso_mediano_dias numeric
)
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select coalesce(nullif(btrim(assinatura.fornecedor), ''), 'Sem fornecedor'),
    count(distinct assinatura.id), count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido')),
    count(fasciculo.id) filter (where fasciculo.situacao = 'recebido'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto'),
    count(fasciculo.id) filter (where fasciculo.situacao = 'previsto' and fasciculo.previsto_para < current_date),
    case when count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido')) = 0 then 0::numeric else
      round(100.0 * count(fasciculo.id) filter (where fasciculo.situacao = 'recebido') /
        (count(fasciculo.id) filter (where fasciculo.situacao in ('previsto','recebido'))), 1) end,
    round(avg(greatest(0, fasciculo.recebido_em::date - fasciculo.previsto_para)) filter (where fasciculo.situacao = 'recebido'), 1),
    round((percentile_cont(0.5) within group (order by greatest(0, fasciculo.recebido_em::date - fasciculo.previsto_para))
      filter (where fasciculo.situacao = 'recebido'))::numeric, 1)
  from public.biblioteca_assinaturas_seriados assinatura
  left join public.biblioteca_fasciculos_seriados fasciculo on fasciculo.assinatura_id = assinatura.id
    and (p_data_inicio is null or fasciculo.previsto_para >= p_data_inicio)
    and (p_data_fim is null or fasciculo.previsto_para <= p_data_fim)
  where public.has_system_permission('pode_biblioteca')
  group by coalesce(nullif(btrim(assinatura.fornecedor), ''), 'Sem fornecedor')
  order by 1;
$$;

revoke all on function public.biblioteca_seriado_desempenho_fornecedor(date, date) from public, anon;
grant execute on function public.biblioteca_seriado_desempenho_fornecedor(date, date) to authenticated;

commit;
