# Proteção contra robôs (Cloudflare Turnstile)

O Turnstile é o "não sou robô" do Cloudflare: é gratuito, não tem quebra-cabeça e quase sempre fica invisível. Ele protege o **registro de demanda** e a **denúncia**.

Hoje a proteção está **desligada**. O site já funciona sem ela, com os limites por aparelho que o banco já tem. Ligue quando quiser (ou se aparecer spam). Leva uns 15 minutos.

Como funciona: o navegador da pessoa ganha um "token" do Cloudflare; o site manda esse token para uma função no Supabase (`protecao`), que pergunta ao Cloudflare se ele é verdadeiro e só então grava no banco. A chave secreta fica **só** no Supabase, nunca no código do site.

## Passo a passo

### 1. Criar o Turnstile no Cloudflare (gratuito)
1. Entre em **dash.cloudflare.com** (crie uma conta grátis, se não tiver).
2. No menu, abra **Turnstile** → **Add widget**.
3. Nome: `Demanda Jovem`. Em **Hostnames**, adicione `ryanja-blip.github.io` (e `localhost`, se quiser testar no computador).
4. Modo: **Managed**. Clique em **Create**.
5. Aparecem duas chaves:
   - **Site Key** (pública): pode ir para o site.
   - **Secret Key** (secreta): **não** cole no site nem mande para ninguém. Ela vai só para o Supabase (passo 2).

### 2. Criar a função `protecao` no Supabase
1. No Supabase, abra **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nome da função: `protecao`.
3. Apague o código de exemplo e cole todo o arquivo [`supabase/functions/protecao/index.ts`](../supabase/functions/protecao/index.ts). Clique em **Deploy**.
4. Ainda em **Edge Functions**, abra a função `protecao` → **Details** (ou **Settings**) e **desligue "Verify JWT"** (a própria função confere o Turnstile).
5. Em **Edge Functions → Secrets**, adicione:
   - `TURNSTILE_SECRET` = a **Secret Key** do Cloudflare.
   - `SITES_PERMITIDOS` = `ryanja-blip.github.io` (opcional, deixa ainda mais seguro).
   - Só se o Supabase avisar que a "service role key" antiga está desligada: `CHAVE_SECRETA` = uma **Secret key** (começa com `sb_secret_`), em **Project Settings → API Keys**.

### 3. Colocar a chave pública no site
Em `js/config.js`, troque
```js
turnstile: { chaveSite: "", funcao: "protecao" },
```
por (com a sua Site Key):
```js
turnstile: { chaveSite: "0x4AAAA...sua-site-key...", funcao: "protecao" },
```
Publique ("publica") e teste: registre uma demanda de teste e faça uma denúncia de teste. Se der certo, apague a demanda de teste no `moderar.html`.

### 4. Trancar a porta dos fundos (só depois do passo 3 funcionar)
Até aqui, um robô ainda poderia gravar direto no banco, sem passar pelo Turnstile. Para fechar isso, no **SQL Editor** rode:
```sql
update privado.ajustes set valor = 'sim' where chave = 'exigir_verificacao';
```
Pronto: registrar e denunciar só funcionam passando pela verificação.

### Se der problema
Volte tudo ao normal em 1 minuto:
1. No SQL Editor: `update privado.ajustes set valor = 'nao' where chave = 'exigir_verificacao';`
2. Em `js/config.js`, deixe `chaveSite: ""` e publique.
