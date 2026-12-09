// =====================================================================
// Gera as páginas de bairro com prévia para WhatsApp/Instagram/Facebook.
// Quem roda: o robô do GitHub (.github/workflows/site.yml), 1x por dia e
// a cada publicação. Não precisa rodar à mão.
//
//   node ferramentas/previas/gerar.mjs [pasta-do-site]   (padrão: _site)
//
// Para cada bairro cria  b/<cidade>/<bairro>/index.html  (título, descrição
// e imagem próprios, e que abre o mapa no bairro) e  previa.jpg  (1200×630).
// Lê as demandas do Supabase só para LER, com a chave pública do config.js.
// =====================================================================
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = path.resolve(process.argv[2] || path.join(RAIZ, "_site"));

// ---------- 1. Carrega mapa, config e regras dos links (os mesmos arquivos do site) ----------
const ctx = { window: {}, console };
// só os nomes dos bairros são necessários aqui; o desenho fica com o molde.html
ctx.topojson = { feature: (t, o) => ({ type: "FeatureCollection", features: o.geometries.map(g => ({ type: "Feature", properties: g.properties, geometry: null })) }) };
vm.createContext(ctx);
for (const f of ["dados/territorios.js", "js/config.js", "js/previas.js"]) {
  vm.runInContext(await readFile(path.join(RAIZ, f), "utf8"), ctx, { filename: f });
}
const { GEO, CONFIG, Previas } = ctx.window;
const SITE = (CONFIG.urlPublica || "").replace(/\/?$/, "/");
const META = CONFIG.metaApoios || 50;
const nomeMun = Object.fromEntries(GEO.municipios.features.map(f => [f.properties.id, f.properties.nome]));
const bairros = GEO.bairros.features.map(f => f.properties);
const caminhos = Previas.caminhos(GEO);
const ANTIGOS = GEO.antigos || {};

// ---------- 2. Demandas (só leitura) ----------
async function lerDemandas() {
  const base = CONFIG.supabase.url.replace(/\/$/, "") + "/rest/v1/demandas?limit=10000&select=";
  const cab = { apikey: CONFIG.supabase.chave };
  for (const campos of ["bairro,mun,categoria,apoios,urgencia,exemplo,situacao,meta_em", "bairro,mun,categoria,apoios,urgencia,exemplo"]) {
    const r = await fetch(base + campos, { headers: cab });
    if (r.ok) return (await r.json()).filter(d => !d.exemplo).map(d => ANTIGOS[d.bairro] ? { ...d, bairro: ANTIGOS[d.bairro] } : d);
  }
  throw new Error("não consegui ler as demandas do Supabase");
}

let demandas;
try { demandas = await lerDemandas(); }
catch (e) {
  // sem dados não dá para fazer prévias certas: publica o site sem elas (os links continuam no formato antigo)
  console.warn("⚠ Prévias dos bairros puladas:", e.message);
  process.exit(0);
}
const porBairro = {};
demandas.forEach(d => (porBairro[d.bairro] ||= []).push(d));

// ---------- 3. Imagens (Chrome do próprio GitHub; sem ele, usa a imagem geral) ----------
let navegador = null, pagina = null;
try {
  const { chromium } = await import("playwright-core");
  navegador = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await pagina.goto(pathToFileURL(path.join(SAIDA, "ferramentas/previas/molde.html")).href, { waitUntil: "networkidle" });
  await pagina.waitForFunction(() => typeof window.desenhar === "function");
} catch (e) {
  console.warn("⚠ Sem navegador para desenhar as imagens; as páginas usam a imagem geral.", e.message);
  navegador = pagina = null;
}

// ---------- 4. Páginas ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let feitas = 0, imagens = 0;
for (const b of bairros) {
  const c = caminhos[b.id], pasta = path.join(SAIDA, "b", ...c.split("/"));
  const cidade = nomeMun[b.mun] || "";
  const n = Previas.numeros(porBairro[b.id] || [], META);
  const { titulo, descricao } = Previas.textos(b.nome, cidade, n);
  const versao = createHash("sha1").update(JSON.stringify([b.nome, n])).digest("hex").slice(0, 10);
  const urlPagina = `${SITE}b/${c}/`;
  await mkdir(pasta, { recursive: true });

  let urlImagem = `${SITE}img/compartilhar.png`, tipo = "image/png";
  if (pagina) {
    try {
      await pagina.evaluate(([id, num]) => window.desenhar(id, num), [b.id, n]);
      await writeFile(path.join(pasta, "previa.jpg"), await pagina.locator("#cartao").screenshot({ type: "jpeg", quality: 86 }));
      urlImagem = `${urlPagina}previa.jpg?v=${versao}`; tipo = "image/jpeg"; imagens++;
    } catch (e) { console.warn(`⚠ imagem de ${b.nome}:`, e.message); }
  }

  await writeFile(path.join(pasta, "index.html"), `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(titulo)}</title>
  <meta name="description" content="${esc(descricao)}">
  <link rel="canonical" href="${esc(urlPagina)}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Demanda Jovem">
  <meta property="og:title" content="${esc(titulo)}">
  <meta property="og:description" content="${esc(descricao)}">
  <meta property="og:url" content="${esc(urlPagina)}">
  <meta property="og:image" content="${esc(urlImagem)}">
  <meta property="og:image:secure_url" content="${esc(urlImagem)}">
  <meta property="og:image:type" content="${tipo}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(`Números do bairro ${b.nome}, ${cidade}, no Observatório Demanda Jovem`)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(titulo)}">
  <meta name="twitter:description" content="${esc(descricao)}">
  <meta name="twitter:image" content="${esc(urlImagem)}">
  <meta name="theme-color" content="#123C44">
  <link rel="icon" href="../../../img/logo.jpg" type="image/jpeg">
  <script>location.replace("../../../" + (location.hash === "#historico" ? "bairro.html?b=${b.id}" : location.hash.length > 1 ? location.hash : "#b=${b.id}"));</script>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #123C44; color: #F4EFE9; font: 18px/1.4 system-ui, sans-serif; text-align: center; }
    img { width: 72px; height: 72px; border-radius: 50%; border: 3px solid #C6A15B; }
    a { display: inline-block; margin-top: 1rem; background: #C6A15B; color: #011A0A; border-radius: 999px; padding: .7rem 1.3rem; font-weight: 700; text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <img src="../../../img/logo.jpg" alt="Demanda Jovem">
    <h1>${esc(b.nome)}</h1>
    <p>${esc(descricao)}</p>
    <a href="../../../#b=${b.id}">Abrir o mapa do bairro</a>
  </main>
</body>
</html>
`);
  feitas++;
}
if (navegador) await navegador.close();

// ---------- 5. Liga os links de bairro na cópia publicada do site ----------
const arqConfig = path.join(SAIDA, "js/config.js");
const cfg = await readFile(arqConfig, "utf8");
if (!/paginasBairro:\s*false/.test(cfg)) throw new Error("não achei paginasBairro no config.js");
await writeFile(arqConfig, cfg.replace(/paginasBairro:\s*false/, "paginasBairro: true"));

console.log(`✓ ${feitas} páginas de bairro, ${imagens} imagens, ${demandas.length} demandas lidas.`);
