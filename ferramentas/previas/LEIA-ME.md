# Prévias dos bairros no WhatsApp

Quando alguém manda o link de um bairro (ex.: `.../b/cariacica/itaciba/`), o WhatsApp, o Instagram e o Facebook mostram uma imagem com o nome do bairro, o desenho dele no mapa, quantas demandas e apoios ele tem e os temas mais pedidos.

Como o WhatsApp não roda o JavaScript do site, cada bairro precisa de uma página pronta. Quem faz isso é o robô do GitHub (`.github/workflows/site.yml`):

- roda a cada publicação e todo dia às 06:17 (horário de Brasília);
- lê as demandas do Supabase **só para ler**, com a chave pública;
- cria `b/<cidade>/<bairro>/index.html` (com título, descrição e imagem) e `previa.jpg` (1200 × 630) para os 503 bairros e áreas;
- publica o site inteiro no GitHub Pages.

Essas páginas **não** ficam no Git: são feitas de novo a cada vez, com os números do dia.

- `molde.html`: o desenho da imagem. Para ver como fica um bairro, abra `molde.html?b=<id do bairro>` num servidor local.
- `gerar.mjs`: o script que o robô roda.
- `js/previas.js`: a regra dos endereços (`cidade/bairro`), usada pelo site e pelo robô.

O site só usa esses links novos nos botões de compartilhar quando o robô publica (ele liga `paginasBairro` sozinho na cópia publicada). Publicado do jeito antigo, o site continua com os links `#b=`.
