begin;

create or replace function public.library_import_exemplars_csv(p_items jsonb)
returns jsonb
language plpgsql
security definer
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
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise check_violation using message = 'A importação deve conter de 1 a 500 exemplares.';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 500 then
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
    if v_status not in ('disponivel', 'danificado', 'perdido') then
      raise check_violation using message = 'Situação de circulação não pode ser importada sem empréstimo ou reserva vinculados.';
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
    begin
      v_acquisition_price := nullif(trim(v_item->>'preco_aquisicao'), '')::numeric(12,2);
    exception when others then
      raise check_violation using message = 'Preço de aquisição inválido.';
    end;
    if v_acquisition_price < 0 then raise check_violation using message = 'Preço de aquisição não pode ser negativo.'; end if;
    if exists (select 1 from public.exemplares where codigo = v_code) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    select livro.id into v_book_id
      from public.catalogo_livros livro
      where livro.chave_catalogo = public.book_catalog_key(v_title, v_author, v_isbn);
    select obra.id into v_work_id from public.obras obra where obra.livro_id = v_book_id order by obra.criado_em, obra.id limit 1;
    if v_work_id is null then raise check_violation using message = 'Uma ou mais obras do CSV não existem no catálogo da Biblioteca.'; end if;
    insert into public.exemplares (obra_id, codigo, situacao, conservacao, localizacao, origem, fornecedor, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao)
    values (v_work_id, v_code, v_status, nullif(trim(v_item->>'conservacao'), ''), nullif(trim(v_item->>'localizacao'), ''), coalesce(nullif(trim(v_item->>'origem'), ''), 'acervo'), nullif(trim(v_item->>'fornecedor'), ''), nullif(trim(v_item->>'numero_pedido'), ''), v_order_date, v_received_date, nullif(trim(v_item->>'numero_fatura'), ''), v_invoice_date, v_acquisition_price)
    on conflict (codigo) do nothing
    returning id into v_copy_id;
    if v_copy_id is null then v_skipped := v_skipped + 1;
    else v_created := v_created + 1;
    end if;
  end loop;
  return jsonb_build_object('created', v_created, 'skipped_existing', v_skipped);
end;
$$;

revoke all on function public.library_import_exemplars_csv(jsonb) from public, anon;
grant execute on function public.library_import_exemplars_csv(jsonb) to authenticated;

commit;
