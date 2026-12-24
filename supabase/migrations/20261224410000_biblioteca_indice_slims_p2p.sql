begin;

alter table public.obras
  add column if not exists slims_p2p_id bigint
  generated always as (
    ('x' || substr(encode(extensions.digest(id::text, 'sha256'::text), 'hex'), 1, 13))::bit(52)::bigint
  ) stored;

create index if not exists obras_slims_p2p_id_idx
  on public.obras (slims_p2p_id);

comment on column public.obras.slims_p2p_id is
  'Alias decimal estável compatível com o identificador numérico do protocolo SLiMS P2P.';

commit;
