-- =====================================================================
-- Observatório Demanda Jovem · atualização 4 do banco: URGÊNCIA POR PONTOS
-- Rode DEPOIS do supabase-v3.sql (no SQL Editor: New query, cole tudo, Run).
-- Pode rodar de novo sem problema.
--
-- A urgência agora soma pontos, olhando vários sinais ao mesmo tempo:
--   • o TEMA (Saneamento, Saúde, Segurança e Moradia pesam mais);
--   • o que o TEXTO descreve, por grupos: risco à vida, risco à saúde,
--     insegurança, problema de estrutura, frequência, gravidade;
--   • QUEM é atingido (crianças, idosos, pessoas com deficiência, o bairro todo);
--   • HÁ QUANTO TEMPO acontece;
--   • sinais de que NÃO é urgente ("já foi resolvido", "sem pressa") descontam;
--   • APOIOS da vizinhança somam.
-- Cada grupo conta uma vez só, para ninguém subir a nota repetindo palavras.
-- Pontos → urgência:  0-3 Baixa · 4-7 Média · 8-10 Alta · 11+ Urgente.
-- Risco à vida garante no mínimo Alta.
-- No fim, todas as demandas são recalculadas.
-- =====================================================================

-- ---------- Peso de cada tema em pontos ----------
alter table privado.urgencia_tema add column if not exists pontos int;
update privado.urgencia_tema set pontos = case nivel when 3 then 6 when 2 then 4 else 2 end where pontos is null;
-- Para mudar o peso de um tema:  update privado.urgencia_tema set pontos = 6 where categoria = 'educacao';

-- ---------- Grupos de sinais ----------
create table if not exists privado.urgencia_grupos (
  grupo text primary key,
  pontos int not null,
  explicacao text not null
);
insert into privado.urgencia_grupos (grupo, pontos, explicacao) values
  ('risco',       8, 'O texto descreve risco à vida ou à integridade das pessoas'),
  ('saude',       5, 'O texto descreve risco à saúde'),
  ('inseguranca', 3, 'O texto fala de insegurança ou falta de luz'),
  ('estrutura',   2, 'O texto descreve um problema na estrutura ou no serviço'),
  ('frequencia',  1, 'Acontece com frequência'),
  ('intensidade', 1, 'O texto descreve o problema como grave'),
  ('vulneraveis', 2, 'Atinge crianças, idosos, gestantes ou pessoas com deficiência'),
  ('alcance',     2, 'Atinge muita gente ou o bairro todo'),
  ('atenuante',  -3, 'O texto indica que já foi resolvido ou que não tem pressa')
on conflict (grupo) do update set pontos = excluded.pontos, explicacao = excluded.explicacao;

-- ---------- Palavras de cada grupo ----------
-- Sem acento e em minúsculas. Vale o começo da palavra ("alaga" pega alagou, alagamento).
-- Com espaço no fim, só a palavra inteira ("fome " não pega "fomento").
create table if not exists privado.urgencia_sinais (
  trecho text primary key,
  grupo text not null references privado.urgencia_grupos (grupo)
);
insert into privado.urgencia_sinais (trecho, grupo) values
  -- risco à vida
  ('enchente','risco'),('alaga','risco'),('inunda','risco'),('desaba','risco'),('deslizamento','risco'),
  ('desliza','risco'),('barranco','risco'),('encosta','risco'),('risco de vida','risco'),('risco de morte','risco'),
  ('fio solto','risco'),('fios soltos','risco'),('fio desencapado','risco'),('fio caido','risco'),('fios caidos','risco'),
  ('choque eletrico','risco'),('levou choque','risco'),('incendio','risco'),('pegou fogo','risco'),
  ('tiroteio','risco'),('bala perdida','risco'),('estupr','risco'),('abuso','risco'),('agress','risco'),
  ('atropel','risco'),('morte','risco'),('morreu','risco'),('morrer','risco'),('ferid','risco'),
  ('afoga','risco'),('arvore caindo','risco'),('prestes a cair','risco'),('vai cair','risco'),
  ('fome ','risco'),('desnutri','risco'),
  -- risco à saúde
  ('esgoto','saude'),('escoto','saude'),('ceu aberto','saude'),('cheiro','saude'),('agua contaminada','saude'),('sem agua','saude'),('falta de agua','saude'),
  ('falta d agua','saude'),('dengue','saude'),('leptospirose','saude'),('rato ','saude'),('ratos','saude'),
  ('barata','saude'),('escorpi','saude'),('mosquito','saude'),('lixo acumulado','saude'),('lixao','saude'),
  ('mau cheiro','saude'),('fedor','saude'),('sem medico','saude'),('falta medico','saude'),
  ('sem remedio','saude'),('falta remedio','saude'),('sem atendimento','saude'),('doenca','saude'),('doente','saude'),
  -- insegurança
  ('escuro','inseguranca'),('escura','inseguranca'),('sem luz','inseguranca'),('poste apagado','inseguranca'),
  ('postes apagados','inseguranca'),('sem iluminacao','inseguranca'),('assalt','inseguranca'),('roubo','inseguranca'),
  ('furto','inseguranca'),('insegur','inseguranca'),('medo ','inseguranca'),('perigo','inseguranca'),
  ('violencia','inseguranca'),('mal iluminad','inseguranca'),('pouca iluminacao','inseguranca'),('policia','inseguranca'),
  ('policiamento','inseguranca'),('criminos','inseguranca'),('crime','inseguranca'),('trafico','inseguranca'),('assedi','inseguranca'),
  -- estrutura ou serviço
  ('buraco','estrutura'),('cratera','estrutura'),('rachadura','estrutura'),('infiltra','estrutura'),
  ('goteira','estrutura'),('entulho','estrutura'),('transborda','estrutura'),('acidente','estrutura'),
  ('sem onibus','estrutura'),('lotad','estrutura'),('atrasad','estrutura'),('fechad','estrutura'),
  ('sem vaga','estrutura'),('falta vaga','estrutura'),('quebrad','estrutura'),('abandonad','estrutura'),
  ('sem professor','estrutura'),('destruid','estrutura'),('lixo','estrutura'),('falta professor','estrutura'),('sem calcada','estrutura'),
  -- frequência
  ('todo dia','frequencia'),('todos os dias','frequencia'),('toda vez','frequencia'),('toda noite','frequencia'),
  ('toda semana','frequencia'),('sempre','frequencia'),('constante','frequencia'),('direto ','frequencia'),
  -- intensidade
  ('muito ','intensidade'),('muita ','intensidade'),('grave','intensidade'),('serio','intensidade'),
  ('pessimo','intensidade'),('horrivel','intensidade'),('completamente','intensidade'),('totalmente','intensidade'),
  -- pessoas mais vulneráveis
  ('crianca','vulneraveis'),('criancas','vulneraveis'),('bebe','vulneraveis'),('idoso','vulneraveis'),
  ('idosa','vulneraveis'),('gestante','vulneraveis'),('gravida','vulneraveis'),('deficien','vulneraveis'),
  ('cadeirante','vulneraveis'),('escola','vulneraveis'),('creche','vulneraveis'),('alunos','vulneraveis'),
  -- alcance
  ('todo o bairro','alcance'),('bairro todo','alcance'),('bairro inteiro','alcance'),('toda a rua','alcance'),
  ('rua toda','alcance'),('todos os moradores','alcance'),('muita gente','alcance'),('muitas pessoas','alcance'),
  ('varias familias','alcance'),('centenas','alcance'),
  -- não é urgente
  ('ja foi resolvid','atenuante'),('ja resolv','atenuante'),('ja consert','atenuante'),('ja arrum','atenuante'),
  ('nao e urgente','atenuante'),('sem pressa','atenuante'),('seria bom','atenuante'),('seria legal','atenuante'),
  ('seria interessante','atenuante')
on conflict (trecho) do update set grupo = excluded.grupo;
-- Para incluir uma palavra:  insert into privado.urgencia_sinais values ('vazamento', 'saude');

-- ---------- O cálculo ----------
drop function if exists privado.calcular_urgencia(text, text, text, text, int);
create or replace function privado.calcular_urgencia(
  p_categoria text, p_titulo text, p_descricao text, p_referencia text,
  p_desde text, p_afetados text, p_apoios int,
  out nivel int, out motivo text)
language plpgsql stable
set search_path = privado, public
as $$
declare
  texto text := ' ' || regexp_replace(privado.sem_acento(concat_ws(' ', p_titulo, p_descricao, p_referencia)), '[^a-z0-9]+', ' ', 'g') || ' ';
  afet  text := privado.sem_acento(coalesce(p_afetados, ''));
  tema_nome text;
  tema_pontos int;
  g record;
  total int;
  ap int := coalesce(p_apoios, 0);
  ap_pontos int;
  tem_risco boolean := false;
  partes text[] := '{}';
  nomes constant text[] := array['Baixa', 'Média', 'Alta', 'Urgente'];
begin
  select t.nome, coalesce(t.pontos, 2) into tema_nome, tema_pontos from privado.urgencia_tema t where t.categoria = p_categoria;
  tema_pontos := coalesce(tema_pontos, 2);
  total := tema_pontos;
  partes := partes || format('Tema %s: +%s', coalesce(tema_nome, 'Outros'), tema_pontos);

  -- cada grupo que aparece no texto (ou nos campos marcados) conta uma vez
  for g in
    select gr.grupo, gr.pontos, gr.explicacao
      from privado.urgencia_grupos gr
     where exists (select 1 from privado.urgencia_sinais s where s.grupo = gr.grupo and texto like ('% ' || s.trecho || '%'))
        or (gr.grupo = 'vulneraveis' and afet ~ '(crianca|idoso|deficien)')
        or (gr.grupo = 'alcance' and afet ~ 'todo o bairro')
     order by gr.pontos desc
  loop
    total := total + g.pontos;
    partes := partes || format('%s: %s%s', g.explicacao, case when g.pontos > 0 then '+' else '' end, g.pontos);
    if g.grupo = 'risco' then tem_risco := true; end if;
  end loop;

  -- há quanto tempo
  if p_desde = 'Mais de 1 ano' then
    total := total + 2; partes := partes || 'Acontece há mais de 1 ano: +2'::text;
  elsif p_desde = '6 meses a 1 ano' then
    total := total + 1; partes := partes || 'Acontece há mais de 6 meses: +1'::text;
  end if;

  -- apoio da vizinhança
  ap_pontos := case when ap >= 30 then 3 when ap >= 15 then 2 when ap >= 5 then 1 else 0 end;
  if ap_pontos > 0 then
    total := total + ap_pontos;
    partes := partes || format('%s apoios da vizinhança: +%s', ap, ap_pontos);
  end if;

  nivel := case when total >= 11 then 4 when total >= 8 then 3 when total >= 4 then 2 else 1 end;
  if tem_risco and nivel < 3 then
    nivel := 3;
    partes := partes || 'Risco à vida: no mínimo Alta'::text;
  end if;

  -- uma linha por motivo; a última é o resultado
  motivo := array_to_string(partes, E'\n') || E'\n' || format('Total: %s pontos = %s', total, nomes[nivel]);
end;
$$;

-- ---------- Recalcula sozinho ao registrar, editar ou mudar os apoios ----------
create or replace function privado.aplicar_urgencia() returns trigger
language plpgsql
set search_path = privado, public
as $$
declare r record;
begin
  select * into r from privado.calcular_urgencia(new.categoria, new.titulo, new.descricao, new.referencia, new.desde, new.afetados, new.apoios);
  new.urgencia := r.nivel;
  new.urgencia_motivo := r.motivo;
  return new;
end;
$$;

drop trigger if exists urgencia_automatica on public.demandas;
create trigger urgencia_automatica
  before insert or update of categoria, titulo, descricao, referencia, desde, afetados, apoios on public.demandas
  for each row execute function privado.aplicar_urgencia();

revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------- Recalcula as demandas que já existem ----------
update public.demandas set apoios = apoios;

-- Conferir o resultado:
--   select titulo, urgencia, urgencia_motivo from public.demandas order by criada_em desc;
