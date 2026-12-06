# Observatório Demanda Jovem

Mapa interativo e aberto das demandas dos bairros da **Grande Vitória (ES)**: Vitória, Vila Velha, Serra, Cariacica, Viana, Guarapari e Fundão.
Qualquer pessoa escolhe o bairro no mapa, diz o tema (educação, saneamento, cultura…), a urgência e os detalhes. Outras pessoas podem apoiar com "eu também!".

*Trabalha e Confia.*

## Como abrir no seu computador

Dê dois cliques no arquivo `index.html`. Ele abre no navegador (precisa de internet para o mapa de fundo e as fontes).

## O que tem em cada pasta

| Arquivo | Para que serve |
|---|---|
| `index.html` | A página: topo, mapa, painel, formulário |
| `css/estilo.css` | Cores, fontes e animações (paleta da Demanda Jovem) |
| `js/config.js` | **Listas editáveis**: categorias, níveis de urgência, onde guardar os dados |
| `js/moderacao.js` | Filtro que barra palavrões, dados pessoais e spam antes de publicar |
| `js/armazenamento.js` | Salva e lê as demandas (hoje no navegador; depois num banco online) |
| `js/app.js` | Mapa, filtros, lista e formulário |
| `dados/territorios.js` | Limites dos 7 municípios, dos bairros oficiais e das regiões sem bairro (formato TopoJSON, mais leve) |
| `img/logo.jpg` | Logo original da lamparina |
| `docs/BANCO_DE_DADOS.md` | Passo a passo para ligar um banco de dados online |

## Suposições desta primeira versão

- **Dados ficam só no navegador** (`localStorage`). Serve para testar, mas cada pessoa só vê as próprias demandas. Para virar um banco de dados de verdade, compartilhado, veja `docs/BANCO_DE_DADOS.md`.
- **Demandas de exemplo** aparecem na primeira visita, marcadas com a etiqueta "exemplo". Desligue em `js/config.js` (`exemplos: false`).
- **Limites**: municípios, distritos e bairros da malha oficial do IBGE (Censo 2022), simplificados juntos para as bordas vizinhas baterem certinho. As ilhas de Trindade e Martim Vaz (que pertencem a Vitória) foram retiradas do mapa.
- **Fundão** não tem bairros na malha do IBGE: usamos os do OpenStreetMap (licença ODbL).
- **Onde não existe bairro oficial** (zona rural, mangues, áreas industriais), a área aparece como "Região de <distrito>" (ex.: Região de Timbuí) ou "Outras áreas de <cidade>". Assim o mapa não tem buracos.
- Demandas antigas que usavam os bairros do OpenStreetMap são levadas automaticamente para o bairro novo no mesmo lugar.
- **Mapa de fundo**: cinza-claro da Esri (grátis, sem cadastro). Os servidores do OpenStreetMap bloqueiam sites que usam o mapa deles assim. Se o fundo falhar, o site mostra só os limites.
- **Privacidade e moderação**: o site não pede nome, e-mail nem telefone. Antes de publicar, `js/moderacao.js` bloqueia palavrões, telefone, e-mail, CPF, @ de rede social, endereço de casa, links, CAPS LOCK, texto repetido e demanda repetida no mesmo bairro, e limita a 3 envios a cada 10 minutos. Esse filtro roda no navegador, então pode ser driblado por quem entende de programação; o banco online também precisa de regras (ver `docs/BANCO_DE_DADOS.md`).

## Ideias para as próximas versões

1. Banco de dados online (Supabase) para todo mundo ver as mesmas demandas.
2. Botão "denunciar" e moderação no servidor.
3. Publicar no GitHub Pages (grátis) com endereço próprio.
4. Página de "relatório" por bairro para levar à câmara ou prefeitura.
