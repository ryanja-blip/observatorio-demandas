# Ligar um banco de dados online (Supabase)

Hoje as demandas ficam guardadas só no navegador de quem registrou. Para que **todo mundo veja as mesmas demandas**, o site precisa de um banco de dados online. A sugestão é o [Supabase](https://supabase.com): tem plano gratuito e funciona direto de um site simples como este, sem servidor próprio.

> Ainda não testado. Faça isso junto com o Claude quando quiser dar esse passo.

## 1. Criar a tabela

No painel do Supabase, abra **SQL Editor** e rode:

```sql
create table demandas (
  id uuid primary key default gen_random_uuid(),
  mun text not null,
  bairro text not null,
  categoria text not null,
  urgencia int not null check (urgencia between 1 and 4),
  titulo text not null check (char_length(titulo) between 5 and 80),
  descricao text check (char_length(descricao) <= 2000),
  desde text,                              -- há quanto tempo o problema existe
  afetados text,                           -- quem é afetado (ex.: "Crianças, Idosos")
  referencia text check (char_length(referencia) <= 120),  -- ponto de referência público
  sugestao text check (char_length(sugestao) <= 500),      -- ideia de solução
  perfil text,
  apoios int not null default 0,
  criada_em timestamptz not null default now(),
  exemplo boolean not null default false,
  oculta boolean not null default false   -- para moderação
);

alter table demandas enable row level security;

-- qualquer pessoa pode ler o que não está oculto
create policy "ler" on demandas for select using (not oculta);
-- qualquer pessoa pode registrar (sem mexer em apoios/oculta)
create policy "registrar" on demandas for insert
  with check (apoios = 0 and not oculta and not exemplo);

-- apoiar soma +1 sem permitir editar o resto
create function apoiar(demanda_id uuid) returns void
language sql security definer as $$
  update demandas set apoios = apoios + 1 where id = demanda_id and not oculta;
$$;

-- tirar o apoio (clicar de novo em "Eu também!")
create function desapoiar(demanda_id uuid) returns void
language sql security definer as $$
  update demandas set apoios = greatest(apoios - 1, 0) where id = demanda_id and not oculta;
$$;

-- filtro mínimo também no banco: sem links nem e-mails
alter table demandas add constraint sem_links check (
  coalesce(titulo,'') || coalesce(descricao,'') || coalesce(sugestao,'') || coalesce(referencia,'')
  !~* '(https?://|www\.|[[:alnum:]._-]+@[[:alnum:]-]+\.)'
);
```

## 2. Ligar no site

Em `js/config.js`:

```js
armazenamento: "supabase",
supabase: { url: "https://SEU-PROJETO.supabase.co", chave: "SUA-CHAVE-ANON" },
exemplos: false,
```

A chave "anon" é pública por natureza (fica visível no site); quem protege os dados são as regras acima.

## Cuidados

- O site já tem um filtro (`js/moderacao.js`) que bloqueia palavrões, dados pessoais e spam, e limita a 3 envios a cada 10 minutos. Mas ele roda no navegador: quem entende de programação consegue pular. Por isso o banco também bloqueia links e e-mails (regra `sem_links` acima), e a coluna `oculta` serve para esconder o que escapar.
- Para ir além: um botão "denunciar" que oculta a demanda depois de algumas denúncias, e uma verificação no servidor (Edge Function do Supabase) com a mesma lista de palavras.
- Nunca guarde nome, e-mail ou telefone nesta tabela: ela é pública.
