begin;

-- 1) Catálogo oficial de funções do GEEF com descrições de ajuda (sem nomes pessoais)
with funcoes_geef(nome, escalavel, descricao) as (
  values
    ('Recepção', true, 'Acolhimento fraterno no hall (quintas 18h30–20h30), orientação de frequentadores, registro de pedidos e apoio ao palestrante.'),
    ('Dirigente', true, 'Condução da reunião pública, abertura, coordenação do roteiro e encerramento.'),
    ('Apoio', true, 'Apoio logístico à reunião pública, organização do salão e suporte à equipe.'),
    ('Paginista', true, 'Seleção e leitura da página inicial de obra espírita na reunião pública.'),
    ('Prece Inicial', true, 'Condução da prece de abertura da reunião.'),
    ('Prece Final', true, 'Condução da prece de encerramento e vibrações.'),
    ('Aplicador de Passe', true, 'Aplicação do passe (reuniões, evangelização, APSE e passe no lar em duplas; exige grupo de estudos e formação contínua).'),
    ('Expositor', true, 'Exposição doutrinária em reuniões públicas e eventos.'),
    ('Atendimento Fraterno', false, 'Escuta acolhedora e diálogo fraterno reservado.'),
    ('Facilitador de Estudo', false, 'Condução de grupos de estudo da Obra Básica (ESDE/EADE).'),
    ('Evangelizador Infantil', false, 'Aulas e atividades de evangelização para crianças.'),
    ('Evangelizador Juvenil', false, 'Acompanhamento e estudos da mocidade/juventude espírita.'),
    ('Implantação Evangelho no Lar', false, 'Orientação e visitas para implantação do Evangelho no Lar.'),
    ('Visitas Fraternas', false, 'Visitas de apoio fraterno e passes no lar (realizadas sempre em duplas).'),
    ('Equipe de Limpeza', true, 'Escala semanal de limpeza e conservação da casa.'),
    ('Manutenção Geral', false, 'Reparos e conservação predial e patrimonial.'),
    ('Cestas Básicas (APSE)', false, 'Arrecadação, arrumação e entrega de cestas básicas com estudo do Evangelho.'),
    ('Cantina', false, 'Apoio à cantina e lanches de integração e eventos.'),
    ('Bazar', false, 'Organização e atendimento do bazar beneficente.'),
    ('Divulgação Web e Redes Sociais', false, 'Site, cartazes, vídeos educativos e gestão das redes sociais do GEEF.'),
    ('Realização de Eventos', false, 'Organização de palestras especiais, conferências e comemorações.')
)
insert into public.funcoes (nome, escalavel, descricao, ativo)
select fg.nome, fg.escalavel, fg.descricao, true
from funcoes_geef fg
on conflict (nome) do update set
  descricao = coalesce(nullif(btrim(public.funcoes.descricao), ''), excluded.descricao);

-- 2) Subáreas / funções estruturais por departamento (base: Diretorias internas GEEF, sem nomes pessoais)
with depto_subareas(depto_nome, funcao_nome, descricao) as (
  values
    ('Estudos Doutrinários', 'Facilitadores do Estudo da Obra Básica', 'Condução dos grupos de estudo sistematizado da Doutrina Espírita.'),
    ('Evangelização Infantil', 'Evangelizadores da Infância', 'Planejamento e condução das aulas de evangelização infantil.'),
    ('Evangelização Infantil', 'Apoio da Infância', 'Suporte em sala, acolhimento das crianças e organização de materiais.'),
    ('Juventude / Mocidade', 'Evangelizadores da Juventude', 'Condução dos encontros e estudos com a juventude espírita.'),
    ('Juventude / Mocidade', 'Apoio da Juventude', 'Apoio logístico e integração nas atividades da mocidade.'),
    ('Atendimento Espiritual', 'Recepção', 'Acolhimento fraterno (quintas 18h30–20h30), orientação e apoio ao palestrante.'),
    ('Atendimento Espiritual', 'Atendimento Fraterno pelo Diálogo', 'Escuta sigilosa e encaminhamento doutrinário fraterno.'),
    ('Atendimento Espiritual', 'Atendimento pelo Passe', 'Coordenação e aplicação dos passes conforme Regimento Interno.'),
    ('Atendimento Espiritual', 'Implantação do Evangelho no Lar', 'Orientação e apoio inicial às famílias.'),
    ('Atendimento Espiritual', 'Visitas Fraternas', 'Visitas e passe no lar sempre em duplas.'),
    ('Mediunidade', 'Estudo e Educação da Mediunidade', 'Encontros de estudo e prática mediúnica conforme orientação doutrinária.'),
    ('Comunicação Social Espírita', 'Reuniões Públicas (Escalas e Formulários)', 'Escalas anuais/mensais, cartazes, fichas de palestra e formulários de imagem.'),
    ('Comunicação Social Espírita', 'Implantação e Manutenção Web e Redes Sociais', 'Site oficial, redes sociais e vídeos educativos.'),
    ('Comunicação Social Espírita', 'Realização de Eventos e Conferências', 'Planejamento, procedimentos e distribuição de tarefas de eventos.'),
    ('Biblioteca', 'Catalogação e Empréstimos', 'Catalogação de obras, cotações de compra e empréstimos.'),
    ('Livraria', 'Vendas de Livros e Reposição', 'Atendimento de vendas, controle de estoque e cotações.'),
    ('APSE', 'Arrecadação e Arrumação de Cesta Básica', 'Coleta, triagem e montagem das cestas básicas.'),
    ('APSE', 'Entrega de Cestas Básicas com Estudo do Evangelho', 'Entregas acompanhadas de momento fraterno do Evangelho.'),
    ('APSE', 'Cursos Diversos', 'Programação e acompanhamento de cursos e oficinas sociais.'),
    ('Patrimônio', 'Manutenção Geral', 'Reparos e conservação predial e de equipamentos.'),
    ('Patrimônio', 'Equipe de Limpeza', 'Escala semanal de limpeza e higiene da casa.'),
    ('Eventos', 'Cantina', 'Organização da cantina e lanches de integração.'),
    ('Eventos', 'Bazar', 'Triagem, organização e atendimento do bazar beneficente.')
)
insert into public.departamento_funcoes (departamento_id, nome, descricao, ativo)
select d.id, ds.funcao_nome, ds.descricao, true
from depto_subareas ds
join public.departamentos d on d.nome = ds.depto_nome
on conflict (departamento_id, (lower(btrim(nome)))) do nothing;

-- 3) Tabela de Normas e Regimentos Internos por Departamento
create table if not exists public.departamento_normas (
  id uuid primary key default gen_random_uuid(),
  departamento_id uuid not null references public.departamentos(id) on delete cascade,
  titulo text not null check (char_length(btrim(titulo)) between 3 and 200),
  versao text not null default '1.0' check (char_length(btrim(versao)) between 1 and 40),
  data_aprovacao date,
  conteudo text not null check (char_length(btrim(conteudo)) between 10 and 12000),
  ativo boolean not null default true,
  atualizado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create unique index if not exists departamento_normas_depto_titulo_uidx
  on public.departamento_normas (departamento_id, lower(btrim(titulo)));

alter table public.departamento_normas enable row level security;
revoke all on public.departamento_normas from anon, authenticated;
grant select on public.departamento_normas to authenticated;

drop policy if exists departamento_normas_select on public.departamento_normas;
create policy departamento_normas_select
  on public.departamento_normas for select to authenticated
  using (ativo is true or public.has_system_permission('pode_gerenciar_departamentos'));

create or replace function public.geef_salvar_departamento_norma(
  p_departamento_id uuid,
  p_titulo text,
  p_conteudo text,
  p_versao text default '1.0',
  p_data_aprovacao date default null,
  p_norma_id uuid default null
)
returns public.departamento_normas
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_row public.departamento_normas%rowtype;
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise insufficient_privilege using message = 'Permissão para gerenciar departamentos e normas necessária.';
  end if;
  if not exists (select 1 from public.departamentos where id = p_departamento_id) then
    raise check_violation using message = 'Departamento não encontrado.';
  end if;
  if nullif(btrim(p_titulo), '') is null or char_length(btrim(p_titulo)) < 3 then
    raise check_violation using message = 'Informe um título válido para a norma.';
  end if;
  if nullif(btrim(p_conteudo), '') is null or char_length(btrim(p_conteudo)) < 10 then
    raise check_violation using message = 'Informe o conteúdo ou resumo da norma.';
  end if;

  if p_norma_id is not null then
    update public.departamento_normas
      set titulo = btrim(p_titulo),
          versao = coalesce(nullif(btrim(p_versao), ''), '1.0'),
          data_aprovacao = p_data_aprovacao,
          conteudo = btrim(p_conteudo),
          atualizado_por = auth.uid(),
          atualizado_em = now()
      where id = p_norma_id and departamento_id = p_departamento_id
      returning * into v_row;
    if not found then
      raise check_violation using message = 'Norma não encontrada neste departamento.';
    end if;
  else
    insert into public.departamento_normas (
      departamento_id, titulo, versao, data_aprovacao, conteudo, ativo, atualizado_por
    ) values (
      p_departamento_id, btrim(p_titulo), coalesce(nullif(btrim(p_versao), ''), '1.0'),
      p_data_aprovacao, btrim(p_conteudo), true, auth.uid()
    )
    on conflict (departamento_id, (lower(btrim(titulo)))) do update set
      versao = excluded.versao,
      data_aprovacao = excluded.data_aprovacao,
      conteudo = excluded.conteudo,
      ativo = true,
      atualizado_por = excluded.atualizado_por,
      atualizado_em = now()
    returning * into v_row;
  end if;

  return v_row;
end;
$$;
revoke all on function public.geef_salvar_departamento_norma(uuid, text, text, text, date, uuid) from public, anon;
grant execute on function public.geef_salvar_departamento_norma(uuid, text, text, text, date, uuid) to authenticated;

create or replace function public.geef_toggle_departamento_norma(
  p_norma_id uuid,
  p_ativo boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_gerenciar_departamentos') then
    raise insufficient_privilege using message = 'Permissão para gerenciar departamentos e normas necessária.';
  end if;
  update public.departamento_normas
    set ativo = coalesce(p_ativo, false),
        atualizado_por = auth.uid(),
        atualizado_em = now()
    where id = p_norma_id;
  if not found then
    raise check_violation using message = 'Norma não encontrada.';
  end if;
  return true;
end;
$$;
revoke all on function public.geef_toggle_departamento_norma(uuid, boolean) from public, anon;
grant execute on function public.geef_toggle_departamento_norma(uuid, boolean) to authenticated;

-- 4) Semear os 2 regimentos internos resumidos (Passe e Recepção) em Atendimento Espiritual
insert into public.departamento_normas (departamento_id, titulo, versao, data_aprovacao, conteudo, ativo)
select
  d.id,
  'Regimento Interno — Aplicação de Passes',
  '2022.09',
  '2022-09-06'::date,
  'Síntese do regimento aprovado em 06/09/2022: coordenação pelo Departamento de Atendimento Espiritual/Mediunidade. Abrange palestras públicas, evangelização, assistência social, passe no lar (sempre em duplas) e reuniões mediúnicas. Requisitos: participação assídua em grupo de estudos, atuação em outra atividade da casa, formação continuada e presença em reuniões administrativas. Recomendações: trajes discretos, sem perfumes fortes ou adornos ruidosos, equilíbrio físico/mental/espiritual, não tocar no atendido, evitar manifestação mediúnica ostensiva. Impedimentos: doença contagiosa/suspeita, uso de álcool, fumo, drogas ilícitas ou medicação controlada sem acompanhamento médico, e sintomas de alteração de percepção/humor. Afastamento superior a 2 semanas exige avaliação da coordenação antes do retorno. Técnica adotada: 3 dispersões discretas de cima para baixo, pausa e imposição de mãos no coronário, de olhos abertos. Casos especiais: gestante ou criança de colo recebem passe único; em caso de manifestação mediúnica, conduzir com tranquilidade à sala de evangelização.',
  true
from public.departamentos d
where d.nome = 'Atendimento Espiritual'
on conflict (departamento_id, (lower(btrim(titulo)))) do nothing;

insert into public.departamento_normas (departamento_id, titulo, versao, data_aprovacao, conteudo, ativo)
select
  d.id,
  'Regimento Interno — Atividade de Recepção',
  '2025.1',
  null,
  'Síntese do regimento interno da Recepção (sujeito a revisão/aprovação da Diretoria): fundamenta-se no compromisso com Jesus, caridade com a Doutrina Espírita e amor ao Centro Espírita. Atuação no hall de entrada às quintas-feiras, das 18h30 às 20h30, acolhendo frequentadores com empatia, brandura e segurança. Requisitos: integração em grupo de estudo e conhecimento das atividades da casa. Responsabilidades: acolher e encaminhar para estudos, palestras, atendimento fraterno e evangelização; registrar pedidos de atendimento fraterno, cestas básicas, Evangelho no Lar e voluntariado; recepcionar e acompanhar palestrantes visitantes; manter confidencialidade e respeito à diversidade; comunicar incidentes ou emergências à coordenação do Departamento de Atendimento Espiritual. Prevê capacitação periódica, atendimento virtual cordial e acompanhamento de indicadores (atendimentos semanais, retorno e avaliação).',
  true
from public.departamentos d
where d.nome = 'Atendimento Espiritual'
on conflict (departamento_id, (lower(btrim(titulo)))) do nothing;

commit;
