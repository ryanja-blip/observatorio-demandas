-- =====================================================================
-- Observatório Demanda Jovem · atualização 6 do banco:
-- LINHA DO TEMPO DA DEMANDA + PÁGINA DA EQUIPE
-- Rode DEPOIS do supabase-v5.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- O que muda:
--  A. Cada demanda ganha as etapas da linha do tempo:
--       Registrada → Apoiada (meta batida) → Enviada à prefeitura
--       → Respondida → Resolvida
--     com protocolo, órgão, datas e o resumo da resposta.
--  B. "Meta batida" fica registrada sozinha: quando os apoios chegam a 50,
--     o banco anota a data (coluna meta_em).
--  C. Página da equipe (equipe.html): só quem está em privado.moderadores
--     (a mesma lista do moderar.html) consegue mudar essas informações,
--     pela função equipe_atualizar. O público só LÊ.
-- =====================================================================

-- ---------- A. Colunas novas (todas só de leitura para o público) ----------
alter table public.demandas add column if not exists meta_em       timestamptz;  -- quando bateu 50 apoios
alter table public.demandas add column if not exists orgao         text;         -- para onde foi enviada (ex.: "Ouvidoria da Prefeitura de Vitória")
alter table public.demandas add column if not exists protocolo     text;         -- número de protocolo da ouvidoria
alter table public.demandas add column if not exists enviada_em    timestamptz;
alter table public.demandas add column if not exists resposta      text;         -- resumo da resposta do órgão
alter table public.demandas add column if not exists respondida_em timestamptz;
alter table public.demandas add column if not exists resolvida_em  timestamptz;

-- situação: entra "respondida" (as antigas continuam valendo)
--   aberta      = Registrada / Apoiada (o site calcula pelos apoios)
--   encaminhada = Enviada ao órgão
--   respondida  = O órgão respondeu
--   andamento   = Respondida e em andamento (obra ou serviço começou)
--   resolvida   = Resolvida
alter table public.demandas drop constraint if exists situacao_valida;
alter table public.demandas add constraint situacao_valida
  check (situacao in ('aberta', 'encaminhada', 'respondida', 'andamento', 'resolvida') and char_length(coalesce(situacao_nota, '')) <= 300);

alter table public.demandas drop constraint if exists linha_do_tempo_valida;
alter table public.demandas add constraint linha_do_tempo_valida check (
      char_length(coalesce(orgao, ''))     <= 120
  and char_length(coalesce(protocolo, '')) <= 60
  and char_length(coalesce(resposta, ''))  <= 1000
);

-- ---------- B. Meta batida: anota a data sozinho ----------
-- 50 = o mesmo número de "metaApoios" em js/config.js. Se mudar lá, mude aqui.
create or replace function privado.anotar_meta() returns trigger
language plpgsql
set search_path = privado, public
as $$
begin
  if new.apoios >= 50 and new.meta_em is null then
    new.meta_em := now();
  end if;
  return new;
end;
$$;

drop trigger if exists meta_batida on public.demandas;
create trigger meta_batida
  before insert or update of apoios on public.demandas
  for each row execute function privado.anotar_meta();

-- demandas que já passaram de 50: usa a hora do 50º apoio
update public.demandas d set meta_em = x.quando
from (
  select demanda_id, quando from (
    select a.demanda_id, a.quando, row_number() over (partition by a.demanda_id order by a.quando) as n
    from privado.apoios a
  ) t where n = 50
) x
where d.id = x.demanda_id and d.meta_em is null;
update public.demandas set meta_em = criada_em where apoios >= 50 and meta_em is null;

-- ---------- C. Segurança: o público só lê ----------
-- (reforço: o supabase.sql já fazia isso; nada de gravar direto na tabela)
alter table public.demandas enable row level security;
revoke insert, update, delete, truncate on public.demandas from anon, authenticated;
grant select on public.demandas to anon, authenticated;

-- ---------- D. Função da equipe: muda a linha do tempo ----------
-- Só para quem entrou com e-mail e senha (Supabase Auth) E está em privado.moderadores.
-- Recebe só os campos que mudaram. Datas vazias são preenchidas com "agora"
-- quando a etapa avança (ex.: marcou "Enviada" sem data = hoje).
-- "2026-12-10" vira meio-dia desse dia no horário de Brasília (para a data não "voltar" um dia)
create or replace function privado.meio_dia(t text) returns timestamptz
language sql stable
as $$ select (left(t, 10)::date + time '12:00') at time zone 'America/Sao_Paulo' $$;

drop function if exists public.equipe_atualizar(uuid, jsonb);
create function public.equipe_atualizar(demanda_id uuid, mudancas jsonb)
returns public.demandas
language plpgsql security definer
set search_path = public, privado
as $$
declare
  r public.demandas;
  nova_sit text;
  data_ou_nula constant text := '^\d{4}-\d{2}-\d{2}';
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;

  select * into r from public.demandas d where d.id = equipe_atualizar.demanda_id;
  if r.id is null then raise exception 'nao_encontrada'; end if;
  nova_sit := coalesce(nullif(mudancas ->> 'situacao', ''), r.situacao);

  -- campos de texto: "" apaga
  if mudancas ? 'orgao'         then r.orgao         := nullif(btrim(mudancas ->> 'orgao'), ''); end if;
  if mudancas ? 'protocolo'     then r.protocolo     := nullif(btrim(mudancas ->> 'protocolo'), ''); end if;
  if mudancas ? 'resposta'      then r.resposta      := nullif(btrim(mudancas ->> 'resposta'), ''); end if;
  if mudancas ? 'situacao_nota' then r.situacao_nota := nullif(btrim(mudancas ->> 'situacao_nota'), ''); end if;

  -- datas: "AAAA-MM-DD" ou "" (apaga)
  if mudancas ? 'enviada_em'    then r.enviada_em    := case when mudancas ->> 'enviada_em'    ~ data_ou_nula then privado.meio_dia(mudancas ->> 'enviada_em') end; end if;
  if mudancas ? 'respondida_em' then r.respondida_em := case when mudancas ->> 'respondida_em' ~ data_ou_nula then privado.meio_dia(mudancas ->> 'respondida_em') end; end if;
  if mudancas ? 'resolvida_em'  then r.resolvida_em  := case when mudancas ->> 'resolvida_em'  ~ data_ou_nula then privado.meio_dia(mudancas ->> 'resolvida_em') end; end if;

  -- etapa avançou e a data ficou vazia: usa agora
  if nova_sit = 'encaminhada' and r.enviada_em is null then r.enviada_em := now(); end if;
  if nova_sit in ('respondida', 'andamento') and r.respondida_em is null then r.respondida_em := now(); end if;
  if nova_sit = 'resolvida' and r.resolvida_em is null then r.resolvida_em := now(); end if;

  update public.demandas d set
    situacao      = nova_sit,
    situacao_em   = case when nova_sit is distinct from d.situacao then now() else d.situacao_em end,
    situacao_nota = r.situacao_nota,
    orgao         = r.orgao,
    protocolo     = r.protocolo,
    enviada_em    = r.enviada_em,
    resposta      = r.resposta,
    respondida_em = r.respondida_em,
    resolvida_em  = r.resolvida_em
  where d.id = equipe_atualizar.demanda_id
  returning * into r;
  return r;
end;
$$;

-- refaz a lista da moderação para ela já trazer as colunas novas
drop function if exists public.mod_listar();
create function public.mod_listar()
returns setof public.demandas
language plpgsql stable security definer
set search_path = public, privado
as $$
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;
  return query select * from public.demandas order by oculta desc, denuncias desc, criada_em desc;
end;
$$;

revoke all on function public.equipe_atualizar(uuid, jsonb), public.mod_listar() from public, anon;
grant execute on function public.equipe_atualizar(uuid, jsonb), public.mod_listar() to authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;

-- Conferir:
--   select titulo, apoios, meta_em, situacao, protocolo, enviada_em from public.demandas order by apoios desc limit 20;
