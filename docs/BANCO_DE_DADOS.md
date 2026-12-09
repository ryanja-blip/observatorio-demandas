# Ligar o banco de dados online (Supabase)

Sem banco, cada demanda fica só no navegador de quem registrou. Com o banco, **todo mundo vê as mesmas demandas**. Usamos o [Supabase](https://supabase.com): tem plano gratuito e funciona direto de um site simples como este.

## Passo a passo (uns 10 minutos)

1. **Criar a conta.** Entre em [supabase.com](https://supabase.com) e clique em **Start your project**. O jeito mais fácil é **Continue with GitHub** (a mesma conta do site).
2. **Criar o projeto.** Clique em **New project** e preencha:
   - **Name:** `observatorio-demanda-jovem`
   - **Database Password:** clique em **Generate a password** e guarde num lugar seguro. **Não mande essa senha para ninguém, nem para o Claude.** O site não usa essa senha.
   - **Region:** *South America (São Paulo)*, que fica mais perto e é mais rápido.
   - Clique em **Create new project** e espere uns 2 minutos.
3. **Criar a tabela e as regras.** No menu da esquerda, abra **SQL Editor** e clique em **New query**. Abra o arquivo [`supabase.sql`](supabase.sql), copie **tudo**, cole lá e clique em **Run**. Deve aparecer *Success. No rows returned*.
4. **Pegar o endereço e a chave pública.**
   - Clique em **Connect** (no topo) ou vá em **Project Settings → Data API**: copie a **Project URL** (algo como `https://abcd1234.supabase.co`).
   - Vá em **Project Settings → API Keys**: copie a **Publishable key** (começa com `sb_publishable_`).
   - Essas duas podem ir para o site e para o Claude: são públicas por natureza. **Nunca** copie a *Secret key* (`sb_secret_...`) nem a senha do banco.
5. **Ligar no site.** Em `js/config.js`:

   ```js
   armazenamento: "supabase",
   supabase: { url: "https://SEU-PROJETO.supabase.co", chave: "sb_publishable_..." },
   exemplos: false,
   ```

## O que o banco garante

- **Qualquer pessoa lê** as demandas. Nenhuma pessoa consegue alterar ou apagar demanda pelo site: registrar e apoiar só acontece por funções que conferem tudo antes de gravar.
- **Limite de envios:** 3 a cada 10 minutos por aparelho e 30 por minuto no site todo.
- **Um apoio por aparelho** em cada demanda (clicar de novo tira o apoio).
- **Sem dados pessoais (LGPD):** o site não pede nome, e-mail nem telefone. O "aparelho" é um código aleatório criado pelo navegador, guardado numa área privada do banco que o site não lê. Os registros de envio são apagados depois de 1 dia.
- **Filtro duplo:** o site barra palavrões, dados pessoais e spam (`js/moderacao.js`), e o banco barra links e e-mails.

## Limites honestos

- Quem limpar os dados do navegador ganha um "aparelho" novo e pode apoiar de novo. Para um observatório comunitário isso é aceitável. Travar mais exigiria login ou guardar IP, o que vai contra a ideia de não coletar dados.
- O filtro de palavrões roda no navegador; quem entende de programação consegue pular. Para isso existe a coluna `oculta`.

## Moderar (esconder uma demanda)

No **SQL Editor**:

```sql
-- ver as mais recentes
select id, criada_em, titulo from public.demandas order by criada_em desc limit 50;
-- esconder uma
update public.demandas set oculta = true where id = 'COLE-O-ID-AQUI';
```

Também dá para fazer pelo **Table Editor**: abra `demandas`, ache a linha e marque `oculta` como `true`.

## Urgência automática por pontos (atualizações 3 e 4)

Quem registra não escolhe a urgência. O banco soma pontos, igual para todos ([`supabase-v4.sql`](supabase-v4.sql)):

| Sinal | Pontos |
|---|---|
| Tema: Saneamento, Saúde, Segurança, Moradia | +6 |
| Tema: Iluminação, Transporte, Meio ambiente, Educação, Assistência | +4 |
| Outros temas | +2 |
| Texto descreve risco à vida ("alagamento", "fio solto", "desabando"…) | +8 (e no mínimo Alta) |
| Texto descreve risco à saúde ("esgoto", "sem água", "dengue"…) | +5 |
| Insegurança ou falta de luz ("escuro", "assalto"…) | +3 |
| Problema de estrutura ou serviço ("buraco", "lotado", "quebrado"…) | +2 |
| Atinge crianças, idosos, gestantes ou pessoas com deficiência | +2 |
| Atinge o bairro todo ou muita gente | +2 |
| Acontece com frequência ("todo dia", "toda vez") | +1 |
| Texto descreve como grave ("muito", "péssimo", "completamente") | +1 |
| Há mais de 1 ano / mais de 6 meses | +2 / +1 |
| "Já foi resolvido", "sem pressa", "seria bom" | −3 |
| Apoios: 5 / 15 / 30 | +1 / +2 / +3 |

Cada grupo conta uma vez só. **0–3 Baixa · 4–7 Média · 8–10 Alta · 11+ Urgente.** Só quem escreveu a demanda vê a conta, no próprio aparelho.

Para ajustar, no **SQL Editor**:

```sql
update privado.urgencia_tema set pontos = 6 where categoria = 'educacao';   -- peso de um tema
insert into privado.urgencia_sinais values ('vazamento', 'saude');           -- nova palavra
update privado.urgencia_grupos set pontos = 5 where grupo = 'saude';          -- peso de um grupo
update public.demandas set apoios = apoios;                                   -- recalcular tudo
```

## Situação das demandas e painel de moderação (atualização 5)

Cada demanda pode estar **aberta**, **encaminhada ao poder público**, **em andamento** ou **resolvida**, com uma nota curta que aparece no site (ex.: "Ofício enviado à Prefeitura em 10/12"). As resolvidas saem da lista principal e vão para a aba **Resolvidas**.

Quem muda isso é a moderação, pelo painel **`moderar.html`** (ex.: `https://ryanja-blip.github.io/observatorio-demandas/moderar.html`). Lá dá para ver denúncias, esconder ou devolver demandas, corrigir o tema e mudar a situação, sem SQL.

Para ligar (uma vez só):

1. **SQL Editor → New query**: cole todo o [`supabase-v5.sql`](supabase-v5.sql) e clique **Run**.
2. Ainda no SQL Editor, rode esta linha **com o seu e-mail** (não salve o e-mail no GitHub):
   ```sql
   insert into privado.moderadores values ('seu-email@exemplo.com') on conflict do nothing;
   ```
3. **Authentication → Users → Add user → Create new user**: mesmo e-mail, uma senha forte, e marque **Auto Confirm User**.
4. Recomendado: **Authentication → Sign In / Providers** e desligue **Allow new users to sign up**. Assim ninguém cria conta sozinho. (Mesmo se criar, não entra no painel: só quem está em `privado.moderadores`.)
5. Abra `moderar.html`, entre com esse e-mail e senha.

Para incluir outra pessoa na moderação: repita os passos 2 e 3 com o e-mail dela. Para tirar: `delete from privado.moderadores where email = 'email@dela.com';`

## Contador de visitas sem cookies (opcional)

O site pode contar visitas com o [GoatCounter](https://www.goatcounter.com), que é gratuito, não usa cookies e não guarda quem é a pessoa.

1. Crie uma conta em goatcounter.com. Ele pede um "código" (ex.: `demandajovem`), que vira `demandajovem.goatcounter.com`.
2. Em `js/config.js`, coloque o código em `contagem: "demandajovem"`.
3. Publique. As visitas aparecem no painel do GoatCounter, e o rodapé do site passa a avisar que conta visitas sem cookies.

## Linha do tempo das demandas e página da equipe (atualização 6)

Cada demanda passa por 5 etapas, que aparecem no card do site:

**Registrada → Meta batida (50 apoios) → Enviada à prefeitura → Respondida → Resolvida**

- As duas primeiras são automáticas: o site conta os apoios, e o banco anota sozinho a data em que a demanda chegou a 50 (coluna `meta_em`).
- As outras a equipe marca na página **`equipe.html`** (ex.: `https://ryanja-blip.github.io/observatorio-demandas/equipe.html`): para onde foi enviada, número de protocolo, data do envio, resumo da resposta, data da resposta e data em que foi resolvida. A página também tem o botão **Copiar texto para a ouvidoria**, que monta o pedido pronto para colar no formulário da ouvidoria.
- O site mostra quantos dias faltam do prazo da ouvidoria: 30 dias, prorrogáveis uma vez por mais 30 (Lei 13.460/2017, art. 16).
- O público só **lê** essas informações. Quem grava é a função `equipe_atualizar`, que só funciona para quem entrou com e-mail e senha **e** está na lista `privado.moderadores` (a mesma do `moderar.html`).

Para ligar (uma vez só, **depois** do `supabase-v5.sql`):

1. **SQL Editor → New query**: cole todo o [`supabase-v6.sql`](supabase-v6.sql) e clique **Run**.
2. Abra `equipe.html` e entre com o mesmo e-mail e senha do painel de moderação.

Antes de rodar o v6 o site continua funcionando: as demandas aparecem como "Registrada" ou "Meta batida", calculadas pelos apoios.

Se um dia mudar a meta de 50 apoios em `js/config.js` (`metaApoios`), mude também o número 50 dentro da função `privado.anotar_meta` no `supabase-v6.sql` e rode de novo.

## Denúncia com motivo e revisão na moderação (atualização 7)

- O botão **Denunciar** de cada demanda agora abre uma janelinha com o motivo (ofensa, dado pessoal, propaganda ou política partidária, repetida, outro) e um comentário opcional. A denúncia é anônima.
- O público só consegue **enviar** denúncia, pela função `denunciar`. Ninguém lê a tabela de denúncias com a chave pública: ela fica no esquema `privado`, com RLS ligado e sem nenhuma regra de leitura.
- Limites contra abuso: 1 denúncia por demanda em cada aparelho e no máximo 20 por dia em cada aparelho.
- **Esconder sozinha:** com 3 denúncias de aparelhos diferentes, a demanda sai do ar até a moderação revisar. O número dá para mudar no topo do `moderar.html` (2, 3, 4, 5, 7, 10 ou "nunca").
- No `moderar.html`, cada demanda denunciada mostra os motivos e comentários e dois botões: **Manter no ar** (volta ao ar, zera as denúncias e protege a demanda) e **Esconder**.

Para ligar (depois do `supabase-v6.sql`):

1. **SQL Editor → New query**: cole todo o [`supabase-v7.sql`](supabase-v7.sql) e clique **Run**.

Antes de rodar o v7 o site continua funcionando: a denúncia é enviada do jeito antigo (sem o motivo).

A proteção contra robôs (Cloudflare Turnstile) está explicada em [PROTECAO_ROBOS.md](PROTECAO_ROBOS.md). Ela começa **desligada**.
