-- super-train — vários pontos de parada por quadra, cada um com observação
-- Rode este arquivo em Supabase → SQL Editor (uma vez).

alter table ponto_parada
  add column if not exists id uuid not null default gen_random_uuid();

alter table ponto_parada drop constraint if exists ponto_parada_pkey;
alter table ponto_parada add primary key (id);

alter table ponto_parada add column if not exists observacao text;

create index if not exists ponto_parada_quadra_idx
  on ponto_parada (territorio_id, quadra_id);
