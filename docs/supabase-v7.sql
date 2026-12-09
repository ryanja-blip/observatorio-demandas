-- =====================================================================
-- Observatório Demanda Jovem · atualização 7 do banco:
-- DENÚNCIA COM MOTIVO + REVISÃO NA MODERAÇÃO + PROTEÇÃO CONTRA ROBÔS
-- Rode DEPOIS do supabase-v6.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- O que muda:
--  A. A denúncia passa a ter motivo (ofensa, dado pessoal, propaganda ou
--     política partidária, repetida, outro) e um comentário opcional.
--     Só a moderação lê. O público só consegue ENVIAR, pela função
--     denunciar; ninguém lê a tabela de denúncias com a chave pública.
--  B. Limites contra abuso (já valiam e continuam):
--       - 1 denúncia por demanda em cada aparelho;
--       - no máximo 20 denúncias por dia em cada aparelho.
--  C. Esconder sozinha: com N denúncias de aparelhos diferentes a demanda
--     sai do ar até a moderação revisar. N começa em 3 e dá para mudar no
--     moderar.html (0 = nunca esconde sozinha; só a moderação esconde).
--  D. Moderação (moderar.html) vê os motivos e comentários e decide:
--       "Manter no ar" (zera as denúncias e protege a demanda) ou
--       "Esconder".
--  E. Proteção contra robôs (Cloudflare Turnstile): fica DESLIGADA até você
--     terminar o passo a passo em docs/PROTECAO_ROBOS.md. Quando ligar,
--     registrar demanda e denunciar só funcionam pela função "protecao"
--     (que confere o Turnstile), e não mais direto com a chave pública.
-- =====================================================================

-- ---------- Ajustes que a moderação pode mudar ----------
create table if not exists privado.ajustes (chave text primary key, valor text not null);
insert into privado.ajustes (chave, valor) values
  ('denuncias_para_esconder', '3'),   -- 0 = nunca esconde sozinha
  ('exigir_verificacao', 'nao')       -- 'sim' só depois de ligar o Turnstile (docs/PROTECAO_ROBOS.md)
on conflict (chave) do nothing;
alter table privado.ajustes enable row level security;

create or replace function privado.ajuste(k text) returns text
language sql stable
set search_path = privado
as $$ select valor from privado.ajustes where chave = k $$;

-- ---------- A. Denúncia com motivo ----------
alter table privado.denuncias add column if not exists motivo   text not null default 'outro';
alter table privado.denuncias add column if not exists detalhe  text;
alter table privado.denuncias add column if not exists revisada boolean not null default false;
alter table privado.denuncias drop constraint if exists denuncia_valida;
alter table privado.denuncias add constraint denuncia_valida
  check (motivo in ('ofensa', 'dado_pessoal', 'propaganda', 'duplicada', 'outro') and char_length(coalesce(detalhe, '')) <= 300);
alter table privado.denuncias enable row level security;   -- sem nenhuma regra: ninguém lê nem grava direto

drop function if exists public.denunciar(uuid, text, text, text);
create function public.denunciar(demanda_id uuid, aparelho text, motivo text, detalhe text)
returns boolean   -- true = a demanda saiu do ar
language plpgsql security definer
set search_path = public, privado
as $$
declare
  escondida boolean := false;
  limite int := coalesce(nullif(privado.ajuste('denuncias_para_esconder'), '')::int, 3);
  texto text := nullif(left(btrim(coalesce(denunciar.detalhe, '')), 300), '');
begin
  if denunciar.aparelho is null or denunciar.aparelho !~ '^[A-Za-z0-9-]{16,64}$' then
    raise exception 'aparelho_invalido';
  end if;
  if denunciar.motivo is null or denunciar.motivo not in ('ofensa', 'dado_pessoal', 'propaganda', 'duplicada', 'outro') then
    raise exception 'motivo_invalido';
  end if;
  if (select count(*) from privado.denuncias x where x.aparelho = denunciar.aparelho and x.quando > now() - interval '1 day') >= 20 then
    raise exception 'limite_denuncias';
  end if;
  if not exists (select 1 from public.demandas d where d.id = denunciar.demanda_id) then
    raise exception 'nao_encontrada';
  end if;

  insert into privado.denuncias (demanda_id, aparelho, motivo, detalhe)
  values (denunciar.demanda_id, denunciar.aparelho, denunciar.motivo, texto)
  on conflict do nothing;   -- mesmo aparelho denunciando de novo: não conta duas vezes

  if found then
    update public.demandas d
       set denuncias = d.denuncias + 1,
           oculta = d.oculta or (not d.protegida and limite > 0 and d.denuncias + 1 >= limite)
     where d.id = denunciar.demanda_id
     returning d.oculta into escondida;
  end if;
  return coalesce(escondida, false);
end;
$$;

-- a versão antiga (sem motivo) continua funcionando para quem está com o site antigo aberto
create or replace function public.denunciar(demanda_id uuid, aparelho text)
returns boolean
language sql security definer
set search_path = public, privado
as $$ select public.denunciar(demanda_id, aparelho, 'outro', null) $$;

revoke all on function public.denunciar(uuid, text, text, text), public.denunciar(uuid, text) from public;
grant execute on function public.denunciar(uuid, text, text, text), public.denunciar(uuid, text) to anon, authenticated;

-- ---------- D. Moderação: ver e revisar denúncias ----------
drop function if exists public.mod_denuncias();
create function public.mod_denuncias()
returns table (demanda_id uuid, motivo text, detalhe text, quando timestamptz)
language plpgsql stable security definer
set search_path = public, privado
as $$
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;
  return query select x.demanda_id, x.motivo, x.detalhe, x.quando
                 from privado.denuncias x where not x.revisada order by x.quando desc limit 2000;
end;
$$;

-- manter = true: volta ao ar, zera as denúncias e protege; manter = false: esconde
drop function if exists public.mod_revisar_denuncias(uuid, boolean);
create function public.mod_revisar_denuncias(demanda_id uuid, manter boolean)
returns public.demandas
language plpgsql security definer
set search_path = public, privado
as $$
declare r public.demandas;
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;
  update privado.denuncias x set revisada = true where x.demanda_id = mod_revisar_denuncias.demanda_id;
  update public.demandas d set
    oculta    = not manter,
    protegida = case when manter then true else d.protegida end,
    denuncias = case when manter then 0 else d.denuncias end
  where d.id = mod_revisar_denuncias.demanda_id
  returning * into r;
  if r.id is null then raise exception 'nao_encontrada'; end if;
  return r;
end;
$$;

-- ler e mudar o número de denúncias que esconde sozinha
drop function if exists public.mod_ajustes(text, text);
create function public.mod_ajustes(chave text default null, valor text default null)
returns jsonb
language plpgsql security definer
set search_path = public, privado
as $$
begin
  if not privado.eh_moderador() then raise exception 'sem_permissao'; end if;
  if mod_ajustes.chave is not null then
    if mod_ajustes.chave <> 'denuncias_para_esconder' or mod_ajustes.valor !~ '^[0-9]{1,2}$' then
      raise exception 'ajuste_invalido';
    end if;
    update privado.ajustes a set valor = mod_ajustes.valor where a.chave = mod_ajustes.chave;
  end if;
  return (select jsonb_object_agg(a.chave, a.valor) from privado.ajustes a);
end;
$$;

revoke all on function public.mod_denuncias(), public.mod_revisar_denuncias(uuid, boolean), public.mod_ajustes(text, text) from public, anon;
grant execute on function public.mod_denuncias(), public.mod_revisar_denuncias(uuid, boolean), public.mod_ajustes(text, text) to authenticated;

-- ---------- E. Proteção contra robôs (desligada até você ligar) ----------
-- Quando privado.ajustes.exigir_verificacao = 'sim', pedidos que chegam
-- direto da internet (com a chave pública: papel anon/authenticated) não
-- conseguem mais criar demanda nem denúncia. Só a função "protecao"
-- consegue, depois de conferir o Turnstile. O SQL Editor continua livre.
create or replace function privado.exige_verificacao() returns trigger
language plpgsql
set search_path = privado, public
as $$
declare
  claims text := nullif(current_setting('request.jwt.claims', true), '');
  papel text := coalesce(claims::jsonb ->> 'role', nullif(current_setting('request.jwt.claim.role', true), ''), '');
begin
  if coalesce(privado.ajuste('exigir_verificacao'), 'nao') = 'sim' and papel in ('anon', 'authenticated') then
    raise exception 'verificacao_humana';
  end if;
  return new;
end;
$$;
drop trigger if exists exige_verificacao on public.demandas;
create trigger exige_verificacao before insert on public.demandas
  for each row execute function privado.exige_verificacao();
drop trigger if exists exige_verificacao on privado.denuncias;
create trigger exige_verificacao before insert on privado.denuncias
  for each row execute function privado.exige_verificacao();

revoke all on all functions in schema privado from public, anon, authenticated;
revoke all on all tables in schema privado from public, anon, authenticated;

-- ---------- Conferir / mudar à mão ----------
--   select * from privado.ajustes;
--   update privado.ajustes set valor = '5' where chave = 'denuncias_para_esconder';
--   Ligar a proteção (SÓ depois do passo a passo do Turnstile):
--   update privado.ajustes set valor = 'sim' where chave = 'exigir_verificacao';
--   Desligar se der problema:
--   update privado.ajustes set valor = 'nao' where chave = 'exigir_verificacao';
