begin;

alter table public.biblioteca_configuracoes
  add column if not exists multa_carencia_dias integer not null default 0
    check (multa_carencia_dias between 0 and 365);

create or replace function public.biblioteca_criar_multa_atraso()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_taxa numeric(10,2);
  v_maximo numeric(10,2);
  v_carencia integer;
  v_dias integer;
  v_dias_cobrados integer;
  v_valor numeric(10,2);
begin
  if old.status is distinct from 'em_aberto' or new.status is distinct from 'devolvido' then return new; end if;
  v_dias := greatest(0, coalesce(new.data_devolucao, current_date) - old.prazo_devolucao);
  if v_dias <= 0 then return new; end if;
  select multa_atraso_dia, multa_atraso_maxima, multa_carencia_dias
    into v_taxa, v_maximo, v_carencia
    from public.biblioteca_configuracoes where id is true;
  if coalesce(v_taxa, 0) <= 0 then return new; end if;
  v_dias_cobrados := greatest(0, v_dias - coalesce(v_carencia, 0));
  if v_dias_cobrados <= 0 then return new; end if;
  v_valor := round(v_dias_cobrados * v_taxa, 2);
  if coalesce(v_maximo, 0) > 0 then v_valor := least(v_valor, v_maximo); end if;
  if v_valor <= 0 then return new; end if;
  insert into public.biblioteca_multas (emprestimo_id, pessoa_id, dias_atraso, valor_diario, valor_total)
  values (new.id, new.pessoa_id, v_dias_cobrados, v_taxa, v_valor)
  on conflict (emprestimo_id) do nothing;
  return new;
end;
$$;

revoke all on function public.biblioteca_criar_multa_atraso() from public, anon, authenticated;

commit;
