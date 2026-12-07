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
