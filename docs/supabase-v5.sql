-- =====================================================================
-- Observatório Demanda Jovem · atualização 5 do banco:
-- SITUAÇÃO DAS DEMANDAS + PAINEL DE MODERAÇÃO
-- Rode DEPOIS do supabase-v4.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- O que muda:
--  A. Cada demanda ganha uma "situação": aberta, encaminhada, em andamento
--     ou resolvida, com uma nota curta (ex.: "Prefeitura respondeu em 10/12").
--  B. Painel de moderação (moderar.html): só quem estiver na lista
--     privado.moderadores consegue ver denúncias, esconder/devolver demandas,
--     corrigir o tema e mudar a situação. O login usa o Supabase Auth.
--     Ninguém mais consegue fazer isso, nem com a chave pública.
-- =====================================================================

-- ---------- A. Situação ----------
alter table public.demandas add column if not exists situacao text not null default 'aberta';
alter table public.demandas add column if not exists situacao_nota text;
alter table public.demandas add column if not exists situacao_em timestamptz;
alter table public.demandas drop constraint if exists situacao_valida;
alter table public.demandas add constraint situacao_valida
  check (situacao in ('aberta', 'encaminhada', 'andamento', 'resolvida') and char_length(coalesce(situacao_nota, '')) <= 300);

-- ---------- B. Quem pode moderar ----------
create table if not exists privado.moderadores (email text primary key);
-- >>> TROQUE pelo e-mail que você vai usar no login e rode esta linha <<<
-- insert into privado.moderadores values ('seu-email@exemplo.com') on conflict do nothing;

create or replace function privado.eh_moderador() returns boolean
language sql stable security definer
set search_path = privado, public
as $$
  select exists (select 1 from privado.moderadores m where m.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- lista tudo, inclusive o que está escondido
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

-- muda situação, nota, tema, escondida e protegida (só os campos enviados)
drop function if exists public.mod_atualizar(uuid, jsonb);
create function public.mod_atualizar(demanda_id uuid, mudancas jsonb)
returns public.demandas
language plpgsql security definer
set search_path = public, privado
as $$
declare r public.demandas;
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;
  update public.demandas d set
    situacao      = coalesce(mudancas ->> 'situacao', d.situacao),
    situacao_nota = case when mudancas ? 'situacao_nota' then nullif(btrim(mudancas ->> 'situacao_nota'), '') else d.situacao_nota end,
    situacao_em   = case when mudancas ->> 'situacao' is distinct from d.situacao and mudancas ? 'situacao' then now() else d.situacao_em end,
    categoria     = coalesce(mudancas ->> 'categoria', d.categoria),
    oculta        = coalesce((mudancas ->> 'oculta')::boolean, d.oculta),
    protegida     = coalesce((mudancas ->> 'protegida')::boolean, d.protegida)
  where d.id = mod_atualizar.demanda_id
  returning * into r;
  if r.id is null then raise exception 'nao_encontrada'; end if;
  return r;
end;
$$;

revoke all on function public.mod_listar(), public.mod_atualizar(uuid, jsonb) from public, anon;
grant execute on function public.mod_listar(), public.mod_atualizar(uuid, jsonb) to authenticated;
revoke all on function privado.eh_moderador() from public, anon, authenticated;

-- Conferir:  select * from privado.moderadores;
