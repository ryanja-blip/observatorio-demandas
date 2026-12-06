-- =====================================================================
-- Observatório Demanda Jovem · atualização 2 do banco
-- Rode DEPOIS do supabase.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- O que muda:
--  A. O filtro de palavrões e dados pessoais passa a rodar também DENTRO
--     do banco. Quem tentar pular o site e gravar direto é barrado igual.
--  A. Botão "Denunciar": com 3 denúncias de aparelhos diferentes, a demanda
--     some do site até alguém revisar. Se você revisar e devolver
--     (oculta = false, protegida = true), ela não some mais por denúncia.
--  B. Freio contra robôs mais apertado:
--     - por aparelho: 3 a cada 10 minutos e 10 por dia;
--     - no site todo: 60 demandas por hora;
--     - denúncias: 20 por dia por aparelho.
-- =====================================================================

-- ---------- Colunas novas ----------
alter table public.demandas add column if not exists denuncias int not null default 0;
alter table public.demandas add column if not exists protegida boolean not null default false;

-- ---------- Lista de palavras bloqueadas (sem acento, letras repetidas viram uma) ----------
create table if not exists privado.palavras (palavra text primary key);
insert into privado.palavras (palavra) values
  ('pora'),('caralho'),('krl'),('crl'),('merda'),('bosta'),('foda'),('fodase'),('foder'),('fodido'),('fodida'),('fudido'),('fudida'),
  ('puta'),('puto'),('putaria'),('pqp'),('fdp'),('filho da puta'),('filha da puta'),('vsf'),('vai se foder'),('vai tomar no cu'),
  ('tnc'),('vtnc'),('cu'),('cuzao'),('buceta'),('piroca'),('pau no cu'),('arombado'),('arombada'),
  ('vagabundo'),('vagabunda'),('desgracado'),('desgracada'),('otario'),('otaria'),('idiota'),('imbecil'),('babaca'),
  ('retardado'),('retardada'),('corno'),('piranha'),('viado'),('veado'),('bicha'),('sapatao'),('escroto'),('escrota'),
  ('lixo humano'),('cretino'),('cretina'),('canalha'),('safado'),('safada'),('vadia'),
  ('mongol'),('debiloide'),('traveco'),('punheta'),('xota'),('xoxota'),('cacete')
on conflict do nothing;
-- Para bloquear mais uma palavra:  insert into privado.palavras values ('palavra');

-- ---------- Filtro ----------
-- texto em minúsculas e sem acento
create or replace function privado.sem_acento(t text) returns text
language sql immutable as $$
  select translate(lower(coalesce(t, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
$$;

-- igual ao site: troca números que imitam letras (p0rr4 → pora) e junta letras repetidas
create or replace function privado.normalizar(t text) returns text
language plpgsql immutable as $$
declare
  s text := translate(privado.sem_acento(t), '0134578@$', 'oieastbas');
  antes text;
begin
  loop  -- "porrrra" → "pora" (junta pares até não sobrar letra dobrada)
    antes := s;
    s := regexp_replace(s, '([a-z])\1', '\1', 'g');
    exit when s = antes;
  end loop;
  return s;
end;
$$;

-- devolve o motivo do bloqueio, ou null se o texto está ok
create or replace function privado.motivo_bloqueio(d jsonb) returns text
language plpgsql stable
set search_path = privado, public
as $$
declare
  bruto text := concat_ws(' ', d->>'titulo', d->>'descricao', d->>'referencia', d->>'sugestao');
  limpo text := privado.sem_acento(bruto);
  norm  text := privado.normalizar(bruto);
begin
  if exists (
    select 1 from privado.palavras p
    where norm ~ ('(^|[^a-z])' || replace(p.palavra, ' ', '[^a-z]+') || '($|[^a-z])')
  ) then
    return 'palavrao';
  end if;
  if limpo ~ '[a-z0-9._+-]+@[a-z0-9-]+\.[a-z.]+'                                   -- e-mail
     or limpo ~ '(^|[^0-9])9?[0-9]{4}[[:space:].-]?[0-9]{4}($|[^0-9])'                -- telefone
     or limpo ~ '(^|[^0-9])[0-9]{3}\.?[0-9]{3}\.?[0-9]{3}[-.[:space:]]?[0-9]{2}($|[^0-9])' -- CPF
     or limpo ~ '(^|[[:space:]])@[a-z0-9_.]{3,}'                                       -- @perfil
     or limpo ~ '(meu nome e|me chamo|meu zap|meu whats|meu insta|meu telefone|meu celular|meu numero|meu cpf|me liga|chama no)'
  then
    return 'dado_pessoal';
  end if;
  if bruto ~ '(.)\1\1\1\1\1' then   -- 6 caracteres iguais seguidos
    return 'repetido';
  end if;
  return null;
end;
$$;

-- ---------- registrar (agora com filtro e limites novos) ----------
create or replace function public.registrar(d jsonb, aparelho text)
returns public.demandas
language plpgsql security definer
set search_path = public, privado
as $$
declare
  nova public.demandas;
  motivo text;
begin
  if aparelho is null or aparelho !~ '^[A-Za-z0-9-]{16,64}$' then
    raise exception 'aparelho_invalido';
  end if;
  if (select count(*) from privado.envios e where e.aparelho = registrar.aparelho and e.quando > now() - interval '10 minutes') >= 3 then
    raise exception 'limite_aparelho';
  end if;
  if (select count(*) from privado.envios e where e.aparelho = registrar.aparelho and e.quando > now() - interval '1 day') >= 10 then
    raise exception 'limite_dia';
  end if;
  if (select count(*) from privado.envios e where e.quando > now() - interval '1 hour') >= 60 then
    raise exception 'limite_geral';
  end if;

  motivo := privado.motivo_bloqueio(d);
  if motivo is not null then
    raise exception '%', motivo;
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

-- ---------- Denunciar ----------
create table if not exists privado.denuncias (
  demanda_id uuid not null references public.demandas (id) on delete cascade,
  aparelho text not null,
  quando timestamptz not null default now(),
  primary key (demanda_id, aparelho)
);

drop function if exists public.denunciar(uuid, text);
create function public.denunciar(demanda_id uuid, aparelho text)
returns boolean   -- true = a demanda saiu do ar
language plpgsql security definer
set search_path = public, privado
as $$
declare escondida boolean := false;
begin
  if aparelho is null or aparelho !~ '^[A-Za-z0-9-]{16,64}$' then
    raise exception 'aparelho_invalido';
  end if;
  if (select count(*) from privado.denuncias x where x.aparelho = denunciar.aparelho and x.quando > now() - interval '1 day') >= 20 then
    raise exception 'limite_denuncias';
  end if;
  insert into privado.denuncias (demanda_id, aparelho) values (denunciar.demanda_id, denunciar.aparelho)
  on conflict do nothing;
  if found then
    update public.demandas
       set denuncias = denuncias + 1,
           oculta = oculta or (not protegida and denuncias + 1 >= 3)
     where id = denunciar.demanda_id
     returning oculta into escondida;
  end if;
  return coalesce(escondida, false);
end;
$$;

revoke all on function public.registrar(jsonb, text), public.denunciar(uuid, text) from public;
grant execute on function public.registrar(jsonb, text), public.denunciar(uuid, text) to anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------- Moderação (rode à mão quando precisar) ----------
-- Ver o que está escondido por denúncia:
--   select id, titulo, denuncias, criada_em from public.demandas where oculta order by criada_em desc;
-- Devolver uma demanda que foi escondida sem motivo (e protegê-la de novas denúncias):
--   update public.demandas set oculta = false, protegida = true where id = 'COLE-O-ID-AQUI';
