begin;

create table public.financeiro_orcamento_compromisso_eventos (
  id uuid primary key default gen_random_uuid(),
  compromisso_id uuid not null references public.financeiro_orcamento_compromissos(id) on delete restrict,
  pedido_aquisicao_id uuid not null references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  acao text not null check (acao in ('reservado', 'pagamento', 'liberado')),
  valor numeric(12,2) not null check (valor > 0),
  estado_anterior jsonb,
  estado_novo jsonb not null,
  realizado_por uuid references auth.users(id) on delete set null,
  realizado_em timestamptz not null default now()
);
create index financeiro_orcamento_compromisso_eventos_idx
  on public.financeiro_orcamento_compromisso_eventos (compromisso_id, realizado_em, id);
alter table public.financeiro_orcamento_compromisso_eventos enable row level security;
revoke all on public.financeiro_orcamento_compromisso_eventos from anon, authenticated;
grant select on public.financeiro_orcamento_compromisso_eventos to authenticated;
create policy financeiro_orcamento_compromisso_eventos_read
  on public.financeiro_orcamento_compromisso_eventos for select to authenticated
  using (public.can_access_finance_module());

create or replace function public.finance_orcamento_compromisso_auditar()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_acao text;
  v_valor numeric(12,2);
begin
  if tg_op = 'INSERT' then
    v_acao := 'reservado';
    v_valor := new.valor_total;
    insert into public.financeiro_orcamento_compromisso_eventos
      (compromisso_id, pedido_aquisicao_id, acao, valor, estado_novo, realizado_por)
    values (new.id, new.pedido_aquisicao_id, v_acao, v_valor, to_jsonb(new), auth.uid());
    return new;
  end if;
  if old.valor_pago is distinct from new.valor_pago then
    v_acao := 'pagamento';
    v_valor := new.valor_pago - old.valor_pago;
  elsif old.liberado_em is null and new.liberado_em is not null then
    v_acao := 'liberado';
    v_valor := new.valor_total - new.valor_pago;
    if v_valor <= 0 then return new; end if;
  else
    return new;
  end if;
  insert into public.financeiro_orcamento_compromisso_eventos
    (compromisso_id, pedido_aquisicao_id, acao, valor, estado_anterior, estado_novo, realizado_por)
  values (new.id, new.pedido_aquisicao_id, v_acao, v_valor, to_jsonb(old), to_jsonb(new), auth.uid());
  return new;
end;
$$;

create trigger financeiro_orcamento_compromisso_auditar_insert
  after insert on public.financeiro_orcamento_compromissos
  for each row execute function public.finance_orcamento_compromisso_auditar();
create trigger financeiro_orcamento_compromisso_auditar_update
  after update of valor_pago, liberado_em on public.financeiro_orcamento_compromissos
  for each row execute function public.finance_orcamento_compromisso_auditar();

revoke all on function public.finance_orcamento_compromisso_auditar() from public, anon, authenticated;

commit;
