begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('biblioteca-digital', 'biblioteca-digital', false, 52428800, array['application/pdf']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table public.biblioteca_acervo_digital (
  id uuid primary key default gen_random_uuid(),
  livro_id uuid not null references public.catalogo_livros(id) on delete restrict,
  titulo text not null check (char_length(btrim(titulo)) between 2 and 200),
  nome_arquivo text not null check (char_length(btrim(nome_arquivo)) between 1 and 240),
  storage_path text not null unique check (char_length(storage_path) between 8 and 500),
  content_type text not null check (content_type = 'application/pdf'),
  tamanho_bytes bigint not null check (tamanho_bytes between 1 and 52428800),
  sha256_hex text not null check (sha256_hex ~ '^[0-9a-f]{64}$'),
  visibilidade text not null default 'interno' check (visibilidade in ('interno', 'publico')),
  publicado boolean not null default false,
  ativo boolean not null default true,
  criado_por uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index biblioteca_acervo_digital_livro_idx
  on public.biblioteca_acervo_digital (livro_id, criado_em desc)
  where ativo is true;
create index biblioteca_acervo_digital_publicado_idx
  on public.biblioteca_acervo_digital (livro_id, criado_em desc)
  where ativo is true and publicado is true and visibilidade = 'publico';

alter table public.biblioteca_acervo_digital enable row level security;
revoke all on public.biblioteca_acervo_digital from anon, authenticated;
grant select on public.biblioteca_acervo_digital to anon, authenticated;
grant insert, update, delete on public.biblioteca_acervo_digital to authenticated;

create policy biblioteca_acervo_digital_public_select
  on public.biblioteca_acervo_digital for select to anon, authenticated
  using (ativo is true and publicado is true and visibilidade = 'publico');
create policy biblioteca_acervo_digital_staff_select
  on public.biblioteca_acervo_digital for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_acervo_digital_staff_insert
  on public.biblioteca_acervo_digital for insert to authenticated
  with check (public.can_access_library_module('biblioteca') and criado_por = (select auth.uid()));
create policy biblioteca_acervo_digital_staff_update
  on public.biblioteca_acervo_digital for update to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));
create policy biblioteca_acervo_digital_staff_delete
  on public.biblioteca_acervo_digital for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

create policy biblioteca_digital_storage_staff_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'biblioteca-digital' and public.can_access_library_module('biblioteca'));
create policy biblioteca_digital_storage_staff_select
  on storage.objects for select to authenticated
  using (bucket_id = 'biblioteca-digital' and public.can_access_library_module('biblioteca'));
create policy biblioteca_digital_storage_staff_update
  on storage.objects for update to authenticated
  using (bucket_id = 'biblioteca-digital' and public.can_access_library_module('biblioteca'))
  with check (bucket_id = 'biblioteca-digital' and public.can_access_library_module('biblioteca'));
create policy biblioteca_digital_storage_staff_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'biblioteca-digital' and public.can_access_library_module('biblioteca'));

commit;
