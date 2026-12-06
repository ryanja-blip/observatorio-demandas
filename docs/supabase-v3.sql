-- =====================================================================
-- Observatório Demanda Jovem · atualização 3 do banco: URGÊNCIA AUTOMÁTICA
-- Rode DEPOIS do supabase-v2.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- Quem registra não escolhe mais a urgência. O banco calcula sozinho,
-- sempre do mesmo jeito para todo mundo:
--   1. o TEMA dá o ponto de partida (ex.: Saneamento começa em Alta);
--   2. PALAVRAS de risco no texto sobem a urgência
--      (ex.: "alagamento", "fio solto" → Urgente; "buraco", "escuro" → Alta);
--   3. APOIOS da vizinhança sobem mais: 10 apoios = +1 nível, 30 apoios = +2.
-- O motivo fica guardado em "urgencia_motivo" e aparece em cada demanda.
-- No fim, todas as demandas que já existem são recalculadas.
-- =====================================================================

-- ---------- Coluna nova: por que a demanda tem essa urgência ----------
alter table public.demandas add column if not exists urgencia_motivo text;

-- ---------- Ponto de partida de cada tema (1 Baixa · 2 Média · 3 Alta · 4 Urgente) ----------
create table if not exists privado.urgencia_tema (
  categoria text primary key,
  nome text not null,
  nivel int not null check (nivel between 1 and 4)
);
insert into privado.urgencia_tema (categoria, nome, nivel) values
  ('saneamento',  'Saneamento básico',       3),
  ('saude',       'Saúde',                   3),
  ('seguranca',   'Segurança',               3),
  ('moradia',     'Moradia',                 3),
  ('infra',       'Iluminação e vias',       2),
  ('mobilidade',  'Transporte e mobilidade', 2),
  ('ambiente',    'Meio ambiente',           2),
  ('educacao',    'Educação',                2),
  ('assistencia', 'Assistência social',      2),
  ('trabalho',    'Trabalho e renda',        1),
  ('cultura',     'Cultura',                 1),
  ('esporte',     'Esporte e lazer',         1),
  ('outros',      'Outros',                  1)
on conflict (categoria) do update set nome = excluded.nome, nivel = excluded.nivel;
-- Para mudar o peso de um tema:  update privado.urgencia_tema set nivel = 3 where categoria = 'educacao';

-- ---------- Palavras que sobem a urgência ----------
-- Sem acento e em minúsculas. Vale o começo da palavra ("alaga" pega alagou, alagamento).
-- Com espaço no fim, só a palavra inteira ("fome " não pega "fomento").
create table if not exists privado.urgencia_palavras (
  trecho text primary key,
  nivel int not null check (nivel between 2 and 4)
);
insert into privado.urgencia_palavras (trecho, nivel) values
  -- 4 = Urgente: risco à vida, à saúde ou à segurança
  ('enchente',4),('alagamento',4),('alagad',4),('alaga',4),('inunda',4),('desaba',4),('desabamento',4),
  ('deslizamento',4),('desliza',4),('barranco',4),('risco de vida',4),('risco de morte',4),
  ('fio solto',4),('fio desencapado',4),('fio caido',4),('fios soltos',4),('choque',4),('incendio',4),
  ('tiroteio',4),('bala perdida',4),('violencia',4),('assalt',4),('estupr',4),('abuso',4),('agress',4),
  ('esgoto a ceu aberto',4),('sem agua',4),('falta de agua',4),('falta d agua',4),('agua contaminada',4),
  ('dengue',4),('leptospirose',4),('escorpi',4),('atropel',4),('morte',4),('morreu',4),('morrer',4),
  ('ferid',4),('fome ',4),('desnutri',4),
  -- 3 = Alta: prejuízo sério no dia a dia
  ('buraco',3),('cratera',3),('escuro',3),('escura',3),('sem luz',3),('poste apagado',3),('postes apagados',3),
  ('sem iluminacao',3),('lixo acumulado',3),('entulho',3),('esgoto',3),('mau cheiro',3),('rato ',3),('ratos',3),
  ('sem medico',3),('sem remedio',3),('sem vaga',3),('transborda',3),('rachadura',3),('infiltra',3),
  ('perigo',3),('insegur',3),('medo ',3),('acidente',3),('sem onibus',3),('fechad',3)
on conflict (trecho) do update set nivel = excluded.nivel;
-- Para incluir uma palavra:  insert into privado.urgencia_palavras values ('vazamento', 3);

-- ---------- O cálculo ----------
create or replace function privado.calcular_urgencia(
  p_categoria text, p_titulo text, p_descricao text, p_referencia text, p_apoios int,
  out nivel int, out motivo text)
language plpgsql stable
set search_path = privado, public
as $$
declare
  texto text := privado.sem_acento(concat_ws(' ', p_titulo, p_descricao, p_referencia));
  tema_nome text;
  tema_nivel int;
  palavra text;
  palavra_nivel int;
  extra int := 0;
  nomes constant text[] := array['Baixa', 'Média', 'Alta', 'Urgente'];
begin
  texto := ' ' || regexp_replace(texto, '[^a-z0-9]+', ' ', 'g') || ' ';   -- "d'água" vira "d agua"

  select t.nome, t.nivel into tema_nome, tema_nivel from privado.urgencia_tema t where t.categoria = p_categoria;
  nivel := coalesce(tema_nivel, 1);
  motivo := 'Tema ' || coalesce(tema_nome, 'Outros') || ': começa em ' || nomes[nivel];

  -- a palavra de maior peso que aparece no texto
  select p.trecho, p.nivel into palavra, palavra_nivel
    from privado.urgencia_palavras p
   where texto like ('% ' || p.trecho || '%')
   order by p.nivel desc, length(p.trecho) desc
   limit 1;
  if palavra_nivel > nivel then
    nivel := palavra_nivel;
    motivo := motivo || '. O texto fala em "' || btrim(palavra) || '": sobe para ' || nomes[nivel];
  end if;

  -- apoio da vizinhança
  if coalesce(p_apoios, 0) >= 30 then extra := 2;
  elsif coalesce(p_apoios, 0) >= 10 then extra := 1;
  end if;
  if extra > 0 and nivel < 4 then
    nivel := least(4, nivel + extra);
    motivo := motivo || '. ' || p_apoios || ' apoios: sobe para ' || nomes[nivel];
  end if;

  motivo := motivo || '.';
end;
$$;

-- ---------- Recalcula sozinho ao registrar, editar o texto ou mudar os apoios ----------
create or replace function privado.aplicar_urgencia() returns trigger
language plpgsql
set search_path = privado, public
as $$
declare r record;
begin
  select * into r from privado.calcular_urgencia(new.categoria, new.titulo, new.descricao, new.referencia, new.apoios);
  new.urgencia := r.nivel;
  new.urgencia_motivo := r.motivo;
  return new;
end;
$$;

drop trigger if exists urgencia_automatica on public.demandas;
create trigger urgencia_automatica
  before insert or update of categoria, titulo, descricao, referencia, apoios on public.demandas
  for each row execute function privado.aplicar_urgencia();

revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------- Recalcula as demandas que já existem ----------
update public.demandas set apoios = apoios;

-- Conferir o resultado:
--   select titulo, urgencia, urgencia_motivo from public.demandas order by criada_em desc;
