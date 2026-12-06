-- =====================================================================
-- Observatório Demanda Jovem · banco de dados no Supabase
-- Como usar: no painel do Supabase, abra "SQL Editor", clique em
-- "New query", cole TODO este arquivo e clique em "Run".
-- Pode rodar de novo sem problema: ele refaz as funções e regras.
--
-- O que este arquivo garante:
--  * Qualquer pessoa LÊ as demandas (menos as ocultadas pela moderação).
--  * Ninguém altera nem apaga demanda pelo site. Registrar e apoiar só
--    acontece pelas funções abaixo, que conferem tudo antes de gravar.
--  * Limite de envios: 3 a cada 10 minutos por aparelho e 30 por minuto
--    no site todo (freio contra robôs).
--  * Um apoio por aparelho em cada demanda.
--  * Nenhum dado pessoal: o "aparelho" é um código aleatório criado pelo
--    navegador, sem nome, e-mail, telefone ou IP. Ele fica numa área
--    privada que o site não consegue ler.
-- =====================================================================

-- ---------- 1. Tabela pública das demandas ----------
create table if not exists public.demandas (
  id uuid primary key default gen_random_uuid(),
  mun text not null check (mun ~ '^[0-9]{7}$'),
  bairro text not null check (bairro ~ '^[a-z][a-z0-9]{1,24}$'),
  categoria text not null check (categoria ~ '^[a-z_]{2,20}$'),
  urgencia int not null check (urgencia between 1 and 4),
  titulo text not null check (char_length(titulo) between 5 and 80),
  descricao text check (char_length(descricao) <= 2000),
  desde text check (char_length(desde) <= 40),
  afetados text check (char_length(afetados) <= 200),
  referencia text check (char_length(referencia) <= 120),
  sugestao text check (char_length(sugestao) <= 500),
  perfil text check (char_length(perfil) <= 40),
  apoios int not null default 0 check (apoios >= 0),
  criada_em timestamptz not null default now(),
  exemplo boolean not null default false,
  oculta boolean not null default false   -- moderação: true esconde do site
);

-- filtro mínimo também no banco: sem links nem e-mails
alter table public.demandas drop constraint if exists sem_links;
alter table public.demandas add constraint sem_links check (
  coalesce(titulo,'') || ' ' || coalesce(descricao,'') || ' ' || coalesce(sugestao,'') || ' ' || coalesce(referencia,'')
  !~* '(https?://|www\.|[[:alnum:]._-]+@[[:alnum:]-]+\.)'
);

create index if not exists demandas_criada_em on public.demandas (criada_em desc);

-- ---------- 2. Regras de acesso (RLS) ----------
alter table public.demandas enable row level security;

drop policy if exists "ler" on public.demandas;
drop policy if exists "registrar" on public.demandas;
create policy "ler" on public.demandas for select using (not oculta);

-- o site só lê a tabela; gravar é só pelas funções
revoke insert, update, delete, truncate on public.demandas from anon, authenticated;
grant select on public.demandas to anon, authenticated;

-- ---------- 3. Área privada (o site não enxerga) ----------
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.envios (
  aparelho text not null,
  quando timestamptz not null default now()
);
create index if not exists envios_quando on privado.envios (quando);

create table if not exists privado.apoios (
  demanda_id uuid not null references public.demandas (id) on delete cascade,
  aparelho text not null,
  quando timestamptz not null default now(),
  primary key (demanda_id, aparelho)
);

-- ---------- 4. Função: registrar uma demanda ----------
drop function if exists public.registrar(jsonb, text);
create function public.registrar(d jsonb, aparelho text)
returns public.demandas
language plpgsql security definer
set search_path = public, privado
as $$
declare
  nova public.demandas;
begin
  if aparelho is null or aparelho !~ '^[A-Za-z0-9-]{16,64}$' then
    raise exception 'aparelho_invalido';
  end if;
  if (select count(*) from privado.envios e where e.aparelho = registrar.aparelho and e.quando > now() - interval '10 minutes') >= 3 then
    raise exception 'limite_aparelho';
  end if;
  if (select count(*) from privado.envios e where e.quando > now() - interval '1 minute') >= 30 then
    raise exception 'limite_geral';
  end if;

  insert into public.demandas (mun, bairro, categoria, urgencia, titulo, descricao, desde, afetados, referencia, sugestao, perfil)
  values (
    d->>'mun', d->>'bairro', d->>'categoria', (d->>'urgencia')::int,
    btrim(d->>'titulo'), nullif(btrim(d->>'descricao'), ''), nullif(d->>'desde', ''), nullif(d->>'afetados', ''),
    nullif(btrim(d->>'referencia'), ''), nullif(btrim(d->>'sugestao'), ''), nullif(d->>'perfil', '')
  )
  returning * into nova;

  insert into privado.envios (aparelho) values (registrar.aparelho);
  delete from privado.envios where quando < now() - interval '1 day';  -- não guarda histórico
  return nova;
end;
$$;

-- ---------- 5. Funções: apoiar e tirar apoio ----------
drop function if exists public.apoiar(uuid);
drop function if exists public.desapoiar(uuid);
drop function if exists public.apoiar(uuid, text);
drop function if exists public.desapoiar(uuid, text);

create function public.apoiar(demanda_id uuid, aparelho text)
returns int
language plpgsql security definer
set search_path = public, privado
as $$
declare total int;
begin
  if aparelho is null or aparelho !~ '^[A-Za-z0-9-]{16,64}$' then
    raise exception 'aparelho_invalido';
  end if;
  if not exists (select 1 from public.demandas x where x.id = apoiar.demanda_id and not x.oculta) then
    raise exception 'nao_encontrada';
  end if;
  insert into privado.apoios (demanda_id, aparelho) values (apoiar.demanda_id, apoiar.aparelho)
  on conflict do nothing;
  if found then
    update public.demandas set apoios = apoios + 1 where id = apoiar.demanda_id returning apoios into total;
  else
    select apoios into total from public.demandas where id = apoiar.demanda_id;
  end if;
  return total;
end;
$$;

create function public.desapoiar(demanda_id uuid, aparelho text)
returns int
language plpgsql security definer
set search_path = public, privado
as $$
declare total int;
begin
  delete from privado.apoios a where a.demanda_id = desapoiar.demanda_id and a.aparelho = desapoiar.aparelho;
  if found then
    update public.demandas set apoios = greatest(apoios - 1, 0) where id = desapoiar.demanda_id returning apoios into total;
  else
    select apoios into total from public.demandas where id = desapoiar.demanda_id;
  end if;
  return total;
end;
$$;

-- só estas três funções ficam abertas para o site
revoke all on function public.registrar(jsonb, text), public.apoiar(uuid, text), public.desapoiar(uuid, text) from public;
grant execute on function public.registrar(jsonb, text), public.apoiar(uuid, text), public.desapoiar(uuid, text) to anon, authenticated;

-- ---------- Moderação (rode à mão quando precisar) ----------
-- Esconder uma demanda:   update public.demandas set oculta = true where id = 'COLE-O-ID-AQUI';
-- Ver as mais recentes:   select id, criada_em, titulo from public.demandas order by criada_em desc limit 50;
