/* =========================================================
   Observatório Demanda Jovem: lógica do site
   1. Carrega municípios e bairros (dados/territorios.js)
   2. Mapa em tela cheia: busca, trilha, cidades, máscara, bolinhas
   3. Gaveta com o resumo do lugar, temas e cartões de demanda
   4. Formulário em passos
   ========================================================= */
// o pedido de instalação pode chegar antes de o site terminar de carregar: guarda para usar no botão
addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.pedidoInstalar = e; document.querySelectorAll("[data-instalar]").forEach(b => b.hidden = false); });

(async function () {
  const { categorias, urgencias } = window.CONFIG;
  const META = window.CONFIG.metaApoios || 50;
  const CAT = Object.fromEntries(categorias.map(c => [c.id, c]));
  const URG = Object.fromEntries(urgencias.map(u => [u.nivel, u]));
  // situação marcada pela moderação ("aberta" não mostra nada)
  const SITUACAO = { encaminhada: "📨 Enviada ao poder público", respondida: "💬 Respondida pelo órgão", andamento: "🔧 Em andamento", resolvida: "✅ Resolvida" };

  /* ---------- Linha do tempo da demanda ----------
     Registrada → Meta batida → Enviada → Respondida → Resolvida.
     As duas primeiras o site calcula pelos apoios; as outras a equipe marca
     em equipe.html (docs/supabase-v6.sql). Sem o v6 no banco, tudo continua
     funcionando: as demandas ficam em "Registrada" ou "Meta batida". */
  const ETAPAS = [
    { id: "registrada", nome: "Registrada", curto: "Registro", icone: "📝" },
    { id: "apoiada", nome: "Meta batida", curto: "Meta", icone: "🎯" },
    { id: "enviada", nome: "Enviada à prefeitura", curto: "Envio", icone: "📨" },
    { id: "respondida", nome: "Respondida", curto: "Resposta", icone: "💬" },
    { id: "resolvida", nome: "Resolvida", curto: "Resolvida", icone: "✅" }
  ];
  const MARCOS = [10, 25, META];
  function etapa(d) {
    const s = d.situacao;
    if (s === "resolvida") return 4;
    if (s === "respondida" || s === "andamento") return 3;
    if (s === "encaminhada") return 2;
    return (d.apoios || 0) >= META || d.meta_em ? 1 : 0;
  }
  const dataCurta = iso => iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(/ de /g, " ").replace(".", "") : "";
  // Selo do card conforme a etapa
  function seloEtapa(d) {
    const e = etapa(d);
    if (e === 1) return `<span class="tag tag-etapa e1">🎯 Meta batida · vai para a prefeitura</span>`;
    if (e === 2) return `<span class="tag tag-etapa e2">📨 Enviada${d.protocolo ? ` · protocolo ${esc(d.protocolo)}` : ""}</span>`;
    if (e === 3) return `<span class="tag tag-etapa e3">${d.situacao === "andamento" ? "🔧 Em andamento" : "💬 Respondida"}</span>`;
    if (e === 4) return `<span class="tag tag-etapa e4">✅ Resolvida</span>`;
    return "";
  }
  // Trilha compacta (sempre no card): 5 bolinhas; o 1º trecho enche com os apoios
  function trilhaEtapas(d) {
    const e = etapa(d), ap = d.apoios || 0;
    const enche = i => i < e ? 100 : i === 0 && e === 0 ? Math.min(100, ap / META * 100) : 0;
    return `<ol class="etapas" aria-label="Etapa: ${ETAPAS[e].nome} (${e + 1} de 5)">${ETAPAS.map((t, i) =>
      `<li class="${i < e ? "feita" : i === e ? "atual" : ""}" ${i === e ? 'aria-current="step"' : ""}><i class="et-bola" aria-hidden="true">${i < e ? "✓" : i === e ? t.icone : ""}</i><span>${t.curto}</span>${i < 4 ? `<b class="et-trecho" aria-hidden="true"><s style="width:${enche(i)}%"></s></b>` : ""}</li>`).join("")}</ol>`;
  }
  // Linha do tempo completa (card aberto): datas, protocolo, resposta
  function linhaDoTempo(d) {
    const e = etapa(d), META_TXT = `${META} apoios`;
    const itens = [
      { t: "Registrada", quando: d.criada_em, txt: "A demanda entrou no observatório." },
      { t: "Meta batida", quando: d.meta_em, txt: e >= 1 ? `Chegou a ${META_TXT}. A Demanda Jovem leva ao órgão responsável.` : `Faltam ${Math.max(0, META - (d.apoios || 0))} apoios para chegar a ${META_TXT}.` },
      { t: d.orgao ? `Enviada: ${d.orgao}` : "Enviada à prefeitura", quando: d.enviada_em, txt: e >= 2 ? `${d.protocolo ? `Protocolo nº <b>${esc(d.protocolo)}</b>. ` : ""}A ouvidoria tem 30 dias para responder, prorrogáveis uma vez.` : "A equipe envia à ouvidoria e publica o protocolo aqui." },
      { t: d.situacao === "andamento" ? "Respondida · em andamento" : "Respondida", quando: d.respondida_em, txt: e >= 3 ? (d.resposta ? `“${esc(d.resposta)}”` : "O órgão respondeu.") : "A resposta oficial aparece aqui, resumida." },
      { t: "Resolvida", quando: d.resolvida_em || (d.situacao === "resolvida" ? d.situacao_em : null), txt: e >= 4 ? "Problema resolvido. Valeu, comunidade!" : "Quando o problema for resolvido de verdade." }
    ];
    // prazo da ouvidoria: 30 dias depois do envio (Lei 13.460/2017, art. 16)
    const prazo = e === 2 && d.enviada_em ? Math.ceil((new Date(d.enviada_em).getTime() + 30 * 864e5 - Date.now()) / 864e5) : null;
    return `<div class="tempo-detalhe">
      <h5>Linha do tempo</h5>
      <ol>${itens.map((x, i) => `<li class="${i < e ? "feita" : i === e ? "atual" : "falta"}"><b>${x.t}</b>${x.quando && i <= e ? ` <time datetime="${esc(x.quando)}">${dataCurta(x.quando)}</time>` : ""}<p>${x.txt}</p></li>`).join("")}</ol>
      ${prazo !== null ? `<p class="prazo ${prazo < 0 ? "vencido" : ""}">⏱️ ${prazo >= 0 ? `Prazo da ouvidoria: faltam <b>${plural(prazo, "dia", "dias")}</b> (pode ser prorrogado uma vez por mais 30).` : `O prazo de 30 dias passou há ${plural(-prazo, "dia", "dias")}. Se não houve prorrogação, a resposta está atrasada.`}</p>` : ""}
      ${d.situacao_nota ? `<p class="tempo-nota">📌 ${esc(d.situacao_nota)}</p>` : ""}
    </div>`;
  }

  /* ---------- "Quem resolve isso?" (js/quem-resolve.js) ---------- */
  const QR = window.QUEM_RESOLVE || { TEMAS: {}, CAMINHOS: {}, NIVEL: {} };
  function quemResolve(cat) {
    const t = QR.TEMAS[cat] || QR.TEMAS.outros; if (!t) return "";
    return `<div class="qr-caixa">
      <p class="qr-kicker">Política sem mistério</p>
      <ul class="qr-quem">${t.quem.map(q => `<li><span class="qr-nivel n-${q.nivel}">${esc(QR.NIVEL[q.nivel] || "")}</span><b>${esc(q.nome)}</b><small>${esc(q.oque)}</small></li>`).join("")}</ul>
      ${t.depende ? `<p class="qr-depende">🤔 ${esc(t.depende)}</p>` : ""}
      <p class="qr-sub">O que dá para fazer</p>
      <div class="qr-caminhos">${t.caminhos.map(k => QR.CAMINHOS[k]).filter(Boolean).map(c => `<details class="qr-caminho"><summary>${c.icone} ${esc(c.nome)}</summary><p>${esc(c.texto)}</p></details>`).join("")}</div>
      <p class="qr-dica">💡 <b>Dica:</b> ${esc(t.dica)}</p>
    </div>`;
  }
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const semAcento = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  // Como a urgência foi calculada (uma linha por motivo; a última é o total). Só quem escreveu a demanda vê.
  // (o formato antigo usava ". " entre os motivos; o novo usa uma linha para cada)
  const linhasUrgencia = d => (d.urgencia_motivo || "").split(/\n|\. (?=[A-Z0-9])/).map(s => s.trim().replace(/\.$/, "")).filter(Boolean);
  const explicarUrgencia = d => `<ul class="urg-lista">${linhasUrgencia(d).map((l, i, a) => `<li${i === a.length - 1 ? ' class="urg-total"' : ""}>${esc(l)}</li>`).join("")}</ul>`;
  const tempo = iso => {
    const d = (Date.now() - new Date(iso)) / 864e5;
    if (d < 1) return "hoje";
    if (d < 2) return "ontem";
    if (d < 30) return `há ${Math.floor(d)} dias`;
    return new Date(iso).toLocaleDateString("pt-BR");
  };
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("mostra");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("mostra"), 3000);
  }
  const META_BAIRRO = window.CONFIG.metaBairro || 100;
  // endereço usado nos links de compartilhar e no QR Code dos cartazes
  const URL_SITE = window.CONFIG.urlPublica || location.href.split("#")[0].split("?")[0].replace(/index\.html$/, "");

  // Links de bairro com prévia no WhatsApp (b/cidade/bairro/): só quando o robô do GitHub já publicou essas páginas
  let CAMINHOS = null;
  const caminhoDe = id => {
    if (!window.CONFIG.paginasBairro || !window.Previas) return null;
    CAMINHOS ||= window.Previas.caminhos(window.GEO);
    return CAMINHOS[id] || null;
  };
  const linkBairro = id => caminhoDe(id) ? `${URL_SITE}b/${caminhoDe(id)}/` : `${URL_SITE}#b=${id}`;
  const linkDemanda = d => caminhoDe(d.bairro) ? `${URL_SITE}b/${caminhoDe(d.bairro)}/#d=${d.id}` : `${URL_SITE}#d=${d.id}`;

  // Compartilhar: no celular abre a lista do aparelho (WhatsApp, Instagram…); no computador, o WhatsApp Web
  async function compartilhar(texto, link) {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: "Observatório Demanda Jovem", text: texto, url: link }); } catch { /* cancelou */ }
      return;
    }
    window.open("https://wa.me/?text=" + encodeURIComponent(`${texto}\n${link}`), "_blank", "noopener");
  }

  /* ---------- Preferências de leitura (acessibilidade) ----------
     Ficam guardadas só neste navegador. Alto contraste liga sozinho
     se o aparelho já pede mais contraste. */
  const CHAVE_LEITURA = "dj_leitura_v1";
  const OPCOES_LEITURA = [
    { cl: "letra-grande", nome: "Letra maior", desc: "Textos e nomes do mapa maiores" },
    { cl: "alto-contraste", nome: "Alto contraste", desc: "Cores mais fortes e linhas dos bairros sempre visíveis" },
    { cl: "com-nomes", nome: "Nomes no mapa", desc: "Escreve o nome dos bairros e lugares, sem amontoar" }
  ];
  const leitura = JSON.parse(localStorage.getItem(CHAVE_LEITURA) || "null") ?? { "alto-contraste": matchMedia("(prefers-contrast: more)").matches };
  OPCOES_LEITURA.forEach(o => document.body.classList.toggle(o.cl, !!leitura[o.cl]));
  const pref = cl => document.body.classList.contains(cl);

  /* ---------- Territórios ---------- */
  const MUN = {};      // id -> { nome, feature, layer, rotulo }
  const BAIRRO = {};   // id -> { nome, mun, feature, layer, centro }
  window.GEO.municipios.features.forEach(f => MUN[f.properties.id] = { nome: f.properties.nome, feature: f });
  window.GEO.bairros.features.forEach(f => BAIRRO[f.properties.id] = { nome: f.properties.nome, mun: f.properties.mun, regiao: f.properties.tipo === "regiao", feature: f });
  // demandas antigas usavam os ids do OpenStreetMap: traduz para os novos (IBGE)
  const ANTIGOS = window.GEO.antigos || {};
  const migrar = d => (BAIRRO[d.bairro] || !ANTIGOS[d.bairro] ? d : { ...d, bairro: ANTIGOS[d.bairro], mun: BAIRRO[ANTIGOS[d.bairro]]?.mun || d.mun });
  const ORDEM_MUN = Object.keys(MUN).sort((a, b) => MUN[a].nome.localeCompare(MUN[b].nome, "pt"));
  const nBairros = id => Object.values(BAIRRO).filter(b => b.mun === id && !b.regiao).length;

  /* ---------- Estado ---------- */
  const estado = { demandas: [], mun: null, bairro: null, cat: null, urg: null, ordem: "recentes", todosTemas: false, expandidos: new Set(), qrAbertos: new Set(), etapa: null, qrTema: null, qrPainel: false };

  const filtradas = () => estado.demandas.filter(d => (!estado.cat || d.categoria === estado.cat) && (!estado.urg || d.urgencia === estado.urg));
  const noEscopo = lista => lista.filter(d => (!estado.mun || d.mun === estado.mun) && (!estado.bairro || d.bairro === estado.bairro));
  const contarPor = (lista, campo) => lista.reduce((m, d) => (m[d[campo]] = (m[d[campo]] || 0) + 1, m), {});

  /* ---------- Mapa ---------- */
  // sem animação para quem pediu "reduzir movimento" no aparelho (ou ?estatico na URL, usado nos prints)
  const SEM_ANIM = matchMedia("(prefers-reduced-motion: reduce)").matches || new URLSearchParams(location.search).has("estatico");
  if (new URLSearchParams(location.search).has("estatico")) document.body.classList.add("estatico");
  const mapa = L.map("mapa-leaflet", { zoomControl: false, zoomAnimation: !SEM_ANIM, fadeAnimation: !SEM_ANIM, markerZoomAnimation: !SEM_ANIM, preferCanvas: true, renderer: L.canvas({ padding: .4, tolerance: 4 }), minZoom: 8.5, maxZoom: 17, zoomSnap: .25, wheelPxPerZoomLevel: 90 })
    .setView([-20.3, -40.35], 10);
  window.__mapa = mapa; // ajuda a depurar pelo console
  L.control.zoom({ position: "topright", zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(mapa);

  // Botão "Aa": um só botão discreto abre as opções de leitura
  const ControleLeitura = L.Control.extend({
    onAdd() {
      const caixa = L.DomUtil.create("div", "leitura");
      caixa.innerHTML = `<button class="leitura-botao" aria-expanded="false" aria-controls="leitura-painel" title="Ver melhor: letra maior, contraste, nomes"><b aria-hidden="true">Aa</b> Ver melhor</button>
        <div class="leitura-painel" id="leitura-painel" role="group" aria-label="Opções de leitura" hidden>
          <b>Ver melhor</b>
          ${OPCOES_LEITURA.map(o => `<button class="chave" role="switch" aria-checked="${pref(o.cl)}" data-cl="${o.cl}"><span class="chave-txt">${o.nome}<small>${o.desc}</small></span><i aria-hidden="true"></i></button>`).join("")}
        </div>`;
      L.DomEvent.disableClickPropagation(caixa); L.DomEvent.disableScrollPropagation(caixa);
      const botao = caixa.querySelector(".leitura-botao"), painel = caixa.querySelector(".leitura-painel");
      const abrir = sim => { painel.hidden = !sim; botao.setAttribute("aria-expanded", sim); };
      botao.onclick = () => abrir(painel.hidden);
      painel.onclick = e => {
        const c = e.target.closest(".chave"); if (!c) return;
        const on = document.body.classList.toggle(c.dataset.cl);
        c.setAttribute("aria-checked", on);
        leitura[c.dataset.cl] = on; localStorage.setItem(CHAVE_LEITURA, JSON.stringify(leitura));
        if (estado.mun) Object.values(BAIRRO).filter(b => b.mun === estado.mun).forEach(b => pintarBairro(b.feature.properties.id));
        atualizarRotulos();
      };
      document.addEventListener("click", e => { if (!caixa.contains(e.target)) abrir(false); });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && !painel.hidden) { abrir(false); botao.focus(); } });
      return caixa;
    }
  });
  new ControleLeitura({ position: "topright" }).addTo(mapa);

  // Mapa base cinza-claro da Esri (sem chave, funciona até abrindo o arquivo direto).
  // Os servidores do OpenStreetMap bloqueiam esse uso, por isso não são usados aqui.
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
  const base = L.tileLayer(ESRI + "World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
    className: "mapa-base", maxZoom: 17, maxNativeZoom: 16,
    attribution: 'Mapa base © <a href="https://www.esri.com">Esri</a>, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Limites: IBGE e OSM'
  }).addTo(mapa);
  // Os nomes dos bairros vêm das nossas próprias etiquetas (sem a camada de nomes da Esri,
  // que repetia os mesmos nomes por cima).
  let falhas = 0;
  base.on("tileerror", () => {
    if (++falhas === 4) { mapa.removeLayer(base); toast("Mapa de fundo indisponível: mostrando só os limites."); }
  });

  // Escala de cor por quantidade de demandas (um tom só, do claro ao escuro)
  const ESCALA = [
    { ate: 0, cor: "#F4EFE9" }, { ate: 1, cor: "#E4D3AE" }, { ate: 3, cor: "#C6A15B" },
    { ate: 6, cor: "#4F7F8A" }, { ate: Infinity, cor: "#123C44" }
  ];
  const corPara = n => ESCALA.find(e => n <= e.ate).cor;
  $("#legenda").innerHTML = `<span>Demandas</span>
    <span class="escala">${ESCALA.map(e => `<i style="background:${e.cor}"></i>`).join("")}</span>
    <span>0 a 7+</span>
    ${urgencias.slice().reverse().map(u => `<span class="ponto"><i style="background:${u.cor}"></i>${u.nome}</span>`).join("")}`;

  // Máscara: escurece tudo fora da área escolhida, para o olho ir direto ao lugar
  mapa.createPane("mascara").style.cssText = "z-index:390;pointer-events:none";
  const aneis = f => {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    return polys.map(p => p[0].map(([lon, lat]) => [lat, lon]));
  };
  const MUNDO = [[-89, -179], [-89, 179], [89, 179], [89, -179]];
  let mascara = null;
  function desenharMascara() {
    if (mascara) mapa.removeLayer(mascara);
    const buracos = (estado.mun ? [MUN[estado.mun]] : Object.values(MUN)).flatMap(m => aneis(m.feature));
    mascara = L.polygon([MUNDO, ...buracos], { pane: "mascara", stroke: false, fillColor: "#123C44", fillOpacity: .42, interactive: false }).addTo(mapa);
  }

  // Municípios
  let contMun = {}, contBairro = {}, urgBairro = {}, temaBairro = {}, apoiosBairro = {};
  const camadaMun = L.geoJSON(window.GEO.municipios, {
    onEachFeature: (f, layer) => {
      const id = f.properties.id;
      MUN[id].layer = layer;
      layer.bindTooltip(() => {
        const n = contMun[id] || 0;
        return `<b>${esc(MUN[id].nome)}</b><span>${plural(n, "demanda", "demandas")} em ${nBairros(id)} bairros</span><em>Toque para ver os bairros</em>`;
      }, { className: "cartao-mapa", sticky: true, direction: "top", offset: [0, -12] });
      layer.on({
        click: () => abrirMun(id),
        mouseover: () => { if (estado.mun !== id) { layer.setStyle({ weight: 3, fillOpacity: estado.mun ? .3 : .78 }); layer.bringToFront(); } },
        mouseout: () => pintarMun(id)
      });
    }
  }).addTo(mapa);
  const LIMITES = camadaMun.getBounds();
  mapa.fitBounds(LIMITES, { paddingTopLeft: [20, 90], paddingBottomRight: padDireita() });
  mapa.setMaxBounds(LIMITES.pad(.5));

  // Nome de cada cidade, sempre visível na visão geral
  Object.entries(MUN).forEach(([id, m]) => {
    m.rotulo = L.tooltip({ permanent: true, direction: "center", className: "rotulo-mun", interactive: false })
      .setLatLng(m.layer.getBounds().getCenter()).setContent(esc(m.nome));
  });
  function rotulosMun(mostrar) {
    Object.values(MUN).forEach(m => mostrar ? m.rotulo.addTo(mapa) : mapa.removeLayer(m.rotulo));
  }

  function pintarMun(id) {
    const aberto = estado.mun === id;
    MUN[id].layer.setStyle({
      color: aberto ? "#011A0A" : "#123C44",
      weight: aberto ? 2.5 : 1.2,
      fillColor: corPara(contMun[id] || 0),
      fillOpacity: estado.mun ? 0 : .55
    });
  }

  // Bairros: uma camada por município
  const camadaBairros = {};
  ORDEM_MUN.forEach(id => {
    camadaBairros[id] = L.geoJSON({ type: "FeatureCollection", features: window.GEO.bairros.features.filter(f => f.properties.mun === id) }, {
      onEachFeature: (f, layer) => {
        const bid = f.properties.id;
        BAIRRO[bid].layer = layer;
        layer.bindTooltip(() => {
          const n = contBairro[bid] || 0;
          const tema = temaBairro[bid] ? `Mais pedido: ${CAT[temaBairro[bid]]?.icone} ${esc(CAT[temaBairro[bid]]?.nome)}` : "Nenhuma demanda ainda";
          return `<b>${esc(BAIRRO[bid].nome)}</b>${BAIRRO[bid].regiao ? `<i class="sub">área sem bairro oficial</i>` : ""}<span>${plural(n, "demanda", "demandas")}${apoiosBairro[bid] ? ` · ${plural(apoiosBairro[bid], "apoio", "apoios")}` : ""}</span><em>${tema}</em>`;
        }, { className: "cartao-mapa", sticky: true, direction: "top", offset: [0, -12] });
        layer.on({
          click: e => { L.DomEvent.stopPropagation(e); abrirBairro(bid); resumoBairro(bid); },
          mouseover: () => { if (bid !== estado.bairro) { layer.setStyle({ weight: 2.5, color: "#C6A15B", opacity: 1, fillColor: "#E4D3AE", fillOpacity: .45 }); layer.bringToFront(); } },
          mouseout: () => pintarBairro(bid)
        });
      }
    });
  });
  Object.values(BAIRRO).forEach(b => { b.centro = b.layer.getBounds().getCenter(); });

  function pintarBairro(id) {
    const n = contBairro[id] || 0, sel = id === estado.bairro, z = mapa.getZoom();
    // Mapa calmo: de longe, sem linhas; perto, linhas bem leves. Só o escolhido e os com demanda ganham cor.
    // Alto contraste: linhas sempre visíveis e mais escuras.
    const ac = pref("alto-contraste");
    BAIRRO[id].layer.setStyle({
      color: sel ? "#011A0A" : ac ? "#123C44" : "#7FA3AB",
      opacity: sel ? 1 : ac ? .6 : z >= 13.5 ? .35 : 0,
      weight: sel ? (ac ? 3.5 : 2.5) : ac ? 1 : .6,
      fillColor: sel ? "#C6A15B" : corPara(n),
      fillOpacity: sel ? .35 : n ? (ac ? .35 : .22) : 0
    });
    if (sel) BAIRRO[id].layer.bringToFront();
  }

  /* ---------- Nomes no mapa (bairros e lugares), sem sobreposição ----------
     Tudo que vai escrito no mapa disputa espaço numa lista de "caixas":
     se um nome encostaria em outro (ou numa bolinha), ele simplesmente não aparece.
     Prioridade: bairro escolhido > lugares famosos > bairros com demanda > outros. */
  const rotulosBairro = L.layerGroup().addTo(mapa), camadaLugares = L.layerGroup().addTo(mapa);
  let rotulosProntos = false; // só depois que os lugares forem carregados
  const raioBolha = n => (22 + Math.sqrt(n) * 8) / 2;
  function atualizarRotulos() {
    if (!rotulosProntos) return;
    rotulosBairro.clearLayers(); camadaLugares.clearLayers();
    const z = mapa.getZoom(), vis = mapa.getBounds(), visL = vis.pad(.1);
    const fs = pref("letra-grande") ? 14 : 11, nomes = pref("com-nomes");
    const larg = s => s.length * fs * .3 + 5, alt = fs * .75;
    const caixas = [];
    const cabe = (p, w, h) => {
      if (caixas.some(c => Math.abs(c.x - p.x) < c.w + w && Math.abs(c.y - p.y) < c.h + h)) return false;
      caixas.push({ x: p.x, y: p.y, w, h }); return true;
    };
    const pt = ll => mapa.latLngToContainerPoint(ll);
    // o que fica por cima do mapa (painel, busca, botões de cidade) também ocupa espaço
    const base = mapa.getContainer().getBoundingClientRect();
    document.querySelectorAll("#gaveta, .busca, .trilha, .rodape-mapa").forEach(el => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      caixas.push({ x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width / 2, h: r.height / 2 });
    });
    // bolinhas de demanda ocupam espaço
    if (estado.mun) Object.entries(contBairro).forEach(([id, n]) => {
      const b = BAIRRO[id]; if (b && b.mun === estado.mun) { const p = pt(b.centro), r = raioBolha(n); caixas.push({ x: p.x, y: p.y, w: r, h: r }); }
    });
    // nome do bairro fica embaixo da bolinha, se houver
    const posNome = (id, b) => { const p = pt(b.centro); return contBairro[id] ? p.add([0, raioBolha(contBairro[id]) + alt + 1]) : p; };
    const escrever = (p, nome) => L.tooltip({ permanent: true, direction: "center", className: "rotulo-bairro", interactive: false })
      .setLatLng(mapa.containerPointToLatLng(p)).setContent(esc(nome)).addTo(rotulosBairro);

    // 1) o bairro escolhido sempre tem nome
    if (estado.bairro && z >= 12) { const b = BAIRRO[estado.bairro], p = posNome(estado.bairro, b); cabe(p, larg(b.nome), alt); escrever(p, b.nome); }

    // 2) lugares conhecidos: bolinha pequena; nome só de perto (ou com "Nomes no mapa")
    if (estado.mun || estado.bairro || z >= 11) {
      const r = pref("letra-grande") ? 9 : 7;
      [...LUGARES].sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0)).forEach(l => {
        if (!visL.contains([l.lat, l.lon])) return;
        if (z < 11.5 && !l.destaque) return;
        if (estado.mun && z >= 11.5 && z < 13 && BAIRRO[l.bairro].mun !== estado.mun) return;
        const p = pt([l.lat, l.lon]);
        if (!cabe(p, r + 4, r + 4)) return;
        l.marcador.addTo(camadaLugares);
        if (z >= (nomes ? 13 : 14)) {
          const q = p.add([0, r + 5 + alt]);
          if (cabe(q, larg(l.nome), alt))
            L.tooltip({ permanent: true, direction: "center", className: "rotulo-lugar", interactive: false })
              .setLatLng(mapa.containerPointToLatLng(q)).setContent(esc(l.nome)).addTo(camadaLugares);
        }
      });
    }

    // 3) outros bairros: com demanda de perto; todos com "Nomes no mapa"
    if (!estado.mun || z < (nomes ? 13 : 13.75)) return;
    const tam = b => { const s = b.layer.getBounds(); return (s.getNorth() - s.getSouth()) * (s.getEast() - s.getWest()); };
    Object.entries(BAIRRO).filter(([id, b]) => id !== estado.bairro && b.mun === estado.mun && vis.contains(b.centro) && (nomes || contBairro[id]))
      .sort(([i, a], [j, b]) => (contBairro[j] || 0) - (contBairro[i] || 0) || tam(b) - tam(a))
      .forEach(([id, b]) => { const p = posNome(id, b); if (cabe(p, larg(b.nome), alt)) escrever(p, b.nome); });
  }
  mapa.on("zoomend moveend", atualizarRotulos);
  mapa.on("zoomend", () => { if (estado.mun) Object.values(BAIRRO).filter(b => b.mun === estado.mun).forEach(b => pintarBairro(b.feature.properties.id)); });

  // Bolinhas: uma por bairro com demanda. Tamanho = quantidade, cor = maior urgência, onda = tem urgente
  const camadaBolhas = L.layerGroup().addTo(mapa);
  function desenharBolhas() {
    camadaBolhas.clearLayers();
    // Na visão geral também: cada bairro com demanda ganha uma bolinha com o ícone do tema mais pedido
    // e o número, para a pessoa ver de cara onde estão as demandas.
    const geral = !estado.mun;
    if (geral) return bolhasGerais();
    Object.entries(contBairro).forEach(([id, n]) => {
      const b = BAIRRO[id]; if (!b || (!geral && b.mun !== estado.mun)) return;
      const u = urgBairro[id], tam = geral ? Math.round(24 + Math.sqrt(n) * 5) : Math.round(22 + Math.sqrt(n) * 8);
      const ic = geral ? (CAT[temaBairro[id]] || CAT.outros).icone : "";
      const icone = L.divIcon({
        className: "bolha-icone", iconSize: [tam, tam],
        html: `<span class="bolha ${geral ? "com-icone" : ""} ${u === 1 ? "clara" : ""} ${u === 4 ? "pulsa" : ""} ${id === estado.novaBairro ? "nova" : ""}" style="--c:${URG[u].cor}">${geral ? `<i aria-hidden="true">${ic}</i>${n > 1 ? `<b>${n}</b>` : ""}` : n > 1 ? n : ""}</span>`
      });
      L.marker(b.centro, { icon: icone, title: `${b.nome}: ${plural(n, "demanda", "demandas")}`, riseOnHover: true })
        .on("click", () => { abrirBairro(id); resumoBairro(id); }).addTo(camadaBolhas);
    });
  }

  // Visão geral: bairros muito próximos na tela viram uma bolinha só, com a soma.
  // Tocar numa bolinha de grupo aproxima o mapa; numa de bairro, abre o bairro.
  function bolhasGerais() {
    const grupos = [];
    Object.entries(contBairro).filter(([id]) => BAIRRO[id]).sort((a, b) => b[1] - a[1]).forEach(([id, n]) => {
      const p = mapa.latLngToLayerPoint(BAIRRO[id].centro);
      const g = grupos.find(g => g.p.distanceTo(p) < 34);
      if (g) { g.ids.push(id); g.n += n; } else grupos.push({ p, ids: [id], n });
    });
    grupos.forEach(g => {
      const temas = {}; let u = 0;
      g.ids.forEach(id => { u = Math.max(u, urgBairro[id] || 1); temas[temaBairro[id]] = (temas[temaBairro[id]] || 0) + contBairro[id]; });
      const tema = Object.entries(temas).sort((a, b) => b[1] - a[1])[0][0];
      const sozinho = g.ids.length === 1, tam = Math.round(26 + Math.sqrt(g.n) * 5);
      const centro = sozinho ? BAIRRO[g.ids[0]].centro
        : L.latLngBounds(g.ids.map(id => BAIRRO[id].centro)).getCenter();
      const nova = g.ids.includes(estado.novaBairro);
      const icone = L.divIcon({
        className: "bolha-icone", iconSize: [tam, tam],
        html: `<span class="bolha com-icone ${u === 4 ? "pulsa" : ""} ${nova ? "nova" : ""}" style="--c:${URG[u].cor}"><i aria-hidden="true">${(CAT[tema] || CAT.outros).icone}</i>${g.n > 1 ? `<b>${g.n}</b>` : ""}</span>`
      });
      const nomes = g.ids.map(id => BAIRRO[id].nome);
      L.marker(centro, { icon: icone, title: `${nomes.slice(0, 3).join(", ")}${nomes.length > 3 ? "…" : ""}: ${plural(g.n, "demanda", "demandas")}`, riseOnHover: true })
        .on("click", () => {
          if (sozinho) { abrirBairro(g.ids[0]); resumoBairro(g.ids[0]); return; }
          const muns = new Set(g.ids.map(id => BAIRRO[id].mun));
          if (muns.size === 1) abrirMun([...muns][0]);
          else voarPara(L.latLngBounds(g.ids.flatMap(id => [BAIRRO[id].layer.getBounds().getSouthWest(), BAIRRO[id].layer.getBounds().getNorthEast()])), 13);
        }).addTo(camadaBolhas);
    });
  }
  mapa.on("zoomend", () => { if (!estado.mun) desenharBolhas(); });

  // Cartão do bairro no próprio mapa: resumo + "Ver demandas" e "Registrar aqui"
  const cartaoBairro = L.popup({ className: "cartao-bairro", closeButton: true, autoPan: false, offset: [0, -6], maxWidth: 260 });
  function resumoBairro(id) {
    const b = BAIRRO[id]; if (!b) return;
    b.layer.closeTooltip();
    const n = contBairro[id] || 0, ap = apoiosBairro[id] || 0, t = CAT[temaBairro[id]];
    cartaoBairro.setLatLng(b.centro).setContent(`
      <p class="cb-onde">${esc(MUN[b.mun].nome)}</p>
      <h4>${esc(b.nome)}</h4>
      <p class="cb-num">${n ? `<b>${plural(n, "demanda", "demandas")}</b>${ap ? ` · ${plural(ap, "apoio", "apoios")}` : ""}` : "Nenhuma demanda ainda"}</p>
      ${t ? `<p class="cb-tema">Mais pedido: ${t.icone} ${esc(t.nome)}</p>` : ""}
      <div class="cb-botoes">
        ${n ? `<button type="button" class="btn btn-escuro btn-pequeno" data-cb="ver">Ver ${n === 1 ? "a demanda" : "demandas"}</button>` : ""}
        <button type="button" class="btn ${n ? "btn-contorno-escuro" : "btn-ouro"} btn-pequeno" data-cb="registrar">${n ? "Registrar aqui" : "Seja a primeira pessoa"}</button>
      </div>`);
    // espera o mapa terminar de voar até o bairro para abrir o cartão no lugar certo
    const abrir = () => { if (estado.bairro === id) cartaoBairro.openOn(mapa); };
    if (document.hidden || SEM_ANIM) abrir(); else { mapa.once("moveend", abrir); setTimeout(abrir, 1500); }
  }
  // (o Leaflet não deixa o clique do cartão subir até o mapa, então os botões são ligados aqui)
  mapa.on("popupopen", e => {
    if (e.popup !== cartaoBairro) return;
    e.popup.getElement().querySelectorAll("[data-cb]").forEach(b => b.onclick = () => {
      mapa.closePopup(cartaoBairro);
      if (b.dataset.cb === "ver") verDemandas(); else abrirForm();
    });
  });

  function desenharMapa() {
    const lista = filtradas();
    contMun = contarPor(lista, "mun");
    contBairro = contarPor(lista, "bairro");
    urgBairro = {}; temaBairro = {}; apoiosBairro = {};
    const temasPorBairro = {};
    lista.forEach(d => {
      urgBairro[d.bairro] = Math.max(urgBairro[d.bairro] || 0, d.urgencia);
      apoiosBairro[d.bairro] = (apoiosBairro[d.bairro] || 0) + (d.apoios || 0);
      (temasPorBairro[d.bairro] ||= {})[d.categoria] = (temasPorBairro[d.bairro][d.categoria] || 0) + 1;
    });
    Object.entries(temasPorBairro).forEach(([b, t]) => temaBairro[b] = Object.entries(t).sort((x, y) => y[1] - x[1])[0][0]);

    ORDEM_MUN.forEach(id => {
      pintarMun(id);
      MUN[id].rotulo.setContent(`${esc(MUN[id].nome)}${contMun[id] ? `<small>${plural(contMun[id], "demanda", "demandas")}</small>` : ""}`);
    });
    if (estado.mun) Object.values(BAIRRO).filter(b => b.mun === estado.mun).forEach(b => pintarBairro(b.feature.properties.id));
    desenharBolhas();
    desenharCidades();
  }

  // Espaço que a gaveta ocupa (para o zoom não esconder o lugar atrás dela)
  function padDireita() {
    // no computador, a largura real do painel + folga; no celular o painel fica embaixo do mapa
    return innerWidth > 900 ? [($("#gaveta")?.offsetWidth || 430) + 40, 110] : [20, 170];
  }
  function voarPara(bounds, maxZoom) {
    const opcoes = { paddingTopLeft: innerWidth > 900 ? [40, 150] : [20, 165], paddingBottomRight: padDireita(), maxZoom };
    // animação suave; se a aba estiver em segundo plano (sem animação), pula direto
    if (document.hidden || SEM_ANIM) mapa.fitBounds(bounds, { ...opcoes, animate: false });
    else {
      mapa.flyToBounds(bounds, { ...opcoes, duration: .9, easeLinearity: .2 });
      // garantia: se a animação travar (aba em segundo plano), pula direto para o lugar
      clearTimeout(voarPara._t);
      voarPara._t = setTimeout(() => {
        if (!mapa.getBounds().contains(bounds.getCenter()) || mapa.getZoom() < Math.min(maxZoom ?? 99, mapa.getBoundsZoom(bounds, false, L.point(opcoes.paddingTopLeft).add(opcoes.paddingBottomRight))) - .5)
          mapa.fitBounds(bounds, { ...opcoes, animate: false });
      }, 1400);
    }
  }

  /* ---------- Navegação: região > cidade > bairro ---------- */
  function abrirRegiao() {
    if (estado.mun) mapa.removeLayer(camadaBairros[estado.mun]);
    estado.mun = estado.bairro = null;
    rotulosMun(true);
    voarPara(LIMITES);
    atualizar();
  }
  function abrirMun(id, voar = true) {
    if (estado.mun && estado.mun !== id) mapa.removeLayer(camadaBairros[estado.mun]);
    estado.mun = id; estado.bairro = null;
    camadaBairros[id].addTo(mapa);
    rotulosMun(false);
    if (voar) voarPara(MUN[id].layer.getBounds());
    esconderDica();
    atualizar();
  }
  function abrirBairro(id) {
    const b = BAIRRO[id]; if (!b) return;
    if (estado.mun !== b.mun) abrirMun(b.mun, false);
    estado.bairro = id;
    voarPara(b.layer.getBounds(), 14.25);
    esconderDica();
    atualizar();
    $("#gaveta").classList.add("aberta");
    $(".gaveta-rolagem").scrollTo({ top: 0, behavior: "smooth" });
  }
  mapa.on("click", () => {
    if (estado.bairro) abrirMun(estado.mun);
  });

  // Trilha "Grande Vitória › Cidade › Bairro"
  function desenharTrilha() {
    const passos = [["regiao", "Grande Vitória"]];
    if (estado.mun) passos.push(["mun", MUN[estado.mun].nome]);
    if (estado.bairro) passos.push(["bairro", BAIRRO[estado.bairro].nome]);
    $("#trilha").innerHTML = passos.map(([k, nome], i) =>
      (i ? `<span class="seta" aria-hidden="true">›</span>` : "") +
      `<button data-ir="${k}" ${i === passos.length - 1 ? 'aria-current="page"' : ""}>${esc(nome)}</button>`).join("");
  }
  $("#trilha").addEventListener("click", e => {
    const b = e.target.closest("[data-ir]"); if (!b || b.hasAttribute("aria-current")) return;
    b.dataset.ir === "regiao" ? abrirRegiao() : abrirMun(estado.mun);
  });

  // Botões das cidades
  function desenharCidades() {
    $("#cidades").innerHTML = ORDEM_MUN.map(id =>
      `<button class="cidade" data-mun="${id}" aria-pressed="${estado.mun === id}">${esc(MUN[id].nome)} <small>${contMun[id] || 0}</small></button>`).join("");
  }
  $("#cidades").addEventListener("click", e => {
    const b = e.target.closest("[data-mun]"); if (!b) return;
    estado.mun === b.dataset.mun && !estado.bairro ? abrirRegiao() : abrirMun(b.dataset.mun);
  });

  // Dica da primeira visita
  const dica = $("#dica-mapa");
  function esconderDica() { dica.classList.add("some"); }
  setTimeout(esconderDica, 9000);

  /* ---------- Busca que entende tudo: bairro, cidade, lugar conhecido, CEP ou rua ---------- */
  const busca = $("#busca"), sug = $("#sugestoes");

  // Ponto (lon, lat) -> bairro. Usado pela localização, pelos lugares, pelo CEP e pela rua.
  function dentro([x, y], anel) {
    let ok = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, yi] = anel[i], [xj, yj] = anel[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
  }
  function bairroDoPonto(pt) {
    const achado = Object.entries(BAIRRO).find(([, b]) => {
      const g = b.feature.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      return polys.some(poly => dentro(pt, poly[0]) && !poly.slice(1).some(buraco => dentro(pt, buraco)));
    });
    return achado ? achado[0] : null;
  }

  // Lugares conhecidos (js/lugares.js): cada um ganha o bairro onde fica
  const LUGARES = (window.LUGARES || []).map(l => ({ ...l, bairro: bairroDoPonto([l.lon, l.lat]) })).filter(l => l.bairro);

  const INDICE = [
    ...ORDEM_MUN.map(id => ({ tipo: "mun", id, nome: MUN[id].nome, chave: semAcento(MUN[id].nome) })),
    ...Object.entries(BAIRRO).map(([id, b]) => ({ tipo: "bairro", id, nome: b.nome, mun: b.mun, chave: semAcento(b.nome) })),
    ...LUGARES.map(l => ({ tipo: "lugar", id: l.bairro, nome: l.nome, icone: l.icone, ponto: [l.lat, l.lon], chave: semAcento(l.nome + " " + (l.outros || "")) }))
  ];
  const ROTULO = { mun: "CIDADE", bairro: "BAIRRO", lugar: "LUGAR", cep: "CEP", rua: "RUA" };
  let achados = [], marcado = 0, buscaVez = 0;

  function destacar(nome, q) {
    const i = semAcento(nome).indexOf(q);
    return i < 0 ? esc(nome) : esc(nome.slice(0, i)) + `<mark>${esc(nome.slice(i, i + q.length))}</mark>` + esc(nome.slice(i + q.length));
  }
  function linha(x, i, q) {
    const todos = contarPor(estado.demandas, "bairro"), porMun = contarPor(estado.demandas, "mun");
    let icone = "🏘️", titulo = destacar(x.nome, q), sub = "";
    if (x.tipo === "mun") { icone = "🏙️"; sub = plural(porMun[x.id] || 0, "demanda", "demandas"); }
    if (x.tipo === "bairro") {
      icone = BAIRRO[x.id].regiao ? "🌿" : "🏘️";
      sub = `${BAIRRO[x.id].regiao ? "Fora dos bairros, " : ""}${MUN[x.mun].nome} · ${plural(todos[x.id] || 0, "demanda", "demandas")}`;
    }
    if (x.tipo === "lugar" || x.tipo === "cep" || x.tipo === "rua") {
      icone = x.icone || (x.tipo === "cep" ? "🏷️" : "🛣️");
      const b = BAIRRO[x.id];
      sub = b ? `Fica em <u>${esc(b.nome)}</u>, ${esc(MUN[b.mun].nome)}` : esc(x.sub || "");
      if (x.tipo !== "lugar") titulo = esc(x.nome);
    }
    return `<li role="option" data-i="${i}" aria-selected="${i === marcado}">
      <span class="s-ic" aria-hidden="true">${icone}</span>
      <span class="s-txt"><b>${titulo}</b><small>${sub}</small></span>
      <span class="s-tipo">${ROTULO[x.tipo]}</span></li>`;
  }
  function pintarLista(q, extra = "") {
    sug.innerHTML = achados.length
      ? achados.map((x, i) => linha(x, i, q)).join("") + extra
      : extra || `<li class="nada">Nada encontrado. Tente o nome do bairro, uma rua, um CEP ou um lugar conhecido, como "UFES".</li>`;
    sug.hidden = false;
    busca.parentElement.setAttribute("aria-expanded", "true");
  }
  const procurando = txt => `<li class="nada procurando"><span class="giro" aria-hidden="true"></span>${txt}</li>`;

  async function mostrarSugestoes() {
    const bruto = busca.value.trim(), q = semAcento(bruto), vez = ++buscaVez;
    if (!q) { sug.hidden = true; busca.parentElement.setAttribute("aria-expanded", "false"); return; }
    marcado = 0;
    const cep = bruto.replace(/\D/g, "");
    if (/^\d{5}-?\d{3}$/.test(bruto) || (cep.length === 8 && /^[\d\s.-]+$/.test(bruto))) {
      achados = []; pintarLista(q, procurando("Procurando o CEP…"));
      const r = await porCEP(cep);
      if (vez !== buscaVez) return;
      achados = r ? [r] : []; pintarLista(q, r ? "" : `<li class="nada">Não achamos esse CEP na Grande Vitória.</li>`);
      return;
    }
    achados = INDICE.filter(x => x.chave.includes(q))
      .sort((a, b) => (b.chave.startsWith(q) - a.chave.startsWith(q)) || ({ mun: 0, lugar: 1, bairro: 2 }[a.tipo] - { mun: 0, lugar: 1, bairro: 2 }[b.tipo]) || a.nome.localeCompare(b.nome, "pt"))
      .slice(0, 6);
    // Se parece nome de rua (ou nada local bateu), procura a rua no mapa aberto
    const pareceRua = /^(rua|r\.|av|avenida|travessa|tv|rodovia|estrada|alameda|praça|praca|ladeira|beco)\b/i.test(bruto);
    if ((pareceRua || !achados.length) && q.length >= 4) {
      pintarLista(q, procurando("Procurando ruas…"));
      clearTimeout(mostrarSugestoes._t);
      mostrarSugestoes._t = setTimeout(async () => {
        const ruas = await porRua(bruto);
        if (vez !== buscaVez) return;
        achados = [...achados, ...ruas].slice(0, 8);
        pintarLista(q);
      }, 650);
      return;
    }
    pintarLista(q);
  }

  // CEP: ViaCEP (gratuito) dá rua e bairro; depois achamos o ponto da rua para cair no bairro certo
  const MUN_POR_NOME = Object.fromEntries(ORDEM_MUN.map(id => [semAcento(MUN[id].nome), id]));
  async function porCEP(cep) {
    try {
      const v = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
      if (v.erro || v.uf !== "ES") return null;
      const mun = MUN_POR_NOME[semAcento(v.localidade)]; if (!mun) return null;
      const nome = `CEP ${cep.slice(0, 5)}-${cep.slice(5)}`, sub = [v.logradouro, v.bairro].filter(Boolean).join(", ");
      // 1º: o bairro com o mesmo nome; 2º: o ponto da rua
      const mesmo = Object.entries(BAIRRO).find(([, b]) => b.mun === mun && semAcento(b.nome) === semAcento(v.bairro || "-"));
      if (mesmo) return { tipo: "cep", id: mesmo[0], nome: `${nome} · ${v.logradouro || v.bairro}`, icone: "🏷️" };
      const [rua] = await porRua(`${v.logradouro}, ${v.localidade}`);
      return rua ? { ...rua, tipo: "cep", nome: `${nome} · ${v.logradouro}`, icone: "🏷️" } : { tipo: "cep", id: null, nome, sub, icone: "🏷️" };
    } catch { return null; }
  }
  // Rua: OpenStreetMap (Nominatim), só dentro da Grande Vitória
  const cacheRua = {};
  async function porRua(txt) {
    const chave = semAcento(txt);
    if (cacheRua[chave]) return cacheRua[chave];
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=br&bounded=1&viewbox=-40.75,-19.75,-40.05,-20.85&q=${encodeURIComponent(txt)}`;
      const lista = await (await fetch(url, { headers: { "Accept-Language": "pt-BR" } })).json();
      const vistos = new Set();
      const res = lista.map(r => {
        const id = bairroDoPonto([+r.lon, +r.lat]); if (!id) return null;
        const nome = r.name || r.display_name.split(",")[0];
        const k = nome + id; if (vistos.has(k)) return null; vistos.add(k);
        return { tipo: "rua", id, nome, ponto: [+r.lat, +r.lon], icone: r.category === "highway" ? "🛣️" : "📌" };
      }).filter(Boolean).slice(0, 3);
      return (cacheRua[chave] = res);
    } catch { return []; }
  }

  // Alfinete temporário no ponto escolhido (lugar, rua ou CEP)
  let alfinete = null;
  function marcarPonto(ponto, texto) {
    if (alfinete) mapa.removeLayer(alfinete);
    if (!ponto) return;
    alfinete = L.marker(ponto, { icon: L.divIcon({ className: "alfinete-icone", iconSize: [34, 44], iconAnchor: [17, 44], html: `<span class="alfinete"></span>` }), keyboard: false, zIndexOffset: 1000 })
      .bindTooltip(esc(texto), { permanent: true, direction: "top", offset: [0, -40], className: "rotulo-alfinete" }).addTo(mapa);
  }

  function escolher(i) {
    const x = achados[i]; if (!x) return;
    busca.value = ""; sug.hidden = true; busca.blur();
    if (x.tipo === "mun") { marcarPonto(null); return abrirMun(x.id); }
    if (!x.id) return toast("Achamos o endereço, mas não o bairro. Tente pelo nome do bairro.");
    abrirBairro(x.id);
    marcarPonto(x.ponto, x.tipo === "bairro" ? null : x.nome);
    if (x.tipo !== "bairro") toast(`${x.nome.split(" · ")[0]} fica em ${BAIRRO[x.id].nome}.`);
  }
  busca.addEventListener("input", mostrarSugestoes);
  busca.addEventListener("focus", () => busca.value.trim() && mostrarSugestoes());
  busca.addEventListener("keydown", e => {
    if (sug.hidden || !achados.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      marcado = (marcado + (e.key === "ArrowDown" ? 1 : -1) + achados.length) % achados.length;
      sug.querySelectorAll("li[data-i]").forEach((li, i) => li.setAttribute("aria-selected", i === marcado));
    } else if (e.key === "Enter") { e.preventDefault(); escolher(marcado); }
    else if (e.key === "Escape") { sug.hidden = true; }
  });
  sug.addEventListener("mousedown", e => { const li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); escolher(+li.dataset.i); } });
  busca.addEventListener("blur", () => setTimeout(() => sug.hidden = true, 150));

  // "Onde estou": usa a localização só no navegador, nada é guardado
  $("#btn-perto").onclick = () => {
    if (!navigator.geolocation) return toast("Seu navegador não informa a localização.");
    toast("Procurando onde você está…");
    navigator.geolocation.getCurrentPosition(p => {
      const id = bairroDoPonto([p.coords.longitude, p.coords.latitude]);
      if (id) { abrirBairro(id); marcarPonto([p.coords.latitude, p.coords.longitude], "Você está aqui"); toast(`Você está em ${BAIRRO[id].nome}.`); }
      else toast("Você parece estar fora da Grande Vitória. Use a busca.");
    }, () => toast("Não foi possível pegar a localização. Use a busca."), { timeout: 10000 });
  };

  /* ---------- Lugares conhecidos no mapa ---------- */
  LUGARES.forEach(l => {
    l.marcador = L.marker([l.lat, l.lon], {
      icon: L.divIcon({ className: "lugar-icone", iconSize: [14, 14], html: `<span class="lugar-mini" title="${esc(l.nome)}"></span>` }),
      keyboard: false, riseOnHover: true
    }).bindTooltip(() => `<b>${l.icone} ${esc(l.nome)}</b><span>Fica em ${esc(BAIRRO[l.bairro].nome)}, ${esc(MUN[BAIRRO[l.bairro].mun].nome)}</span><em>Toque para ver as demandas</em>`,
      { className: "cartao-mapa", direction: "top", offset: [0, -10] })
      .on("click", () => { abrirBairro(l.bairro); marcarPonto(null); });
  });
  rotulosProntos = true;

  // Lugares e vizinhos de um bairro (para o painel)
  function lugaresDe(id) { return LUGARES.filter(l => l.bairro === id); }
  const vizinhosCache = {};
  function vizinhosDe(id) {
    if (vizinhosCache[id]) return vizinhosCache[id];
    const pts = g => JSON.stringify(g.coordinates).match(/-?\d+\.\d+,-?\d+\.\d+/g) || [];
    const meus = new Set(pts(BAIRRO[id].feature.geometry));
    const viz = Object.entries(BAIRRO).filter(([oid, b]) => oid !== id && pts(b.feature.geometry).filter(p => meus.has(p)).length >= 2).map(([oid]) => oid);
    return (vizinhosCache[id] = viz);
  }

  // "Quem resolve isso?" no painel do lugar: um expansor discreto embaixo de "O que mais pedem"
  function conteudoPainelQR(cats) {
    // Primeiro os temas pedidos neste lugar; depois todos os outros, para ninguém ficar sem resposta
    const outros = Object.keys(CAT).filter(c => !cats.includes(c));
    const todos = cats.concat(outros);
    const tema = todos.includes(estado.qrTema) ? estado.qrTema : estado.cat && todos.includes(estado.cat) ? estado.cat : cats[0];
    const aba = c => `<button type="button" data-qr-tema="${c}" aria-pressed="${c === tema}">${CAT[c]?.icone || ""} ${esc((CAT[c]?.nome || c).split(" e ")[0])}</button>`;
    return `<div class="qr-conteudo"><div class="qr-abas" role="group" aria-label="Escolha o tema"><span class="qr-abas-rot">Pedidos aqui</span>${cats.map(aba).join("")}</div>
      ${outros.length ? `<div class="qr-abas qr-abas-outros" role="group" aria-label="Outros temas"><span class="qr-abas-rot">Outros temas</span>${outros.map(aba).join("")}</div>` : ""}
      ${quemResolve(tema)}</div>`;
  }
  function painelQuemResolve(cats) {
    if (!cats.length) return "";
    return `<details class="qr qr-painel" data-qr-painel data-cats="${cats.join(" ")}" ${estado.qrPainel ? "open" : ""}>
      <summary><span aria-hidden="true">🏛️</span> Quem resolve isso? <small>Quem é responsável por esses temas e o que dá para fazer</small></summary>
      ${estado.qrPainel ? conteudoPainelQR(cats) : ""}
    </details>`;
  }

  /* ---------- Gaveta ---------- */
  function desenharGaveta() {
    const total = noEscopo(estado.demandas);
    const lista = noEscopo(filtradas());
    const apoios = total.reduce((s, d) => s + (d.apoios || 0), 0);

    // Cabeçalho
    let onde = "Região metropolitana", titulo = "Grande Vitória";
    if (estado.bairro) { onde = BAIRRO[estado.bairro].regiao ? `Área sem bairro definido em ${MUN[estado.mun].nome}` : `Bairro em ${MUN[estado.mun].nome}`; titulo = BAIRRO[estado.bairro].nome; }
    else if (estado.mun) { onde = `Cidade com ${nBairros(estado.mun)} bairros`; titulo = MUN[estado.mun].nome; }
    $("#g-onde").textContent = onde;
    $("#g-titulo").textContent = titulo;
    // celular: atalho para a lista, que fica embaixo dos números
    $("#g-ver-lista").hidden = !total.length;
    $("#g-ver-lista").textContent = `Ver ${total.length === 1 ? "a demanda" : `as ${total.length} demandas`} ↓`;
    // celular: botão no pé do mapa que desce até a lista
    $("#ver-lista-mapa").hidden = !total.length;
    $("#ver-lista-mapa").textContent = `Ver ${total.length === 1 ? "a demanda" : `as ${total.length} demandas`}${estado.bairro || estado.mun ? ` de ${titulo}` : ""} ↓`;

    // Resumo: um número grande, uma frase e a barra de urgência (clicável)
    if (!total.length) {
      $("#g-resumo").innerHTML = `<p class="g-vazio">Ninguém registrou demandas aqui ainda. O que falta neste lugar? Seja a primeira pessoa a contar.</p>`;
    } else {
      const porUrg = contarPor(total, "urgencia");
      const niveis = urgencias.slice().reverse().filter(u => porUrg[u.nivel]);
      $("#g-resumo").innerHTML = `
        <div class="g-numero"><b>${total.length}</b><span>${total.length === 1 ? "demanda registrada" : "demandas registradas"}<br><strong>${plural(apoios, "pessoa apoiou", "apoios de vizinhos")}</strong></span></div>
        <div class="urg-barra" role="group" aria-label="Filtrar por urgência">${niveis.map(u => {
          const n = porUrg[u.nivel], pct = Math.round(n / total.length * 100);
          return `<button style="flex:${n};background:${u.cor};color:${u.nivel >= 3 || u.nivel === 1 ? "#011A0A" : "#F4EFE9"}" data-urg="${u.nivel}" aria-pressed="${estado.urg === u.nivel}" title="${u.nome}: ${n}">${pct >= 18 ? `${n} ${u.nome.toLowerCase()}` : ""}</button>`;
        }).join("")}</div>
        <div class="urg-legenda">${niveis.map(u => `<span><i style="background:${u.cor}"></i>${u.nome} ${porUrg[u.nivel]}</span>`).join("")}</div>`;
    }

    // Meta coletiva: no bairro, uma barra que todo mundo enche junto; fora dele, os bairros mais ativos
    const meta = $("#g-meta");
    if (estado.bairro && total.length) {
      const nome = BAIRRO[estado.bairro].nome, falta = Math.max(0, META_BAIRRO - apoios);
      meta.hidden = false;
      meta.innerHTML = `<h3>Meta do bairro</h3>
        <div class="mb-trilho" role="progressbar" aria-valuemin="0" aria-valuemax="${META_BAIRRO}" aria-valuenow="${Math.min(apoios, META_BAIRRO)}" aria-label="Apoios do bairro"><i style="width:${Math.min(100, apoios / META_BAIRRO * 100)}%"></i></div>
        <p class="mb-texto">${falta ? `<b>${apoios}</b> de ${META_BAIRRO} apoios. Faltam <b>${falta}</b> para ${esc(nome)} bater a meta.` : `<b>Meta batida!</b> ${esc(nome)} já soma ${apoios} apoios.`}</p>
        <div class="mb-botoes"><button class="btn btn-ouro btn-pequeno" data-chamar>📣 Chamar vizinhos no WhatsApp</button><button class="btn btn-contorno-escuro btn-pequeno" data-stories>📸 Postar nos Stories</button></div>`;
    } else if (!estado.bairro) {
      const desde = Date.now() - 30 * 864e5, pts = {};
      total.filter(d => new Date(d.criada_em) > desde && BAIRRO[d.bairro]).forEach(d => {
        const p = (pts[d.bairro] ||= { n: 0, ap: 0 }); p.n++; p.ap += d.apoios || 0;
      });
      const top = Object.entries(pts).sort((a, b) => (b[1].ap + b[1].n) - (a[1].ap + a[1].n)).slice(0, 3);
      meta.hidden = !top.length;
      meta.innerHTML = `<h3>Bairros mais ativos <small>nos últimos 30 dias</small></h3>
        <ol class="ranking">${top.map(([b, p], i) => `<li><button data-ir-bairro="${b}"><span class="pos">${i + 1}º</span><span class="rk-nome">${esc(BAIRRO[b].nome)}${estado.mun ? "" : ` <small>${esc(MUN[BAIRRO[b].mun].nome)}</small>`}</span><span class="rk-num">${plural(p.n, "demanda", "demandas")} · ${plural(p.ap, "apoio", "apoios")}</span></button></li>`).join("")}</ol>`;
    } else meta.hidden = true;

    // Cartaz com QR Code do lugar aberto
    $("#btn-cartaz").href = `cartaz.html${estado.bairro ? `?b=${estado.bairro}` : estado.mun ? `?m=${estado.mun}` : ""}`;
    $("#btn-historico").hidden = !estado.mun;
    $("#btn-historico").href = `bairro.html${estado.bairro ? `?b=${estado.bairro}` : `?m=${estado.mun}`}`;

    // Bairro aberto: lugares conhecidos dentro dele e bairros vizinhos (ajudam a se localizar)
    const perto = $("#g-perto");
    if (estado.bairro) {
      const lugs = lugaresDe(estado.bairro), viz = vizinhosDe(estado.bairro).sort((a, b) => BAIRRO[a].nome.localeCompare(BAIRRO[b].nome, "pt"));
      perto.hidden = !lugs.length && !viz.length;
      perto.innerHTML =
        (lugs.length ? `<h3>Aqui fica</h3><div class="pilulas">${lugs.map(l => `<button class="pilula" data-lugar="${esc(l.nome)}">${l.icone} ${esc(l.nome)}</button>`).join("")}</div>` : "") +
        (viz.length ? `<h3>Bairros vizinhos</h3><div class="pilulas">${viz.map(v => `<button class="pilula viz" data-ir-bairro="${v}">${esc(BAIRRO[v].nome)}${BAIRRO[v].mun !== estado.mun ? ` <small>${esc(MUN[BAIRRO[v].mun].nome)}</small>` : ""} →</button>`).join("")}</div>` : "");
    } else perto.hidden = true;

    // Temas mais pedidos (lista com barras; clicar filtra)
    const temas = Object.entries(contarPor(total, "categoria")).sort((a, b) => b[1] - a[1]);
    const mostrar = estado.todosTemas ? temas : temas.slice(0, 4);
    const max = temas[0]?.[1] || 1;
    $("#g-temas").hidden = !temas.length;
    $("#g-temas").innerHTML = temas.length ? `<h3>O que mais pedem</h3>` + mostrar.map(([c, n]) => `
      <button class="tema" data-cat="${c}" aria-pressed="${estado.cat === c}">
        <span class="ic">${CAT[c]?.icone || "•"}</span><span class="nome">${esc(CAT[c]?.nome || c)}</span><b>${n}</b>
        <span class="trilho"><i style="width:${n / max * 100}%"></i></span></button>`).join("")
      + (temas.length > 4 ? `<button class="mais-temas" id="mais-temas">${estado.todosTemas ? "Mostrar menos" : `Ver todos os ${temas.length} temas`}</button>` : "")
      + painelQuemResolve(temas.map(([c]) => c)) : "";

    // Filtro ativo
    const partes = [estado.cat && `${CAT[estado.cat].icone} ${CAT[estado.cat].nome}`, estado.urg && `urgência ${URG[estado.urg].nome.toLowerCase()}`].filter(Boolean);
    $("#filtro-ativo").hidden = !partes.length;
    $("#filtro-ativo").innerHTML = `<span>Mostrando só: <b>${esc(partes.join(" e "))}</b></span><button id="limpar-filtro">Limpar</button>`;

    // Botão de registrar
    $("#btn-registrar-aqui").textContent = estado.bairro ? `+ Registrar demanda em ${BAIRRO[estado.bairro].nome}` : "+ Registrar demanda";

    // Cartões
    const ord = {
      recentes: (a, b) => new Date(b.criada_em) - new Date(a.criada_em),
      apoios: (a, b) => (b.apoios || 0) - (a.apoios || 0),
      urgencia: (a, b) => b.urgencia - a.urgencia || (b.apoios || 0) - (a.apoios || 0),
      minhas: (a, b) => new Date(b.criada_em) - new Date(a.criada_em)
    }[estado.ordem] || ((a, b) => new Date(b.situacao_em || b.criada_em) - new Date(a.situacao_em || a.criada_em));
    const ul = $("#lista-demandas");
    // a aba "Resolvidas" só aparece quando existe alguma resolvida neste lugar
    const resolvidas = total.filter(d => d.situacao === "resolvida").length;
    $("#aba-resolvidas").hidden = !resolvidas;
    $("#aba-resolvidas").textContent = `Resolvidas (${resolvidas})`;
    // a aba "Minhas" só aparece para quem registrou demanda neste aparelho
    const minhas = total.filter(d => window.Banco.minha(d.id)).length;
    $("#aba-minhas").hidden = !minhas;
    $("#aba-minhas").textContent = `Minhas (${minhas})`;
    if ((!resolvidas && estado.ordem === "resolvidas") || (!minhas && estado.ordem === "minhas")) {
      estado.ordem = "recentes";
      document.querySelectorAll("[data-ordem]").forEach(b => b.setAttribute("aria-selected", b.dataset.ordem === "recentes"));
    }
    // sem demanda nenhuma, os botões de ordenar só atrapalham
    $(".ordem").hidden = total.length < 2 && !resolvidas && !minhas;
    const verRes = estado.ordem === "resolvidas", verMinhas = estado.ordem === "minhas";
    // Filtro por etapa da linha do tempo (fora da aba Resolvidas): chips com a contagem
    const base = verMinhas ? lista.filter(d => window.Banco.minha(d.id)) : lista.filter(d => (d.situacao === "resolvida") === verRes);
    const porEtapa = [0, 1, 2, 3].map(i => base.filter(d => etapa(d) === i).length);
    if (verRes || (estado.etapa !== null && !porEtapa[estado.etapa])) estado.etapa = null;
    const fe = $("#filtro-etapa");
    fe.hidden = verRes || base.length < 2;
    fe.innerHTML = `<span class="fe-rotulo">Etapa:</span><button type="button" data-etapa="" aria-pressed="${estado.etapa === null}">Todas <small>${base.length}</small></button>` +
      [0, 1, 2, 3].filter(i => porEtapa[i] || i <= 1).map(i => `<button type="button" data-etapa="${i}" aria-pressed="${estado.etapa === i}" ${porEtapa[i] ? "" : "disabled"}><span aria-hidden="true">${ETAPAS[i].icone}</span> ${["Registradas", "Meta batida", "Enviadas", "Respondidas"][i]} <small>${porEtapa[i]}</small></button>`).join("");
    const cartoes = estado.etapa === null ? base : base.filter(d => etapa(d) === estado.etapa);
    if (!cartoes.length) {
      ul.innerHTML = `<li class="vazio"><img class="logo" src="img/logo.jpg" width="52" height="52" alt=""><p>${verMinhas ? "Nenhuma demanda sua com esse filtro." : verRes ? "Nenhuma demanda resolvida com esse filtro." : lista.length ? "Todas as demandas daqui com esse filtro já foram resolvidas. Veja na aba Resolvidas." : total.length ? "Nenhuma demanda com esse filtro." : "Que tal acender a primeira luz deste lugar?"}</p></li>`;
      return;
    }
    ul.innerHTML = cartoes.sort(ord).slice(0, 150).map(d => {
      const u = URG[d.urgencia], c = CAT[d.categoria] || CAT.outros, b = BAIRRO[d.bairro];
      const apoiei = window.Banco.jaApoiei(d.id), ap = d.apoios || 0;
      const falta = Math.max(0, META - ap);
      const resolvida = d.situacao === "resolvida";
      const extras = [
        d.desde && ["⏳ Há quanto tempo", d.desde], d.afetados && ["👥 Quem é afetado", d.afetados],
        d.referencia && ["📌 Referência", d.referencia], d.sugestao && ["💡 Solução sugerida", d.sugestao],
        d.perfil && ["🙋 Quem registrou", d.perfil]
      ].filter(Boolean);
      const e = etapa(d);
      const longo = (d.descricao || "").length > 160 || extras.length || e >= 1;
      const aberto = estado.expandidos.has(d.id);
      const qrAberto = estado.qrAbertos.has(d.id);
      // barra até a meta, com marcos 10 · 25 · 50 (só enquanto a meta não foi batida)
      const barraMeta = e === 0 ? `<div class="meta-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${META}" aria-valuenow="${Math.min(ap, META)}" aria-label="Apoios até a meta">
          <div class="meta-trilho"><i style="width:${Math.min(100, ap / META * 100)}%"></i></div>
          ${MARCOS.map(m => `<span class="marco ${ap >= m ? "ok" : ""}" style="left:${m / META * 100}%"><i></i><small>${m}</small></span>`).join("")}
        </div>` : "";
      return `<li class="card ${d.id === estado.novaId ? "nova" : ""} ${aberto ? "expandido" : ""} ${e === 1 ? "meta-batida" : ""} etapa-${e}" data-bairro="${esc(d.bairro)}" data-id="${esc(d.id)}">
        <span class="card-ic" style="background:${u.cor}22">${c.icone}</span>
        <div>
          <div class="card-tags">${seloEtapa(d)}<span class="tag" style="background:${u.cor};color:${u.nivel === 2 ? "#F4EFE9" : "#011A0A"}">${u.nome}</span><span class="tag">${esc(c.nome)}</span>${d.exemplo ? '<span class="tag tag-exemplo">exemplo</span>' : ""}${window.Banco.minha(d.id) ? '<span class="tag tag-sua">sua demanda</span>' : ""}</div>
          <h4>${esc(d.titulo)}</h4>
          ${trilhaEtapas(d)}
          ${d.urgencia_motivo && window.Banco.minha(d.id) ? `<details class="card-porque"><summary>Sua demanda: como a urgência foi calculada</summary>${explicarUrgencia(d)}</details>` : ""}
          ${d.descricao ? `<p class="card-texto">${esc(d.descricao)}</p>` : ""}
          ${extras.length ? `<dl class="card-extras">${extras.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
          ${e >= 1 ? linhaDoTempo(d) : ""}
          ${longo ? `<button class="ler" data-ler aria-expanded="${aberto}">${aberto ? "Mostrar menos" : e >= 1 ? "Ler tudo e ver a linha do tempo" : "Ler tudo"}</button>` : ""}
          <details class="qr" data-qr="${esc(d.id)}" ${qrAberto ? "open" : ""}><summary><span aria-hidden="true">🏛️</span> Quem resolve isso?</summary>${qrAberto ? quemResolve(d.categoria) : ""}</details>
          ${estado.bairro ? "" : `<div class="onde">📍 ${esc(b?.nome || "?")}, ${esc(MUN[d.mun]?.nome || "")}</div>`}
          <div class="meta">
            ${barraMeta}
            ${e === 0 ? `<p class="meta-acao">🎯 Com <b>${META} apoios</b>, a Demanda Jovem leva esta demanda à ouvidoria da prefeitura e publica a resposta aqui. <button type="button" class="link-como" data-como>Como funciona?</button></p>` : e === 1 ? `<p class="meta-acao ok">🏆 <b>Meta batida!</b> A Demanda Jovem vai levar esta demanda à ouvidoria e publicar a resposta aqui. <button type="button" class="link-como" data-como>Como funciona?</button></p>` : ""}
            <div class="meta-linha"><span>${resolvida ? `${plural(ap, "apoio", "apoios")} ajudaram a resolver` : falta ? `<b>${plural(ap, "apoio", "apoios")}</b> · faltam ${falta} para a meta` : `<b>${plural(ap, "apoio", "apoios")}</b>`} · ${tempo(d.criada_em)}${d.exemplo || !estado.denuncias ? "" : window.Banco.jaDenunciei(d.id) ? ` · <span class="denunciada">denunciada</span>` : ` · <button class="denunciar" data-denunciar="${esc(d.id)}" title="Ofensa, dado pessoal, spam ou algo falso">Denunciar</button>`}</span>
              <button class="enviar" data-compartilhar="${esc(d.id)}" title="Enviar no WhatsApp" aria-label="Enviar esta demanda no WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19l-4 1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 9.5c.3 2.2 2.3 4.2 4.5 4.5l1.2-1.2 1.8.8-.4 1.6c-3.6.4-7.6-3.6-7.2-7.2l1.6-.4.8 1.8z" fill="currentColor"/></svg></button>
              ${resolvida ? "" : `<button class="apoiar ${apoiei ? "feito" : ""}" data-apoiar="${esc(d.id)}" aria-pressed="${apoiei}" title="${apoiei ? "Clique de novo para tirar seu apoio" : "Apoiar esta demanda"}">${apoiei ? `<span class="a-sim">✓ Apoiado</span><span class="a-tirar">Tirar apoio</span>` : "✋ Eu também!"}</button>`}</div>
          </div>
        </div>
      </li>`;
    }).join("");
  }

  // Cliques dentro da gaveta
  // "Quem resolve isso?": o conteúdo só é montado quando a pessoa abre
  $("#gaveta").addEventListener("toggle", e => {
    const det = e.target;
    if (det.matches?.("[data-qr]")) {
      const id = det.dataset.qr, d = estado.demandas.find(x => x.id === id);
      if (det.open) { estado.qrAbertos.add(id); if (d && !det.querySelector(".qr-caixa")) det.insertAdjacentHTML("beforeend", quemResolve(d.categoria)); }
      else estado.qrAbertos.delete(id);
    } else if (det.matches?.("[data-qr-painel]")) {
      estado.qrPainel = det.open;
      if (det.open && !det.querySelector(".qr-conteudo")) det.insertAdjacentHTML("beforeend", conteudoPainelQR(det.dataset.cats.split(" ")));
    }
  }, true);

  $("#gaveta").addEventListener("click", async e => {
    const qrT = e.target.closest("[data-qr-tema]");
    if (qrT) {
      estado.qrTema = qrT.dataset.qrTema;
      const det = qrT.closest("[data-qr-painel]"), cats = det.dataset.cats.split(" ");
      det.querySelector(".qr-conteudo").outerHTML = conteudoPainelQR(cats);
      det.querySelector(`[data-qr-tema="${estado.qrTema}"]`)?.focus();
      return;
    }
    const fe = e.target.closest("[data-etapa]");
    if (fe) { estado.etapa = fe.dataset.etapa === "" ? null : +fe.dataset.etapa; return desenharGaveta(); }
    if (e.target.closest("[data-como]")) return abrirComo();
    // clicar dentro dos expansores não troca de bairro
    if (e.target.closest("details.qr, .tempo-detalhe")) return;
    const vai = e.target.closest("[data-ir-bairro]");
    if (vai) { marcarPonto(null); return abrirBairro(vai.dataset.irBairro); }
    const lug = e.target.closest("[data-lugar]");
    if (lug) {
      const l = LUGARES.find(x => x.nome === lug.dataset.lugar);
      if (l) { marcarPonto([l.lat, l.lon], l.nome); mapa.panTo([l.lat, l.lon]); }
      return;
    }
    const urg = e.target.closest(".urg-barra [data-urg]");
    if (urg) { estado.urg = estado.urg === +urg.dataset.urg ? null : +urg.dataset.urg; return atualizar(); }
    const tema = e.target.closest(".tema");
    if (tema) { estado.cat = estado.cat === tema.dataset.cat ? null : tema.dataset.cat; estado.qrTema = null; return atualizar(); }
    if (e.target.closest("#mais-temas")) { estado.todosTemas = !estado.todosTemas; return desenharGaveta(); }
    if (e.target.closest("#limpar-filtro")) { estado.cat = estado.urg = null; return atualizar(); }
    const ord = e.target.closest("[data-ordem]");
    if (ord) {
      estado.ordem = ord.dataset.ordem;
      document.querySelectorAll("[data-ordem]").forEach(b => b.setAttribute("aria-selected", b === ord));
      return desenharGaveta();
    }
    const env = e.target.closest("[data-compartilhar]");
    if (env) {
      const d = estado.demandas.find(x => x.id === env.dataset.compartilhar); if (!d) return;
      const ap = d.apoios || 0;
      return compartilhar(`Apoie esta demanda em ${BAIRRO[d.bairro]?.nome}, ${MUN[d.mun]?.nome}: "${d.titulo}". ${ap ? `${plural(ap, "pessoa já apoiou", "pessoas já apoiaram")}.` : "Seja a primeira pessoa a apoiar."}`, linkDemanda(d));
    }
    const st = e.target.closest("[data-stories]");
    if (st) {
      const doLugar = noEscopo(estado.demandas).filter(d => !d.exemplo);
      const abertas = doLugar.filter(d => d.situacao !== "resolvida")
        .sort((a, b) => (b.apoios || 0) - (a.apoios || 0) || new Date(b.criada_em) - new Date(a.criada_em));
      const ap = doLugar.reduce((s, d) => s + (d.apoios || 0), 0);
      const lugar = estado.bairro ? BAIRRO[estado.bairro].nome : estado.mun ? MUN[estado.mun].nome : "Grande Vitória";
      const numeros = [estado.bairro && MUN[estado.mun].nome, plural(doLugar.length, "demanda", "demandas"), ap && plural(ap, "apoio", "apoios")].filter(Boolean).join(" · ");
      const texto = st.innerHTML; st.disabled = true; st.textContent = "Gerando imagem…";
      try {
        const r = await window.Stories.compartilhar({
          kicker: "O que falta em", lugar, numeros,
          demandas: abertas.map(d => ({ icone: (CAT[d.categoria] || CAT.outros).icone, titulo: d.titulo, apoios: d.apoios || 0 })),
          link: estado.bairro ? linkBairro(estado.bairro) : `${URL_SITE}${estado.mun ? `#m=${estado.mun}` : ""}`,
          arquivo: `demanda-jovem-${semAcento(lugar).replace(/[^a-z0-9]+/g, "-")}.png`
        });
        if (r === "baixado") toast("Imagem baixada! Poste nos Stories e marque @demandajovem.");
      } catch { toast("Não deu para gerar a imagem agora. Tente de novo."); }
      st.disabled = false; st.innerHTML = texto;
      return;
    }
    if (e.target.closest("[data-chamar]")) {
      const nome = BAIRRO[estado.bairro].nome, ap = noEscopo(estado.demandas).reduce((s, d) => s + (d.apoios || 0), 0);
      return compartilhar(`Bora ajudar ${nome} a bater a meta de ${META_BAIRRO} apoios no Observatório Demanda Jovem? Já são ${ap}. Veja o que falta no bairro e apoie:`, linkBairro(estado.bairro));
    }
    const den = e.target.closest("[data-denunciar]");
    if (den) { abrirDenuncia(den.dataset.denunciar); return; }
    const bt = e.target.closest("[data-apoiar]");
    if (bt) {
      const id = bt.dataset.apoiar, tirar = window.Banco.jaApoiei(id);
      bt.disabled = true;
      try {
        // clicou de novo? tira o apoio
        const r = tirar ? await window.Banco.desapoiar(id) : await window.Banco.apoiar(id);
        const d = estado.demandas.find(x => x.id === id);
        const antes = d?.apoios || 0;
        // o banco devolve o total certo (conta apoios de outras pessoas também)
        if (d) d.apoios = typeof r?.apoios === "number" ? r.apoios : Math.max(0, (d.apoios || 0) + (tirar ? -1 : 1));
        // muitos apoios sobem a urgência: o banco devolve a urgência nova
        if (d && r?.urgencia) { d.urgencia = r.urgencia; d.urgencia_motivo = r.urgencia_motivo; }
        // passou de um marco (10, 25) ou bateu a meta (50) com este apoio?
        const marco = !tirar && d ? MARCOS.filter(m => antes < m && d.apoios >= m).pop() : null;
        if (marco === META && d && !d.meta_em) d.meta_em = new Date().toISOString();
        contadores(); desenharGaveta();
        $(`[data-apoiar="${CSS.escape(id)}"]`)?.classList.add(tirar ? "solta" : "pulsa");
        if (marco === META) { festaMeta(id); toast("🎉 Meta batida! Esta demanda vai para a ouvidoria da prefeitura."); }
        else if (marco) { $(`.card[data-id="${CSS.escape(id)}"] .marco.ok:nth-of-type(${MARCOS.indexOf(marco) + 1})`)?.classList.add("acende"); toast(`✨ ${marco} apoios! Faltam ${META - d.apoios} para a meta.`); }
        else toast(tirar ? "Apoio retirado." : "Apoio registrado! Juntos a gente pesa mais.");
      } catch (e) { toast(e?.amigavel || "Não deu agora. Tente de novo."); bt.disabled = false; }
      return;
    }
    const ler = e.target.closest("[data-ler]");
    if (ler) {
      const card = ler.closest(".card"), aberto = card.classList.toggle("expandido");
      const did = card.dataset.id;
      aberto ? estado.expandidos.add(did) : estado.expandidos.delete(did);
      ler.setAttribute("aria-expanded", aberto);
      ler.textContent = aberto ? "Mostrar menos" : card.querySelector(".tempo-detalhe") ? "Ler tudo e ver a linha do tempo" : "Ler tudo";
      return;
    }
    const card = e.target.closest(".card");
    if (card && card.dataset.bairro !== estado.bairro) abrirBairro(card.dataset.bairro);
  });

  // Passar o mouse num cartão acende o bairro no mapa
  $("#lista-demandas").addEventListener("mouseover", e => {
    const card = e.target.closest(".card"); if (!card) return;
    const b = BAIRRO[card.dataset.bairro];
    if (b && mapa.hasLayer(b.layer)) b.layer.setStyle({ weight: 4, color: "#C6A15B" });
  });
  $("#lista-demandas").addEventListener("mouseout", e => {
    const card = e.target.closest(".card"); if (!card) return;
    if (BAIRRO[card.dataset.bairro] && mapa.hasLayer(BAIRRO[card.dataset.bairro].layer)) pintarBairro(card.dataset.bairro);
  });

  // Celular: puxar a gaveta
  $("#gaveta-alca").onclick = () => $("#gaveta").classList.toggle("aberta");
  // no celular, tocar no topo da gaveta fechada também abre
  $(".g-topo").addEventListener("click", e => {
    const g = $("#gaveta");
    if (!g.classList.contains("aberta") && !e.target.closest("button, a")) g.classList.add("aberta");
  });

  // Rola a gaveta até um elemento (a lista de demandas ou um card)
  // No celular o painel fica embaixo do mapa, na própria página: rola a página até ele
  const celular = () => matchMedia("(max-width: 900px)").matches;
  function rolarGaveta(el) {
    if (el && celular()) {
      const y = el.getBoundingClientRect().top + scrollY - ($(".topo")?.offsetHeight || 64) - 12;
      return window.scrollTo({ top: y, behavior: SEM_ANIM ? "instant" : "smooth" });
    }
    const rolo = $(".gaveta-rolagem");
    if (el && rolo) rolo.scrollTo({ top: rolo.scrollTop + el.getBoundingClientRect().top - rolo.getBoundingClientRect().top - 12, behavior: "instant" });
  }
  // "Ver as demandas": abre a gaveta já na lista
  function verDemandas() {
    $("#gaveta").classList.add("aberta");
    setTimeout(() => rolarGaveta($(".g-lista")), 350);
  }
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-ver-demandas]")) return;
    const daCapa = e.target.closest(".hero-painel");
    if (daCapa && (estado.mun || estado.bairro)) abrirRegiao();
    if (daCapa && !celular()) irAoMapa();
    verDemandas();
  });

  /* ---------- Números do topo ---------- */
  function animarNumero(el, alvo) {
    const de = +el.textContent || 0, t0 = performance.now();
    const passo = t => {
      const p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(de + (alvo - de) * e);
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  function contadores() {
    const d = estado.demandas, nb = new Set(d.map(x => x.bairro)).size;
    const ap = d.reduce((s, x) => s + (x.apoios || 0), 0), urg = d.filter(x => x.urgencia === 4 && x.situacao !== "resolvida").length;
    const res = d.filter(x => x.situacao === "resolvida").length;
    animarNumero($("#n-total"), d.length);
    // Meta de lançamento: 100, depois 250, 500, 1000…
    const meta = [100, 250, 500, 1000, 2500, 5000].find(m => d.length < m) || 10000;
    $("#hp-meta").textContent = $("#hp-meta-txt").textContent = meta;
    $("#hp-barra").style.width = `${Math.max(2, d.length / meta * 100)}%`;
    $("#hp-trilho").setAttribute("aria-valuemax", meta); $("#hp-trilho").setAttribute("aria-valuenow", d.length);
    // As 3 mais recentes, para quem chega ver que tem gente participando
    const ult = [...d].sort((a, b) => new Date(b.criada_em) - new Date(a.criada_em)).slice(0, 3);
    $("#hp-ultimas").innerHTML = !ult.length ? `<li class="hp-vazia">A primeira pode ser a sua.</li>` : ult.map(x => {
      const c = CAT[x.categoria] || CAT.outros;
      return `<li><button data-hero-demanda="${esc(x.id)}"><span class="hpu-ic" aria-hidden="true">${c.icone}</span><span class="hpu-txt"><b>${esc(x.titulo)}</b><small>${esc(BAIRRO[x.bairro]?.nome || "")} · ${tempo(x.criada_em)}</small></span></button></li>`;
    }).join("");
    // frase com singular/plural certo e sem "0 apoios. 0 são urgentes." no começo
    $("#hero-resumo").innerHTML = !d.length
      ? "demandas por enquanto. A primeira pode ser a sua."
      : `${d.length === 1 ? "demanda" : "demandas"} em <b>${nb}</b> ${nb === 1 ? "bairro" : "bairros"} da Grande Vitória` +
        (ap ? `, com <b>${ap}</b> ${ap === 1 ? "apoio" : "apoios"}.` : ".") +
        (urg ? ` <b class="rosa">${urg}</b> ${urg === 1 ? "é urgente" : "são urgentes"}.` : "") +
        (res ? ` <b>${res}</b> já ${res === 1 ? "foi resolvida" : "foram resolvidas"}.` : "");
  }

  // Filtro por tema em cima do mapa: tocar num tema acende só os bairros com esse problema
  function desenharTemasMapa() {
    const cont = contarPor(estado.demandas.filter(d => d.situacao !== "resolvida"), "categoria");
    const temas = Object.keys(cont).filter(c => CAT[c]).sort((a, b) => cont[b] - cont[a]);
    const el = $("#temas-mapa");
    el.hidden = temas.length < 2;
    el.innerHTML = `<button type="button" data-tema-mapa="" aria-pressed="${!estado.cat}">Todos</button>` +
      temas.map(c => `<button type="button" data-tema-mapa="${c}" aria-pressed="${estado.cat === c}" title="${esc(CAT[c].nome)}"><span aria-hidden="true">${CAT[c].icone}</span> ${esc(CAT[c].nome.startsWith("Meio") ? "Meio ambiente" : CAT[c].nome.split(" ")[0])}</button>`).join("");
  }
  $("#temas-mapa").addEventListener("click", e => {
    const b = e.target.closest("[data-tema-mapa]"); if (!b) return;
    estado.cat = b.dataset.temaMapa && estado.cat !== b.dataset.temaMapa ? b.dataset.temaMapa : null;
    mapa.closePopup();
    atualizar();
    if (estado.cat) toast(`Mostrando só ${CAT[estado.cat].icone} ${CAT[estado.cat].nome}.`);
  });

  function atualizar() {
    desenharTemasMapa();
    desenharMascara(); desenharMapa(); desenharTrilha(); desenharGaveta(); atualizarRotulos();
    const hash = estado.bairro ? `#b=${estado.bairro}` : estado.mun ? `#m=${estado.mun}` : "#mapa";
    history.replaceState(null, "", location.pathname + location.search + hash);
  }

  /* ---------- Formulário em passos ---------- */
  const dlg = $("#form-dialog");
  const form = { passo: 1, categoria: null };
  const fMun = $("#f-mun"), fBairro = $("#f-bairro");

  fMun.innerHTML = `<option value="">Escolha o município</option>` + ORDEM_MUN.map(id => `<option value="${id}">${esc(MUN[id].nome)}</option>`).join("");
  function preencherBairros(mun, sel) {
    const bs = Object.entries(BAIRRO).filter(([, b]) => b.mun === mun).sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt"));
    const op = ([id, b]) => `<option value="${id}" ${id === sel ? "selected" : ""}>${esc(b.nome)}</option>`;
    const reg = bs.filter(([, b]) => b.regiao);
    fBairro.innerHTML = `<option value="">${mun ? "Escolha o bairro" : "Escolha primeiro o município"}</option>` +
      bs.filter(([, b]) => !b.regiao).map(op).join("") +
      (reg.length ? `<optgroup label="Fora dos bairros (zona rural e outras áreas)">${reg.map(op).join("")}</optgroup>` : "");
    fBairro.disabled = !mun;
  }
  fMun.onchange = () => { preencherBairros(fMun.value); validar(); };
  fBairro.onchange = validar;

  $("#f-categorias").innerHTML = categorias.map(c =>
    `<button type="button" class="cat-op" role="radio" aria-checked="false" data-cat="${c.id}"><span>${c.icone}</span>${esc(c.nome)}</button>`).join("");
  $("#f-categorias").addEventListener("click", e => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    form.categoria = b.dataset.cat;
    document.querySelectorAll(".cat-op").forEach(x => x.setAttribute("aria-checked", x === b));
    validar();
    setTimeout(() => irPara(3), 280); // avança sozinho: fica mais fluido
  });

  // Escolhas em "chips" (passo 4): "desde" é uma só, "afetados" pode ser vários
  $("#f-desde").addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    const ja = b.getAttribute("aria-checked") === "true";
    document.querySelectorAll("#f-desde .chip").forEach(x => x.setAttribute("aria-checked", "false"));
    b.setAttribute("aria-checked", String(!ja));
  });
  $("#f-afetados").addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
  });

  // Filtro: palavrões, dados pessoais e spam (regras em js/moderacao.js)
  const camposTexto = () => ({
    titulo: $("#f-titulo").value, descricao: $("#f-descricao").value,
    referencia: $("#f-referencia").value, sugestao: $("#f-sugestao").value, bairro: fBairro.value
  });
  const AVISO_PADRAO = {
    "#aviso-privacidade": "🔒 Tudo aqui fica <b>público</b>. Não escreva nomes, telefones, e-mails, documentos ou endereços de pessoas.",
    "#aviso-detalhes": "🛡️ Antes de publicar, o texto passa por um filtro que barra palavrões, dados pessoais e spam."
  };
  let checagem = { ok: true };
  function moderar() {
    checagem = window.Moderacao.checar(camposTexto(), estado.demandas);
    const alvo = form.passo === 4 ? "#aviso-detalhes" : "#aviso-privacidade";
    Object.entries(AVISO_PADRAO).forEach(([sel, txt]) => {
      const el = $(sel), erro = sel === alvo && !checagem.ok;
      el.classList.toggle("alerta", erro);
      el.innerHTML = erro ? `<b>⚠️ Ajuste antes de seguir:</b><ul>${checagem.motivos.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : txt;
    });
  }
  ["#f-titulo", "#f-descricao", "#f-referencia", "#f-sugestao"].forEach(s => $(s).addEventListener("input", () => {
    $("#f-contador").textContent = $("#f-descricao").value.length;
    clearTimeout(moderar._t); moderar._t = setTimeout(() => { moderar(); validar(); sugerir(); }, 250);
  }));

  /* ---------- Sugestões enquanto escreve (js/sugestoes.js) ---------- */
  // 1. já existe algo parecido? melhor apoiar do que repetir
  // 2. o texto parece de outro tema? sugere trocar
  function sugerir() {
    const titulo = $("#f-titulo").value.trim(), descricao = $("#f-descricao").value.trim();
    const box = $("#f-parecidas"), boxTema = $("#f-tema-sugerido");
    const parecidas = titulo.length >= 4 ? window.Sugestoes.parecidas({ titulo, descricao, mun: fMun.value, bairro: fBairro.value, categoria: form.categoria }, estado.demandas) : [];
    box.hidden = !parecidas.length;
    if (parecidas.length) box.innerHTML = `<p><b>👀 Já existe algo parecido por aqui.</b> Apoiar a mesma demanda dá mais força do que repetir.</p>
      <ul>${parecidas.map(d => {
        const ja = window.Banco.jaApoiei(d.id);
        return `<li><span><b>${esc(d.titulo)}</b><small>${esc(BAIRRO[d.bairro]?.nome || "")} · ${plural(d.apoios || 0, "apoio", "apoios")}</small></span>
          ${ja ? `<em>✓ Você já apoia</em>` : `<button type="button" class="btn-mini" data-apoiar-parecida="${esc(d.id)}">✋ Apoiar esta</button>`}</li>`;
      }).join("")}</ul><p class="sugestao-nota">Se for outro problema, é só continuar.</p>`;

    // sugere trocar quando o texto tem mais pistas de outro tema do que do tema escolhido
    const t = window.Sugestoes.tema(`${titulo} ${descricao}`, form.categoria);
    const trocar = t && t.categoria !== form.categoria && t.forca > t.doAtual;
    boxTema.hidden = !trocar;
    if (trocar) boxTema.innerHTML = `<p>💡 Parece ser de <b>${CAT[t.categoria].icone} ${esc(CAT[t.categoria].nome)}</b>${form.categoria ? `, não de ${esc(CAT[form.categoria].nome)}` : ""}.</p>
      <button type="button" class="btn-mini" data-trocar-tema="${t.categoria}">Trocar tema</button>`;
  }
  $("#f-tema-sugerido").addEventListener("click", e => {
    const b = e.target.closest("[data-trocar-tema]"); if (!b) return;
    form.categoria = b.dataset.trocarTema;
    document.querySelectorAll(".cat-op").forEach(x => x.setAttribute("aria-checked", x.dataset.cat === form.categoria));
    toast(`Tema trocado para ${CAT[form.categoria].nome}.`);
    sugerir(); validar();
  });
  // "Apoiar esta" no formulário (parecidas pelo texto ou "já pediram perto"): apoia, fecha e mostra o card
  const apoiarDoForm = async e => {
    const b = e.target.closest("[data-apoiar-parecida]"); if (!b) return;
    const id = b.dataset.apoiarParecida, d = estado.demandas.find(x => x.id === id);
    b.disabled = true;
    try {
      const r = await window.Banco.apoiar(id);
      if (d) {
        d.apoios = typeof r?.apoios === "number" ? r.apoios : (d.apoios || 0) + 1;
        if (r?.urgencia) { d.urgencia = r.urgencia; d.urgencia_motivo = r.urgencia_motivo; }
      }
      dlg.close();
      estado.expandidos.add(id); estado.novaId = id;
      if (d) abrirBairro(d.bairro);
      contadores();
      setTimeout(() => rolarGaveta(document.querySelector(".card.nova")), 700);
      setTimeout(() => { if (estado.novaId === id) estado.novaId = null; }, 6000);
      toast("Apoio registrado! Juntos a gente pesa mais.");
    } catch (err) { toast(err?.amigavel || "Não deu para apoiar agora. Tente de novo."); b.disabled = false; }
  };
  $("#f-parecidas").addEventListener("click", apoiarDoForm);
  $("#perto-lista").addEventListener("click", apoiarDoForm);

  function passoValido(p) {
    if (p === 1) return fMun.value && fBairro.value;
    if (p === 2) return !!form.categoria;
    if (p === 3) return $("#f-titulo").value.trim().length >= 5 && checagem.ok;
    if (p === 4) return checagem.ok;
    return true;
  }
  function validar() {
    const ok = passoValido(form.passo);
    $("#btn-proximo").disabled = !ok;
    // diz o que falta, em vez de só deixar o botão apagado
    let falta = [];
    if (!ok && form.passo === 1) falta = [!fMun.value && "a cidade", !fBairro.value && "o bairro"];
    if (!ok && form.passo === 3) falta = [$("#f-titulo").value.trim().length < 5 && "um título (5 letras ou mais)"];
    falta = falta.filter(Boolean);
    $("#falta").textContent = falta.length && checagem.ok ? `Para continuar, falta ${falta.join(" e ")}.` : "";
  }

  // Já pediram isso aqui perto? Mesmo tema, no bairro escolhido ou nos vizinhos, ainda não resolvido
  function pedidosPerto(bairro, cat) {
    if (!bairro || !cat || !BAIRRO[bairro]) return [];
    const viz = new Set(vizinhosDe(bairro));
    return estado.demandas
      .filter(d => d.categoria === cat && !d.exemplo && d.situacao !== "resolvida" && (d.bairro === bairro || viz.has(d.bairro)))
      .sort((a, b) => (b.bairro === bairro) - (a.bairro === bairro) || (b.apoios || 0) - (a.apoios || 0))
      .slice(0, 3);
  }
  function desenharPerto(lista) {
    const b = fBairro.value, nome = BAIRRO[b]?.nome || "seu bairro", cat = CAT[form.categoria];
    const aqui = lista.filter(d => d.bairro === b).length;
    $("#perto-titulo").textContent = aqui ? `Já pediram isso em ${nome}` : "Já pediram isso aqui perto";
    $("#perto-sub").innerHTML = `${lista.length === 1 ? "Tem uma demanda aberta" : `Tem ${lista.length} demandas abertas`} de <b>${cat.icone} ${esc(cat.nome)}</b> ${aqui === lista.length ? "no bairro" : aqui ? "no bairro e nos vizinhos" : "em bairros vizinhos"}. Apoiar o que já existe junta força: chega mais rápido aos ${META} apoios e vai para a prefeitura.`;
    $("#perto-lista").innerHTML = lista.map(d => {
      const ja = window.Banco.jaApoiei(d.id), ap = d.apoios || 0;
      return `<li class="perto-item">
        <div class="perto-topo"><b>${esc(d.titulo)}</b>${seloEtapa(d)}</div>
        <small>${d.bairro === b ? "📍 Neste bairro" : `📍 ${esc(BAIRRO[d.bairro]?.nome || "")} <i>· vizinho</i>`} · ${tempo(d.criada_em)}</small>
        <div class="perto-meta" role="img" aria-label="${ap} de ${META} apoios"><i style="width:${Math.min(100, ap / META * 100)}%"></i></div>
        <div class="perto-rodape"><span><b>${ap}</b> de ${META} apoios</span>
          ${ja ? `<em>✓ Você já apoia</em>` : `<button type="button" class="btn-mini btn-mini-ouro" data-apoiar-parecida="${esc(d.id)}">✋ Apoiar esta</button>`}</div>
      </li>`;
    }).join("");
  }

  function irPara(p) {
    // indo escrever (passo 3) com bairro e tema escolhidos: antes mostra o que já pediram perto (uma vez por bairro+tema)
    if (p === 3) {
      const chave = `${fBairro.value}|${form.categoria}`;
      const perto = form.pertoVisto === chave ? [] : pedidosPerto(fBairro.value, form.categoria);
      if (perto.length) { form.pertoVisto = chave; desenharPerto(perto); p = 6; }
    }
    form.passo = p;
    document.querySelectorAll(".passo").forEach(el => el.hidden = +el.dataset.passo !== p);
    // Registro rápido: são 3 passos. "Detalhes" (passo 4) é opcional. O 6 ("já pediram perto") fica entre o 2 e o 3.
    $("#barra-progresso").style.width = `${(p === 6 ? 2.5 : Math.min(p, 3)) / 3 * 100}%`;
    $("#modal-rodape").hidden = p === 5;
    $("#btn-anterior").style.visibility = p === 1 ? "hidden" : "visible";
    $("#btn-proximo").textContent = p === 6 ? "É diferente, registrar nova" : p >= 3 ? "Publicar demanda" : "Continuar";
    $("#btn-proximo").classList.toggle("btn-contorno-escuro", p === 6);
    $("#btn-proximo").classList.toggle("btn-escuro", p !== 6);
    $("#btn-detalhes").hidden = p !== 3;
    $("#passo-n").textContent = p === 6 ? "Antes de escrever" : p <= 3 ? `Passo ${p} de 3` : p === 4 ? "Detalhes (opcional)" : "Pronto!";
    moderar(); validar();
    if (p === 3) sugerir();
    const foco = document.querySelector(`.passo[data-passo="${p}"] [tabindex="-1"], .passo[data-passo="${p}"] select, .passo[data-passo="${p}"] input, .passo[data-passo="${p}"] button`);
    foco?.focus({ preventScroll: true });
    $("#form-demanda").scrollTop = 0;
  }

  function abrirForm(cat) {
    $("#form-demanda").reset();
    form.categoria = null; form.pertoVisto = null;
    document.querySelectorAll(".cat-op, #f-desde .chip").forEach(x => x.setAttribute("aria-checked", "false"));
    // veio de um tema da capa: o tema já fica escolhido
    if (typeof cat === "string" && CAT[cat]) {
      form.categoria = cat;
      $(`.cat-op[data-cat="${cat}"]`)?.setAttribute("aria-checked", "true");
    }
    document.querySelectorAll("#f-afetados .chip").forEach(x => x.setAttribute("aria-pressed", "false"));
    $("#f-contador").textContent = "0";
    $("#f-parecidas").hidden = $("#f-tema-sugerido").hidden = true;
    $("#festa").classList.remove("acende");
    fMun.value = estado.mun || "";
    preencherBairros(estado.mun, estado.bairro);
    irPara(estado.bairro ? (form.categoria ? 3 : 2) : 1);
    dlg.showModal();
    window.Robo.preparar($("#f-robo"));
  }
  document.querySelectorAll("[data-abrir-form]").forEach(b => b.addEventListener("click", () => abrirForm()));
  $("#btn-fechar").onclick = () => dlg.close();
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  $("#btn-anterior").onclick = () => irPara(form.passo === 6 ? 2 : Math.max(1, form.passo - 1));
  $("#btn-detalhes").onclick = () => { if (passoValido(3)) irPara(4); else toast("Escreva o título e escolha a urgência primeiro."); };

  // "Usar onde estou agora": acha o bairro pelo GPS (a localização não é guardada)
  $("#f-perto").onclick = () => {
    if (!navigator.geolocation) return toast("Seu navegador não permite achar a localização.");
    const bt = $("#f-perto"), txt = bt.textContent;
    bt.disabled = true; bt.textContent = "📍 Procurando…";
    const fim = () => { bt.disabled = false; bt.textContent = txt; };
    navigator.geolocation.getCurrentPosition(pos => {
      fim();
      const id = bairroDoPonto([pos.coords.longitude, pos.coords.latitude]);
      if (!id) return toast("Parece que você está fora da Grande Vitória. Escolha o bairro na lista.");
      fMun.value = BAIRRO[id].mun; preencherBairros(BAIRRO[id].mun, id); validar();
      toast(`Achamos: ${BAIRRO[id].nome}, ${MUN[BAIRRO[id].mun].nome}. Confira e continue.`);
    }, () => { fim(); toast("Não deu para pegar sua localização. Escolha o bairro na lista."); }, { timeout: 10000, maximumAge: 60000 });
  };

  // Animação de publicação: brilho, anéis, confete nas cores do Demanda Jovem
  function festejar() {
    const festa = $("#festa");
    festa.querySelectorAll(".confete").forEach(c => c.remove());
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const cores = ["#C6A15B", "#E4D3AE", "#4F7F8A", "#8DC3E8", "#F0A5C0", "#123C44"];
      for (let i = 0; i < 46; i++) {
        const c = document.createElement("i");
        const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 170;
        c.className = "confete" + (i % 3 === 0 ? " redondo" : "");
        c.style.cssText = `--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 40}px;--r:${Math.random() * 720 - 360}deg;--d:${(Math.random() * .25).toFixed(2)}s;background:${cores[i % cores.length]}`;
        festa.appendChild(c);
      }
    }
    festa.classList.remove("acende"); void festa.offsetWidth; festa.classList.add("acende");
  }

  // Meta batida: o card brilha, o selo aparece e voa confete nas cores do Demanda Jovem
  function festaMeta(id) {
    const card = document.querySelector(`.card[data-id="${CSS.escape(id)}"]`); if (!card) return;
    card.classList.remove("festa-meta"); void card.offsetWidth; card.classList.add("festa-meta");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const caixa = document.createElement("div");
      caixa.className = "confete-card"; caixa.setAttribute("aria-hidden", "true");
      const cores = ["#C6A15B", "#E4D3AE", "#4F7F8A", "#8DC3E8", "#F0A5C0", "#123C44"];
      for (let i = 0; i < 34; i++) {
        const c = document.createElement("i"), ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 120;
        c.className = "confete" + (i % 3 === 0 ? " redondo" : "");
        c.style.cssText = `--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 50}px;--r:${Math.random() * 720 - 360}deg;--d:${(Math.random() * .2).toFixed(2)}s;background:${cores[i % cores.length]}`;
        caixa.appendChild(c);
      }
      card.appendChild(caixa);
      setTimeout(() => caixa.remove(), 2200);
    }
    setTimeout(() => card.classList.remove("festa-meta"), 2600);
  }

  /* ---------- Denunciar: escolhe o motivo, vai para a moderação ---------- */
  const dlgDen = $("#denuncia-dialog"), formDen = $("#form-denuncia");
  let denId = null;
  function abrirDenuncia(id) {
    const d = estado.demandas.find(x => x.id === id); if (!d) return;
    denId = id;
    formDen.reset();
    $("#den-qual").textContent = `“${d.titulo}” · ${BAIRRO[d.bairro]?.nome || ""}`;
    $("#den-enviar").disabled = true; $("#den-falta").textContent = "";
    dlgDen.showModal();
    window.Robo.preparar($("#den-robo"));
  }
  formDen.addEventListener("change", () => { $("#den-enviar").disabled = !formDen.motivo.value; });
  dlgDen.addEventListener("click", e => { if (e.target === dlgDen || e.target.closest("[data-den-fechar]")) dlgDen.close(); });
  formDen.addEventListener("submit", async e => {
    e.preventDefault();
    const motivo = formDen.motivo.value; if (!motivo || !denId) return;
    const detalhe = $("#den-detalhe").value.trim(), bt = $("#den-enviar");
    bt.disabled = true; bt.textContent = "Enviando…"; $("#den-falta").textContent = "";
    try {
      const robo = await window.Robo.token($("#den-robo"));
      if (window.Robo.ligado && !robo) throw { amigavel: "Falta a verificação de segurança. Espere um instante e tente de novo." };
      const saiu = await window.Banco.denunciar(denId, { motivo, detalhe }, robo);
      if (saiu) estado.demandas = estado.demandas.filter(x => x.id !== denId);
      dlgDen.close();
      contadores(); atualizar();
      toast(saiu ? "Obrigado. Essa demanda saiu do ar até a equipe revisar." : "Denúncia recebida. A equipe vai revisar. Obrigado por cuidar do mapa.");
    } catch (err) {
      $("#den-falta").textContent = err?.amigavel || "Não deu para denunciar agora. Tente de novo.";
      bt.disabled = false;
    }
    bt.textContent = "Enviar denúncia";
  });

  /* ---------- "Como funciona": da meta à resposta ---------- */
  const dlgComo = $("#como-dialog");
  function abrirComo() { dlgComo.showModal(); }
  document.querySelectorAll("[data-como]").forEach(b => b.addEventListener("click", e => { if (!e.target.closest("#gaveta")) abrirComo(); }));
  $("#como-fechar").onclick = () => dlgComo.close();
  dlgComo.addEventListener("click", e => { if (e.target === dlgComo || e.target.closest("[data-como-fechar]")) dlgComo.close(); });
  $("#como-meta").textContent = META;

  let ultima = null;
  $("#btn-proximo").onclick = async () => {
    if (!passoValido(form.passo)) return;
    if (form.passo === 6) return irPara(3);  // "É diferente, registrar nova"
    if (form.passo < 3) return irPara(form.passo === 1 && form.categoria ? 3 : form.passo + 1);
    moderar();
    if (!checagem.ok) return validar();
    if (!window.Moderacao.podeEnviar()) return toast("Você já enviou várias demandas agora. Espere uns minutos e tente de novo.");
    $("#btn-proximo").disabled = true;
    try {
      const robo = await window.Robo.token($("#f-robo"));
      if (window.Robo.ligado && !robo) throw { amigavel: "Falta a verificação de segurança. Espere um instante e tente de novo." };
      const afetados = [...document.querySelectorAll('#f-afetados .chip[aria-pressed="true"]')].map(b => b.textContent).join(", ");
      ultima = await window.Banco.salvar({
        mun: fMun.value, bairro: fBairro.value, categoria: form.categoria,
        titulo: $("#f-titulo").value.trim(), descricao: $("#f-descricao").value.trim(),
        desde: $('#f-desde .chip[aria-checked="true"]')?.textContent || "", afetados,
        referencia: $("#f-referencia").value.trim(), sugestao: $("#f-sugestao").value.trim(),
        perfil: $("#f-perfil").value
      }, robo);
      window.Moderacao.registrarEnvio();
      estado.demandas.push(ultima);
      desenharMinhas();
      estado.novaId = ultima.id; estado.novaBairro = ultima.bairro;
      setTimeout(() => { estado.novaId = estado.novaBairro = null; }, 8000);
      contadores(); atualizar();
      if (estado.bairro !== ultima.bairro) abrirBairro(ultima.bairro);
      $("#festa-bairro").textContent = BAIRRO[ultima.bairro]?.nome || "seu bairro";
      const fu = $("#festa-urg"), uu = URG[ultima.urgencia];
      fu.hidden = !(uu && ultima.urgencia_motivo);
      if (!fu.hidden) fu.innerHTML = `<details><summary>Urgência calculada: <b>${uu.nome}</b>. Ver como</summary>${explicarUrgencia(ultima)}<p class="urg-nota">Só você vê esta explicação.</p></details>`;
      irPara(5);
      festejar();
    } catch (e) {
      toast(e?.amigavel || "Não foi possível salvar. Verifique a internet e tente de novo.");
      validar();
    }
  };
  $("#btn-ver-mapa").onclick = () => { dlg.close(); if (ultima) abrirBairro(ultima.bairro); $("#mapa").scrollIntoView({ behavior: "smooth" }); };
  $("#btn-compartilhar").onclick = () => compartilhar(
    ultima ? `Registrei uma demanda em ${BAIRRO[ultima.bairro].nome}: "${ultima.titulo}". Apoie também no Observatório Demanda Jovem!` : "Observatório Demanda Jovem: o que falta no seu bairro?",
    ultima ? linkDemanda(ultima) : URL_SITE);

  /* ---------- Dados abertos (CSV) ---------- */
  $("#btn-exportar").onclick = () => {
    const linhas = [["municipio", "bairro", "categoria", "urgencia", "titulo", "descricao", "desde", "afetados", "referencia", "sugestao", "perfil", "apoios", "criada_em", "etapa", "orgao", "protocolo", "enviada_em", "resposta", "respondida_em", "resolvida_em", "exemplo"]];
    noEscopo(filtradas()).forEach(d => linhas.push([MUN[d.mun]?.nome, BAIRRO[d.bairro]?.nome, CAT[d.categoria]?.nome, URG[d.urgencia]?.nome,
      d.titulo, d.descricao, d.desde, d.afetados, d.referencia, d.sugestao, d.perfil, d.apoios || 0, d.criada_em,
      ETAPAS[etapa(d)].nome, d.orgao, d.protocolo, d.enviada_em, d.resposta, d.respondida_em, d.resolvida_em, d.exemplo ? "sim" : "não"]));
    const csv = "﻿" + linhas.map(l => l.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })),
      download: `demandas-grande-vitoria-${new Date().toISOString().slice(0, 10)}.csv`
    });
    a.click(); URL.revokeObjectURL(a.href);
  };


  $("#fontes").textContent = window.GEO.fonte + " Mapa base: Esri.";

  /* ---------- Início ---------- */
  // o mesmo filtro vale para o que chega do banco: o que escapar não aparece
  const limpa = d => d.exemplo || window.Moderacao.checar({ titulo: d.titulo, descricao: d.descricao, referencia: d.referencia, sugestao: d.sugestao }).ok;
  const temDenuncia = window.Banco.temDenuncia();
  try { estado.demandas = (await window.Banco.listar()).map(migrar).filter(limpa); }
  catch { toast("Não foi possível carregar as demandas."); }
  estado.denuncias = await temDenuncia;
  contadores();
  rotulosMun(true);
  // Abertura: um "pulso" da semana (prova social) embaixo da busca
  {
    const dias = n => estado.demandas.filter(d => Date.now() - new Date(d.criada_em) < n * 864e5);
    const janela = dias(7).length ? 7 : 30, rec = dias(janela);
    if (rec.length) {
      // mesmo critério do ranking da gaveta: demandas + apoios nos últimos 30 dias
      const pts = {};
      dias(30).forEach(d => { pts[d.bairro] = (pts[d.bairro] || 0) + 1 + (d.apoios || 0); });
      const [topo] = Object.entries(pts).sort((a, b) => b[1] - a[1]);
      $("#hero-pulso").innerHTML = `<i class="ponto-vivo" aria-hidden="true"></i><b>${plural(rec.length, "demanda nova", "demandas novas")}</b> ${janela === 7 ? "nesta semana" : "neste mês"}` +
        (topo && BAIRRO[topo[0]] ? ` · <button class="link-claro" data-hero-bairro="${topo[0]}">${esc(BAIRRO[topo[0]].nome)}</button> é o bairro mais ativo` : "");
      $("#hero-pulso").hidden = false;
    }
  }
  const irAoMapa = () => $("#mapa").scrollIntoView({ behavior: SEM_ANIM ? "instant" : "smooth" });

  // "Minhas demandas": quem registrou neste aparelho vê como estão e é avisado quando a situação muda.
  // Nada sai do aparelho: os ids e a última situação vista ficam só no localStorage.
  function desenharMinhas() {
    const minhas = estado.demandas.filter(d => window.Banco.minha(d.id));
    const el = $("#hero-minhas");
    el.hidden = !minhas.length;
    if (!minhas.length) return;
    const CHAVE_VISTAS = "dj_minhas_vistas_v1";
    const vistas = JSON.parse(localStorage.getItem(CHAVE_VISTAS) || "{}");
    const novidade = minhas.find(d => d.situacao && d.situacao !== "aberta" && vistas[d.id] !== d.situacao);
    const ap = minhas.reduce((s, d) => s + (d.apoios || 0), 0);
    el.classList.toggle("tem-novidade", !!novidade);
    el.innerHTML = novidade
      ? `<span aria-hidden="true">🔔</span><span><b>Novidade na sua demanda:</b> "${esc(novidade.titulo)}" agora está <b>${esc(SITUACAO[novidade.situacao].replace(/^\S+\s/, "").toLowerCase())}</b>.</span><span class="hm-seta" aria-hidden="true">→</span>`
      : `<span aria-hidden="true">📬</span><span>Você registrou <b>${plural(minhas.length, "demanda", "demandas")}</b>${ap ? `, com <b>${plural(ap, "apoio", "apoios")}</b>` : ""}. ${minhas.length === 1 ? "Veja como ela está" : "Veja como estão"}.</span><span class="hm-seta" aria-hidden="true">→</span>`;
  }
  desenharMinhas();
  $("#hero-minhas").addEventListener("click", () => {
    // marca as situações como vistas e abre a aba "Minhas" na Grande Vitória
    const vistas = JSON.parse(localStorage.getItem("dj_minhas_vistas_v1") || "{}");
    estado.demandas.filter(d => window.Banco.minha(d.id)).forEach(d => { vistas[d.id] = d.situacao || "aberta"; });
    localStorage.setItem("dj_minhas_vistas_v1", JSON.stringify(vistas));
    estado.ordem = "minhas";
    document.querySelectorAll("[data-ordem]").forEach(b => b.setAttribute("aria-selected", b.dataset.ordem === "minhas"));
    if (estado.mun || estado.bairro) abrirRegiao(); else atualizar();
    if (!celular()) irAoMapa();
    verDemandas();
    desenharMinhas();
  });
  $(".hero-painel").addEventListener("click", e => {
    const b = e.target.closest("[data-hero-bairro]"); if (b) { irAoMapa(); abrirBairro(b.dataset.heroBairro); }
    const dm = e.target.closest("[data-hero-demanda]");
    const d = dm && estado.demandas.find(x => x.id === dm.dataset.heroDemanda);
    if (d) {
      if (!celular()) irAoMapa();
      estado.expandidos.add(d.id); estado.novaId = d.id;
      abrirBairro(d.bairro);
      // vai direto ao card da demanda (no celular ela ficava escondida lá embaixo)
      setTimeout(() => rolarGaveta(document.querySelector(".card.nova")), 700);
      setTimeout(() => { if (estado.novaId === d.id) { estado.novaId = null; } }, 6000);
    }
  });

  // Temas na capa: atalho para registrar já com o tema escolhido
  $("#hero-temas").innerHTML = `<span class="ht-rotulo">Comece por um tema:</span>` +
    categorias.filter(c => c.id !== "outros").slice(0, 6).map(c => `<button type="button" class="ht" data-tema-capa="${c.id}"><span aria-hidden="true">${c.icone}</span>${esc(c.nome.split(" e ")[0])}</button>`).join("");
  $("#hero-temas").addEventListener("click", e => {
    const t = e.target.closest("[data-tema-capa]"); if (t) abrirForm(t.dataset.temaCapa);
  });

  // "Chame a sua galera"
  $("#btn-chamar-galera").onclick = () => compartilhar("Bora mostrar o que falta nos nossos bairros? No Observatório Demanda Jovem dá para registrar em 30 segundos e apoiar o que a galera já pediu:", URL_SITE);

  // Contorno da Grande Vitória desenhado no fundo da capa
  {
    const fs = window.GEO.municipios.features, aneis = [];
    fs.forEach(f => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).forEach(p => aneis.push(p[0])));
    const xs = aneis.flat().map(c => c[0]), ys = aneis.flat().map(c => c[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.cos((y0 + y1) / 2 * Math.PI / 180), W = (x1 - x0) * k, H = y1 - y0, esc_ = 1000 / Math.max(W, H);
    const pt = ([x, y]) => `${((x - x0) * k * esc_).toFixed(1)},${((y1 - y) * esc_).toFixed(1)}`;
    const svg = $("#hero-mapa");
    svg.setAttribute("viewBox", `0 0 ${(W * esc_).toFixed(0)} ${(H * esc_).toFixed(0)}`);
    svg.innerHTML = `<path d="${aneis.map(a => "M" + a.filter((_, i) => i % 2 === 0 || i === a.length - 1).map(pt).join("L") + "Z").join("")}"/>`;
  }
  // A busca da abertura leva para o mapa e já procura lá
  $("#hero-busca").addEventListener("submit", e => {
    e.preventDefault();
    irAoMapa();
    const q = $("#hero-q").value.trim(), campo = $("#busca");
    campo.value = q;
    setTimeout(() => {
      campo.focus({ preventScroll: true });
      if (!q) return;
      campo.dispatchEvent(new Event("input", { bubbles: true }));
      // nome exato ou um resultado só: já abre direto, sem precisar tocar de novo
      if (achados.length === 1 || (achados[0] && achados[0].chave.split(" ")[0] === semAcento(q) && achados[0].tipo !== "rua")) escolher(0);
    }, SEM_ANIM ? 0 : 450);
  });

  const h = location.hash;
  // link compartilhado (#d= demanda, #b= bairro, #m= cidade): já abre direto no mapa
  if (/^#[bmd]=/.test(h)) document.querySelector("#mapa").scrollIntoView({ behavior: "instant" });
  const dLink = h.startsWith("#d=") && estado.demandas.find(d => d.id === h.slice(3));
  if (dLink && BAIRRO[dLink.bairro]) {
    // destaca a demanda do link: aberta, no topo e brilhando por uns segundos
    estado.expandidos.add(dLink.id); estado.novaId = dLink.id;
    estado.ordem = dLink.situacao === "resolvida" ? "resolvidas" : "recentes";
    document.querySelectorAll("[data-ordem]").forEach(b => b.setAttribute("aria-selected", b.dataset.ordem === estado.ordem));
    abrirBairro(dLink.bairro);
    setTimeout(() => {
      rolarGaveta(document.querySelector(".card.nova"));
    }, 700);
    setTimeout(() => { estado.novaId = null; }, 8000);
  }
  else if (h.startsWith("#b=") && BAIRRO[h.slice(3)]) abrirBairro(h.slice(3));
  else if (h.startsWith("#m=") && MUN[h.slice(3)]) abrirMun(h.slice(3));
  else atualizar();

  // Ao vivo: a cada 20 segundos (só com a aba aberta na tela) busca o que mudou.
  // Demanda nova faz a bolinha do bairro pousar e aparece um aviso; apoios e situação atualizam sozinhos.
  {
    let buscando = false;
    const assinatura = d => [d.apoios || 0, d.urgencia, d.situacao, d.situacao_nota, d.protocolo, d.orgao, d.resposta, d.enviada_em, d.respondida_em, d.resolvida_em, d.meta_em].map(v => v ?? "").join("|");
    async function aoVivo() {
      if (document.hidden || buscando || $("#form-dialog")?.open) return;
      buscando = true;
      try {
        const novas = (await window.Banco.listar()).map(migrar).filter(limpa);
        const antes = new Map(estado.demandas.map(d => [d.id, d]));
        const chegaram = novas.filter(d => !antes.has(d.id));
        const mudou = chegaram.length || novas.length !== antes.size || novas.some(d => assinatura(d) !== assinatura(antes.get(d.id) || {}));
        if (!mudou) return;
        estado.demandas = novas;
        if (chegaram.length) {
          const d = chegaram[0];
          estado.novaBairro = d.bairro;
          setTimeout(() => { if (estado.novaBairro === d.bairro) { estado.novaBairro = null; desenharBolhas(); } }, 6000);
          if (!window.Banco.minha(d.id)) toast(`📍 Nova demanda em ${BAIRRO[d.bairro]?.nome || "um bairro"}: ${d.titulo}`);
        }
        atualizar(); contadores(); desenharMinhas();
      } catch { /* sem internet: tenta de novo na próxima */ }
      finally { buscando = false; }
    }
    setInterval(aoVivo, 20000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) aoVivo(); });
  }

  // App no celular: guarda o site para abrir rápido e com internet fraca (sw.js)
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });
  // Botão "Instalar no celular": Android/Chrome mostra o pedido do próprio sistema; iPhone recebe o passo a passo
  {
    const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (!instalado && iphone) document.querySelectorAll("[data-instalar]").forEach(b => b.hidden = false);
    addEventListener("appinstalled", () => document.querySelectorAll("[data-instalar]").forEach(b => b.hidden = true));
    document.addEventListener("click", async e => {
      if (!e.target.closest("[data-instalar]")) return;
      const pedido = window.pedidoInstalar;
      if (pedido) { pedido.prompt(); await pedido.userChoice; window.pedidoInstalar = null; return; }
      alert("Para instalar no iPhone:\n\n1. Toque no botão Compartilhar do Safari (o quadrado com a seta para cima).\n2. Escolha \"Adicionar à Tela de Início\".\n3. Toque em Adicionar.\n\nPronto: o Demanda Jovem vira um ícone no seu celular.");
    });
  }

  // Contador de visitas sem cookies (GoatCounter), só se houver código em config.js
  const contagem = (window.CONFIG.contagem || "").trim();
  if (/^[a-z0-9-]+$/i.test(contagem) && !/^(localhost|127\.)/.test(location.hostname)) {
    const s = document.createElement("script");
    s.async = true; s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${contagem}.goatcounter.com/count`;
    document.body.appendChild(s);
    $("#nota-contagem").hidden = false;
  }
})();
