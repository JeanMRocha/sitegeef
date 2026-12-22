begin;

create table public.biblioteca_situacoes_exemplares (
  codigo text primary key check (codigo ~ '^[a-z][a-z0-9_]{1,31}$'),
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  impede_emprestimo boolean not null default false,
  ignorar_inventario boolean not null default false,
  controlado_circulacao boolean not null default false,
  sistema boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint biblioteca_situacoes_exemplares_circulacao_check check (
    not controlado_circulacao or impede_emprestimo
  )
);

insert into public.biblioteca_situacoes_exemplares
  (codigo, nome, impede_emprestimo, ignorar_inventario, controlado_circulacao, sistema)
values
  ('disponivel', 'Disponível', false, false, false, true),
  ('emprestado', 'Emprestado', true, false, true, true),
  ('reservado', 'Reservado', true, false, true, true),
  ('danificado', 'Danificado', true, false, false, true),
  ('perdido', 'Perdido', true, true, false, true)
on conflict (codigo) do nothing;

insert into public.biblioteca_situacoes_exemplares (codigo, nome, impede_emprestimo)
select distinct exemplar.situacao, initcap(replace(exemplar.situacao, '_', ' ')), exemplar.situacao <> 'disponivel'
from public.exemplares exemplar
where exemplar.situacao ~ '^[a-z][a-z0-9_]{1,31}$'
on conflict (codigo) do nothing;

alter table public.exemplares
  add constraint exemplares_situacao_biblioteca_fk
  foreign key (situacao) references public.biblioteca_situacoes_exemplares (codigo)
  on update cascade not valid;
alter table public.biblioteca_inventarios
  drop constraint if exists biblioteca_inventarios_situacao_exemplar_check;
alter table public.biblioteca_inventarios
  add constraint biblioteca_inventarios_situacao_exemplar_fk
  foreign key (situacao_exemplar) references public.biblioteca_situacoes_exemplares (codigo)
  on update cascade not valid;

create index biblioteca_situacoes_exemplares_ativas_idx
  on public.biblioteca_situacoes_exemplares (nome)
  where ativo;

alter table public.biblioteca_situacoes_exemplares enable row level security;
revoke all on public.biblioteca_situacoes_exemplares from anon, authenticated;
grant select, insert, update on public.biblioteca_situacoes_exemplares to authenticated;
create policy biblioteca_situacoes_exemplares_staff_read
  on public.biblioteca_situacoes_exemplares for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_situacoes_exemplares_staff_write
  on public.biblioteca_situacoes_exemplares for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create or replace function public.library_import_exemplars_csv(p_items jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_item jsonb;
  v_title text;
  v_author text;
  v_isbn text;
  v_code text;
  v_status text;
  v_book_id uuid;
  v_work_id uuid;
  v_copy_id uuid;
  v_order_date date;
  v_received_date date;
  v_invoice_date date;
  v_acquisition_price numeric(12,2);
  v_created integer := 0;
  v_skipped integer := 0;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 500 then
    raise check_violation using message = 'A importação deve conter de 1 a 500 exemplares.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_title := nullif(trim(v_item->>'titulo'), '');
    v_author := nullif(trim(v_item->>'autor'), '');
    v_isbn := nullif(trim(v_item->>'isbn'), '');
    v_code := nullif(trim(v_item->>'codigo'), '');
    v_status := coalesce(nullif(trim(v_item->>'situacao'), ''), 'disponivel');
    if v_title is null or v_code is null or length(v_code) > 120 then
      raise check_violation using message = 'Título e código válido são obrigatórios em cada exemplar.';
    end if;
    if not exists (select 1 from public.biblioteca_situacoes_exemplares where codigo = v_status and ativo and not controlado_circulacao) then
      raise check_violation using message = 'Situação inativa ou controlada pela circulação não pode ser importada.';
    end if;
    if char_length(coalesce(v_item->>'fornecedor', '')) > 200 or char_length(coalesce(v_item->>'numero_pedido', '')) > 80 or char_length(coalesce(v_item->>'numero_fatura', '')) > 100 then
      raise check_violation using message = 'Fornecedor, pedido ou fatura excede o limite de caracteres.';
    end if;
    begin
      v_order_date := nullif(trim(v_item->>'data_pedido'), '')::date;
      v_received_date := nullif(trim(v_item->>'data_recebimento'), '')::date;
      v_invoice_date := nullif(trim(v_item->>'data_fatura'), '')::date;
    exception when others then
      raise check_violation using message = 'Data de aquisição inválida; use o formato AAAA-MM-DD.';
    end;
    if v_order_date is not null and v_received_date is not null and v_received_date < v_order_date then
      raise check_violation using message = 'Recebimento não pode ocorrer antes do pedido.';
    end if;
    if nullif(trim(v_item->>'preco_aquisicao'), '') is not null and trim(v_item->>'preco_aquisicao') !~ '^\d{1,10}(\.\d{1,2})?$' then
      raise check_violation using message = 'Preço de aquisição deve ser não negativo, com até dez dígitos e duas casas decimais.';
    end if;
    begin v_acquisition_price := nullif(trim(v_item->>'preco_aquisicao'), '')::numeric(12,2);
    exception when others then raise check_violation using message = 'Preço de aquisição inválido.';
    end;
    if v_acquisition_price < 0 then raise check_violation using message = 'Preço de aquisição não pode ser negativo.'; end if;
    if exists (select 1 from public.exemplares where codigo = v_code) then v_skipped := v_skipped + 1; continue; end if;
    select livro.id into v_book_id from public.catalogo_livros livro where livro.chave_catalogo = public.book_catalog_key(v_title, v_author, v_isbn);
    select obra.id into v_work_id from public.obras obra where obra.livro_id = v_book_id order by obra.criado_em, obra.id limit 1;
    if v_work_id is null then raise check_violation using message = 'Uma ou mais obras do CSV não existem no catálogo da Biblioteca.'; end if;
    insert into public.exemplares (obra_id, codigo, situacao, conservacao, localizacao, origem, fornecedor, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao)
    values (v_work_id, v_code, v_status, nullif(trim(v_item->>'conservacao'), ''), nullif(trim(v_item->>'localizacao'), ''), coalesce(nullif(trim(v_item->>'origem'), ''), 'acervo'), nullif(trim(v_item->>'fornecedor'), ''), nullif(trim(v_item->>'numero_pedido'), ''), v_order_date, v_received_date, nullif(trim(v_item->>'numero_fatura'), ''), v_invoice_date, v_acquisition_price)
    on conflict (codigo) do nothing returning id into v_copy_id;
    if v_copy_id is null then v_skipped := v_skipped + 1; else v_created := v_created + 1; end if;
  end loop;
  return jsonb_build_object('created', v_created, 'skipped_existing', v_skipped);
end;
$$;
revoke all on function public.library_import_exemplars_csv(jsonb) from public, anon;
grant execute on function public.library_import_exemplars_csv(jsonb) to authenticated;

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
    and (p_assunto_id is null or livro.assunto_principal_id = p_assunto_id)
    and (p_situacao_exemplar is null or exemplar.situacao = p_situacao_exemplar)
    and coalesce(situacao.ignorar_inventario, false) is false
  order by exemplar.codigo;
  update public.biblioteca_inventarios set total_snapshot = (select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id) where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) to authenticated;

create or replace function public.library_create_loan(
  p_exemplar_id uuid, p_pessoa_id uuid, p_prazo_devolucao date, p_data_retirada date default current_date
)
returns public.emprestimos language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_exemplar public.exemplares%rowtype;
  v_pessoa public.pessoas%rowtype;
  v_emprestimo public.emprestimos%rowtype;
  v_exige_associacao boolean;
begin
  if not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  if p_data_retirada is null or p_prazo_devolucao is null or p_prazo_devolucao < p_data_retirada then raise check_violation using message = 'O prazo deve ser igual ou posterior à retirada.'; end if;
  select exige_associacao_ativa into v_exige_associacao from public.biblioteca_configuracoes where id is true;
  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or not exists (
    select 1 from public.biblioteca_situacoes_exemplares situacao
    where situacao.codigo = v_exemplar.situacao and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao
  ) then raise check_violation using message = 'O exemplar não está disponível para empréstimo.'; end if;
  select * into v_pessoa from public.pessoas where id = p_pessoa_id;
  if not found or v_pessoa.status is distinct from 'ativo' then raise check_violation using message = 'A pessoa não está ativa para empréstimo.'; end if;
  if coalesce(v_exige_associacao, false) and not exists (
    select 1 from public.biblioteca_associacoes where pessoa_id = p_pessoa_id and status = 'ativo'
      and (inicio_em is null or inicio_em <= p_data_retirada) and (fim_em is null or fim_em >= p_data_retirada)
  ) then raise check_violation using message = 'É necessária uma associação ativa à Biblioteca.'; end if;
  insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status)
  values (p_exemplar_id, p_pessoa_id, p_data_retirada, p_prazo_devolucao, 'em_aberto') returning * into v_emprestimo;
  update public.exemplares set situacao = 'emprestado' where id = p_exemplar_id;
  return v_emprestimo;
end;
$$;
revoke all on function public.library_create_loan(uuid, uuid, date, date) from public, anon;
grant execute on function public.library_create_loan(uuid, uuid, date, date) to authenticated;

create or replace function public.library_confirm_reservation(p_reserva_id uuid, p_exemplar_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_reserva public.reservas%rowtype;
  v_exemplar public.exemplares%rowtype;
  v_primeira_reserva_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.'; end if;
  select * into v_exemplar from public.exemplares where id = p_exemplar_id for update;
  if not found or not exists (
    select 1 from public.biblioteca_situacoes_exemplares situacao
    where situacao.codigo = v_exemplar.situacao and situacao.ativo and not situacao.impede_emprestimo and not situacao.controlado_circulacao
  ) then raise check_violation using message = 'O exemplar não está disponível para esta reserva.'; end if;
  select * into v_reserva from public.reservas where id = p_reserva_id for update;
  if not found or v_reserva.status is distinct from 'aguardando' or v_exemplar.obra_id is distinct from v_reserva.obra_id then raise check_violation using message = 'A reserva não está aguardando ou pertence a outra obra.'; end if;
  select id into v_primeira_reserva_id from public.reservas
  where obra_id = v_reserva.obra_id and status = 'aguardando' and exemplar_id is null
  order by posicao_fila nulls last, criado_em, id limit 1;
  if v_primeira_reserva_id is distinct from v_reserva.id then raise check_violation using message = 'A reserva deve respeitar a ordem da fila.'; end if;
  update public.reservas set status = 'confirmado', exemplar_id = p_exemplar_id where id = p_reserva_id;
  update public.exemplares set situacao = 'reservado' where id = p_exemplar_id;
  return true;
end;
$$;
revoke all on function public.library_confirm_reservation(uuid, uuid) from public, anon;
grant execute on function public.library_confirm_reservation(uuid, uuid) to authenticated;

commit;
