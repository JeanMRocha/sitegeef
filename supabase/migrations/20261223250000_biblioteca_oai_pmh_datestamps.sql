begin;

create or replace function public.catalogo_oai_touch_livro()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_old_id uuid; v_new_id uuid;
begin
  if tg_op <> 'INSERT' then v_old_id := old.livro_id; end if;
  if tg_op <> 'DELETE' then v_new_id := new.livro_id; end if;
  if v_old_id is not null then
    update public.catalogo_livros set atualizado_em = now() where id = v_old_id;
  end if;
  if v_new_id is not null and v_new_id is distinct from v_old_id then
    update public.catalogo_livros set atualizado_em = now() where id = v_new_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.catalogo_oai_touch_authority_links()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_old_id uuid;
  v_new_id uuid;
  v_reference_id uuid;
  v_livro_id uuid;
  v_relation_table text := tg_argv[0];
  v_reference_column text := tg_argv[1];
begin
  if tg_op <> 'INSERT' then v_old_id := old.id; end if;
  if tg_op <> 'DELETE' then v_new_id := new.id; end if;
  foreach v_reference_id in array array[v_old_id, v_new_id] loop
    if v_reference_id is null then continue; end if;
    for v_livro_id in execute format(
      'select distinct livro_id from public.%I where %I = $1', v_relation_table, v_reference_column
    ) using v_reference_id loop
      update public.catalogo_livros set atualizado_em = now() where id = v_livro_id;
    end loop;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.catalogo_oai_touch_catalog_row()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if (to_jsonb(new) - 'atualizado_em') is distinct from (to_jsonb(old) - 'atualizado_em') then
    new.atualizado_em := now();
  end if;
  return new;
end;
$$;

drop trigger if exists catalogo_livros_oai_datestamp on public.catalogo_livros;
create trigger catalogo_livros_oai_datestamp
before update on public.catalogo_livros
for each row execute function public.catalogo_oai_touch_catalog_row();

drop trigger if exists catalogo_livro_assuntos_oai_datestamp on public.catalogo_livro_assuntos;
create trigger catalogo_livro_assuntos_oai_datestamp
after insert or update or delete on public.catalogo_livro_assuntos
for each row execute function public.catalogo_oai_touch_livro();

drop trigger if exists catalogo_identificadores_oai_datestamp on public.catalogo_identificadores;
create trigger catalogo_identificadores_oai_datestamp
after insert or update or delete on public.catalogo_identificadores
for each row execute function public.catalogo_oai_touch_livro();

drop trigger if exists catalogo_livro_marcadores_oai_datestamp on public.catalogo_livro_marcadores;
create trigger catalogo_livro_marcadores_oai_datestamp
after insert or update or delete on public.catalogo_livro_marcadores
for each row execute function public.catalogo_oai_touch_livro();

drop trigger if exists catalogo_livro_campos_oai_datestamp on public.catalogo_livro_campos_personalizados;
create trigger catalogo_livro_campos_oai_datestamp
after insert or update or delete on public.catalogo_livro_campos_personalizados
for each row execute function public.catalogo_oai_touch_livro();

drop trigger if exists catalogo_assuntos_oai_datestamp on public.catalogo_assuntos;
create trigger catalogo_assuntos_oai_datestamp
after update or delete on public.catalogo_assuntos
for each row execute function public.catalogo_oai_touch_authority_links('catalogo_livro_assuntos', 'assunto_id');

drop trigger if exists catalogo_marcadores_oai_datestamp on public.catalogo_marcadores;
create trigger catalogo_marcadores_oai_datestamp
after update or delete on public.catalogo_marcadores
for each row execute function public.catalogo_oai_touch_authority_links('catalogo_livro_marcadores', 'marcador_id');

drop trigger if exists catalogo_campos_oai_datestamp on public.catalogo_campos_personalizados;
create trigger catalogo_campos_oai_datestamp
after update or delete on public.catalogo_campos_personalizados
for each row execute function public.catalogo_oai_touch_authority_links('catalogo_livro_campos_personalizados', 'campo_id');

revoke all on function public.catalogo_oai_touch_livro() from public, anon, authenticated;
revoke all on function public.catalogo_oai_touch_authority_links() from public, anon, authenticated;
revoke all on function public.catalogo_oai_touch_catalog_row() from public, anon, authenticated;

commit;
