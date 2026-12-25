begin;

alter table public.biblioteca_pedido_aquisicao_eventos
  drop constraint if exists biblioteca_pedido_aquisicao_eventos_acao_check;
alter table public.biblioteca_pedido_aquisicao_eventos
  add constraint biblioteca_pedido_aquisicao_eventos_acao_check
  check (acao in (
    'criado', 'item_adicionado', 'solicitado', 'aprovado', 'recebido',
    'cancelado', 'cotacao_registrada', 'cotacao_selecionada', 'cancelar'
  ));

commit;
