begin;

alter table public.notificacoes
  add column if not exists processando_em timestamptz;

create index if not exists notificacoes_email_pendentes_idx
  on public.notificacoes (status, processando_em, criado_em)
  where canal = 'email';

alter table public.biblioteca_configuracoes
  add column if not exists lembretes_email_ativos boolean not null default false,
  add column if not exists lembrete_emprestimo_dias_antecedencia integer not null default 3
    check (lembrete_emprestimo_dias_antecedencia between 0 and 30),
  add column if not exists lembrete_associacao_dias_antecedencia integer not null default 7
    check (lembrete_associacao_dias_antecedencia between 0 and 90);

create table if not exists public.biblioteca_lembretes_email (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.pessoas(id) on delete cascade,
  tipo text not null check (tipo in ('emprestimo_vencendo', 'emprestimo_atrasado', 'associacao_vencendo')),
  emprestimo_id uuid references public.emprestimos(id) on delete cascade,
  associacao_id uuid references public.biblioteca_associacoes(id) on delete cascade,
  evento_data date not null,
  evento_chave text not null unique,
  notificacao_id uuid references public.notificacoes(id) on delete set null,
  criado_em timestamptz not null default now(),
  check (
    (tipo in ('emprestimo_vencendo', 'emprestimo_atrasado') and emprestimo_id is not null and associacao_id is null)
    or (tipo = 'associacao_vencendo' and emprestimo_id is null and associacao_id is not null)
  )
);

create index if not exists biblioteca_lembretes_email_pessoa_idx
  on public.biblioteca_lembretes_email (pessoa_id, criado_em desc);

alter table public.biblioteca_lembretes_email enable row level security;
revoke all on public.biblioteca_lembretes_email from public, anon, authenticated;
grant select, insert, update, delete on public.biblioteca_lembretes_email to service_role;

create or replace function public.biblioteca_gerar_lembretes_email()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_config public.biblioteca_configuracoes%rowtype;
  v_candidato record;
  v_tipo text;
  v_chave text;
  v_evento_id uuid;
  v_notificacao_id uuid;
  v_gerados integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise insufficient_privilege using message = 'Geração de lembretes reservada ao dispatcher de serviço.';
  end if;

  select * into v_config
  from public.biblioteca_configuracoes
  where id is true;

  if not found then
    return 0;
  end if;

  if not v_config.lembretes_email_ativos then
    update public.notificacoes notificacao
    set status = 'cancelado'
    from public.biblioteca_lembretes_email lembrete
    where notificacao.id = lembrete.notificacao_id
      and notificacao.status = 'pendente';
    return 0;
  end if;

  update public.notificacoes notificacao
  set status = 'cancelado'
  from public.biblioteca_lembretes_email lembrete
  join public.pessoas pessoa on pessoa.id = lembrete.pessoa_id
  where notificacao.id = lembrete.notificacao_id
    and notificacao.status = 'pendente'
    and pessoa.autoriza_notificacao is distinct from true;

  update public.notificacoes notificacao
  set status = 'cancelado'
  from public.biblioteca_lembretes_email lembrete
  join public.emprestimos emprestimo on emprestimo.id = lembrete.emprestimo_id
  where notificacao.id = lembrete.notificacao_id
    and notificacao.status = 'pendente'
    and lembrete.tipo = 'emprestimo_vencendo'
    and (emprestimo.status <> 'em_aberto' or emprestimo.prazo_devolucao <> lembrete.evento_data);

  update public.notificacoes notificacao
  set status = 'cancelado'
  from public.biblioteca_lembretes_email lembrete
  join public.biblioteca_associacoes associacao on associacao.id = lembrete.associacao_id
  where notificacao.id = lembrete.notificacao_id
    and notificacao.status = 'pendente'
    and lembrete.tipo = 'associacao_vencendo'
    and (associacao.status <> 'ativo' or associacao.fim_em is distinct from lembrete.evento_data);

  for v_candidato in
    select emprestimo.id as emprestimo_id, emprestimo.pessoa_id, emprestimo.prazo_devolucao,
      pessoa.nome, pessoa.email, obra.titulo
    from public.emprestimos emprestimo
    join public.pessoas pessoa on pessoa.id = emprestimo.pessoa_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    where emprestimo.status = 'em_aberto'
      and pessoa.status = 'ativo'
      and pessoa.autoriza_notificacao is true
      and nullif(trim(pessoa.email), '') is not null
      and trim(pessoa.email) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      and emprestimo.prazo_devolucao <= current_date + v_config.lembrete_emprestimo_dias_antecedencia
    order by emprestimo.prazo_devolucao, emprestimo.id
  loop
    if v_candidato.prazo_devolucao < current_date then
      v_tipo := 'emprestimo_atrasado';
      v_chave := 'emprestimo_atrasado:' || v_candidato.emprestimo_id::text;
    else
      v_tipo := 'emprestimo_vencendo';
      v_chave := 'emprestimo_vencendo:' || v_candidato.emprestimo_id::text || ':' || v_candidato.prazo_devolucao::text;
    end if;

    insert into public.biblioteca_lembretes_email
      (pessoa_id, tipo, emprestimo_id, evento_data, evento_chave)
    values
      (v_candidato.pessoa_id, v_tipo, v_candidato.emprestimo_id, v_candidato.prazo_devolucao, v_chave)
    on conflict (evento_chave) do nothing
    returning id into v_evento_id;

    if v_evento_id is not null then
      insert into public.notificacoes
        (pessoa_id, tipo, titulo, mensagem, canal, status, modulo_origem)
      values
        (v_candidato.pessoa_id,
         'alerta',
         case when v_tipo = 'emprestimo_atrasado' then 'Empréstimo em atraso' else 'Prazo de devolução próximo' end,
         case when v_tipo = 'emprestimo_atrasado'
           then format('O prazo para devolver "%s" venceu em %s. Consulte a Biblioteca para regularizar o empréstimo.', v_candidato.titulo, to_char(v_candidato.prazo_devolucao, 'DD/MM/YYYY'))
           else format('O prazo para devolver "%s" é %s. Se já devolveu o exemplar, desconsidere esta mensagem.', v_candidato.titulo, to_char(v_candidato.prazo_devolucao, 'DD/MM/YYYY'))
         end,
         'email', 'pendente', 'biblioteca')
      returning id into v_notificacao_id;

      update public.biblioteca_lembretes_email
      set notificacao_id = v_notificacao_id
      where id = v_evento_id;
      v_gerados := v_gerados + 1;
    end if;
    v_evento_id := null;
  end loop;

  for v_candidato in
    select associacao.id as associacao_id, associacao.pessoa_id, associacao.fim_em,
      pessoa.nome, pessoa.email
    from public.biblioteca_associacoes associacao
    join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
    where associacao.status = 'ativo'
      and associacao.fim_em between current_date and current_date + v_config.lembrete_associacao_dias_antecedencia
      and pessoa.status = 'ativo'
      and pessoa.autoriza_notificacao is true
      and nullif(trim(pessoa.email), '') is not null
      and trim(pessoa.email) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    order by associacao.fim_em, associacao.id
  loop
    v_chave := 'associacao_vencendo:' || v_candidato.associacao_id::text || ':' || v_candidato.fim_em::text;
    insert into public.biblioteca_lembretes_email
      (pessoa_id, tipo, associacao_id, evento_data, evento_chave)
    values
      (v_candidato.pessoa_id, 'associacao_vencendo', v_candidato.associacao_id, v_candidato.fim_em, v_chave)
    on conflict (evento_chave) do nothing
    returning id into v_evento_id;

    if v_evento_id is not null then
      insert into public.notificacoes
        (pessoa_id, tipo, titulo, mensagem, canal, status, modulo_origem)
      values
        (v_candidato.pessoa_id,
         'alerta',
         'Associação da Biblioteca próxima do vencimento',
         format('Sua associação à Biblioteca tem vigência até %s. Entre em contato com a equipe para verificar a renovação.', to_char(v_candidato.fim_em, 'DD/MM/YYYY')),
         'email', 'pendente', 'biblioteca')
      returning id into v_notificacao_id;

      update public.biblioteca_lembretes_email
      set notificacao_id = v_notificacao_id
      where id = v_evento_id;
      v_gerados := v_gerados + 1;
    end if;
    v_evento_id := null;
  end loop;

  return v_gerados;
end;
$$;

revoke all on function public.biblioteca_gerar_lembretes_email() from public, anon, authenticated;
grant execute on function public.biblioteca_gerar_lembretes_email() to service_role;

comment on function public.biblioteca_gerar_lembretes_email() is
  'Gera lembretes idempotentes de vencimento e atraso somente para pessoas ativas que autorizaram notificações por e-mail; execução exclusiva do dispatcher service_role.';

commit;
