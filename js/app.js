/* =========================================================
   Observatório Demanda Jovem: lógica do site
   1. Carrega municípios e bairros (dados/territorios.js)
   2. Mapa em tela cheia: busca, trilha, cidades, máscara, bolinhas
   3. Gaveta com o resumo do lugar, temas e cartões de demanda
   4. Formulário em passos
   ========================================================= */
(async function () {
  const { categorias, urgencias } = window.CONFIG;
  const META = window.CONFIG.metaApoios || 50;
  const CAT = Object.fromEntries(categorias.map(c => [c.id, c]));
  const URG = Object.fromEntries(urgencias.map(u => [u.nivel, u]));
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const semAcento = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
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

  /* ---------- Territórios ---------- */
  const MUN = {};      // id -> { nome, feature, layer, rotulo }
  const BAIRRO = {};   // id -> { nome, mun, feature, layer, centro }
  window.GEO.municipios.features.forEach(f => MUN[f.properties.id] = { nome: f.properties.nome, feature: f });
  window.GEO.bairros.features.forEach(f => BAIRRO[f.properties.id] = { nome: f.properties.nome, mun: f.properties.mun, feature: f });
  const ORDEM_MUN = Object.keys(MUN).sort((a, b) => MUN[a].nome.localeCompare(MUN[b].nome, "pt"));
  const nBairros = id => Object.values(BAIRRO).filter(b => b.mun === id).length;

  /* ---------- Estado ---------- */
  const estado = { demandas: [], mun: null, bairro: null, cat: null, urg: null, ordem: "recentes", todosTemas: false, expandidos: new Set() };

  const filtradas = () => estado.demandas.filter(d => (!estado.cat || d.categoria === estado.cat) && (!estado.urg || d.urgencia === estado.urg));
  const noEscopo = lista => lista.filter(d => (!estado.mun || d.mun === estado.mun) && (!estado.bairro || d.bairro === estado.bairro));
  const contarPor = (lista, campo) => lista.reduce((m, d) => (m[d[campo]] = (m[d[campo]] || 0) + 1, m), {});

  /* ---------- Mapa ---------- */
  const mapa = L.map("mapa-leaflet", { zoomControl: false, minZoom: 9, maxZoom: 17, zoomSnap: .25, wheelPxPerZoomLevel: 90 })
    .setView([-20.3, -40.35], 10);
  window.__mapa = mapa; // ajuda a depurar pelo console
  L.control.zoom({ position: "topright", zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(mapa);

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
  let contMun = {}, contBairro = {}, urgBairro = {}, temaBairro = {};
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
          return `<b>${esc(BAIRRO[bid].nome)}</b><span>${plural(n, "demanda", "demandas")}</span><em>${tema}</em>`;
        }, { className: "cartao-mapa", sticky: true, direction: "top", offset: [0, -12] });
        layer.on({
          click: e => { L.DomEvent.stopPropagation(e); abrirBairro(bid); },
          mouseover: () => { if (bid !== estado.bairro) { layer.setStyle({ weight: 2.5, color: "#C6A15B", opacity: 1, fillColor: "#E4D3AE", fillOpacity: .45 }); layer.bringToFront(); } },
          mouseout: () => pintarBairro(bid)
        });
      }
    });
  });
  Object.values(BAIRRO).forEach(b => { b.centro = b.layer.getBounds().getCenter(); });

  function pintarBairro(id) {
    const n = contBairro[id] || 0, sel = id === estado.bairro;
    // Linhas bem leves; só o bairro escolhido e os que têm demanda ganham cor
    BAIRRO[id].layer.setStyle({
      color: sel ? "#123C44" : "#4F7F8A",
      opacity: sel ? 1 : .28,
      weight: sel ? 3 : .7,
      fillColor: sel ? "#C6A15B" : corPara(n),
      fillOpacity: sel ? .5 : n ? (estado.bairro ? .25 : .5) : 0
    });
    if (sel) BAIRRO[id].layer.bringToFront();
  }

  // Nomes dos bairros aparecem quando a pessoa aproxima
  const rotulosBairro = L.layerGroup().addTo(mapa);
  function atualizarRotulosBairro() {
    rotulosBairro.clearLayers();
    if (!estado.mun || mapa.getZoom() < 13.75) return;
    const vis = mapa.getBounds();
    // só nomeia o bairro aberto e os que têm demanda; o resto aparece ao passar o mouse
    Object.entries(BAIRRO).filter(([id, b]) => b.mun === estado.mun && vis.contains(b.centro) && (id === estado.bairro || contBairro[id])).forEach(([, b]) =>
      L.tooltip({ permanent: true, direction: "center", className: "rotulo-bairro", interactive: false })
        .setLatLng(b.centro).setContent(esc(b.nome)).addTo(rotulosBairro));
  }
  mapa.on("zoomend moveend", atualizarRotulosBairro);

  // Bolinhas: uma por bairro com demanda. Tamanho = quantidade, cor = maior urgência, onda = tem urgente
  const camadaBolhas = L.layerGroup().addTo(mapa);
  function desenharBolhas() {
    camadaBolhas.clearLayers();
    if (!estado.mun) return; // na visão geral, a contagem fica no nome de cada cidade
    Object.entries(contBairro).forEach(([id, n]) => {
      const b = BAIRRO[id]; if (!b || b.mun !== estado.mun) return;
      const u = urgBairro[id], tam = Math.round(22 + Math.sqrt(n) * 8);
      const icone = L.divIcon({
        className: "bolha-icone", iconSize: [tam, tam],
        html: `<span class="bolha ${u === 1 ? "clara" : ""} ${u === 4 ? "pulsa" : ""} ${id === estado.novaBairro ? "nova" : ""}" style="--c:${URG[u].cor}">${n > 1 ? n : ""}</span>`
      });
      L.marker(b.centro, { icon: icone, title: `${b.nome}: ${plural(n, "demanda", "demandas")}`, riseOnHover: true })
        .on("click", () => abrirBairro(id)).addTo(camadaBolhas);
    });
  }

  function desenharMapa() {
    const lista = filtradas();
    contMun = contarPor(lista, "mun");
    contBairro = contarPor(lista, "bairro");
    urgBairro = {}; temaBairro = {};
    const temasPorBairro = {};
    lista.forEach(d => {
      urgBairro[d.bairro] = Math.max(urgBairro[d.bairro] || 0, d.urgencia);
      (temasPorBairro[d.bairro] ||= {})[d.categoria] = (temasPorBairro[d.bairro][d.categoria] || 0) + 1;
    });
    Object.entries(temasPorBairro).forEach(([b, t]) => temaBairro[b] = Object.entries(t).sort((x, y) => y[1] - x[1])[0][0]);

    ORDEM_MUN.forEach(id => {
      pintarMun(id);
      MUN[id].rotulo.setContent(`${esc(MUN[id].nome)}<small>${plural(contMun[id] || 0, "demanda", "demandas")}</small>`);
    });
    if (estado.mun) Object.values(BAIRRO).filter(b => b.mun === estado.mun).forEach(b => pintarBairro(b.feature.properties.id));
    desenharBolhas();
    desenharCidades();
  }

  // Espaço que a gaveta ocupa (para o zoom não esconder o lugar atrás dela)
  function padDireita() {
    return innerWidth > 900 ? [470, 110] : [20, 170];
  }
  function voarPara(bounds, maxZoom) {
    const opcoes = { paddingTopLeft: innerWidth > 900 ? [40, 130] : [20, 140], paddingBottomRight: padDireita(), maxZoom };
    // animação suave; se a aba estiver em segundo plano (sem animação), pula direto
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) mapa.fitBounds(bounds, { ...opcoes, animate: false });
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
  mapa.on("click", () => { if (estado.bairro) abrirMun(estado.mun); });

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

  /* ---------- Busca com sugestões ---------- */
  const busca = $("#busca"), sug = $("#sugestoes");
  const INDICE = [
    ...ORDEM_MUN.map(id => ({ tipo: "mun", id, nome: MUN[id].nome, chave: semAcento(MUN[id].nome) })),
    ...Object.entries(BAIRRO).map(([id, b]) => ({ tipo: "bairro", id, nome: b.nome, mun: b.mun, chave: semAcento(b.nome) }))
  ];
  let achados = [], marcado = 0;
  function destacar(nome, q) {
    const i = semAcento(nome).indexOf(q);
    return i < 0 ? esc(nome) : esc(nome.slice(0, i)) + `<mark>${esc(nome.slice(i, i + q.length))}</mark>` + esc(nome.slice(i + q.length));
  }
  function mostrarSugestoes() {
    const q = semAcento(busca.value.trim());
    if (!q) { sug.hidden = true; busca.parentElement.setAttribute("aria-expanded", "false"); return; }
    const todos = contarPor(estado.demandas, "bairro"), porMun = contarPor(estado.demandas, "mun");
    achados = INDICE.filter(x => x.chave.includes(q))
      .sort((a, b) => (b.chave.startsWith(q) - a.chave.startsWith(q)) || (a.tipo === "mun" ? -1 : 0) || a.nome.localeCompare(b.nome, "pt"))
      .slice(0, 7);
    marcado = 0;
    sug.innerHTML = achados.length ? achados.map((x, i) => {
      const n = x.tipo === "mun" ? porMun[x.id] || 0 : todos[x.id] || 0;
      const onde = x.tipo === "mun" ? "cidade" : MUN[x.mun].nome;
      return `<li role="option" data-i="${i}" aria-selected="${i === 0}"><span>${x.tipo === "mun" ? '<span class="tipo">Cidade</span>' : ""}${destacar(x.nome, q)}</span><small>${esc(onde)}, ${plural(n, "demanda", "demandas")}</small></li>`;
    }).join("") : `<li class="nada">Nenhum bairro com esse nome. Tente só uma parte, como "camburi".</li>`;
    sug.hidden = false;
    busca.parentElement.setAttribute("aria-expanded", "true");
  }
  function escolher(i) {
    const x = achados[i]; if (!x) return;
    busca.value = ""; sug.hidden = true; busca.blur();
    x.tipo === "mun" ? abrirMun(x.id) : abrirBairro(x.id);
  }
  busca.addEventListener("input", mostrarSugestoes);
  busca.addEventListener("focus", mostrarSugestoes);
  busca.addEventListener("keydown", e => {
    if (sug.hidden || !achados.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      marcado = (marcado + (e.key === "ArrowDown" ? 1 : -1) + achados.length) % achados.length;
      sug.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", i === marcado));
    } else if (e.key === "Enter") { e.preventDefault(); escolher(marcado); }
    else if (e.key === "Escape") { sug.hidden = true; }
  });
  sug.addEventListener("mousedown", e => { const li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); escolher(+li.dataset.i); } });
  busca.addEventListener("blur", () => setTimeout(() => sug.hidden = true, 150));

  // "Onde estou": usa a localização só no navegador, nada é guardado
  function dentro([x, y], anel) {
    let ok = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, yi] = anel[i], [xj, yj] = anel[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
  }
  $("#btn-perto").onclick = () => {
    if (!navigator.geolocation) return toast("Seu navegador não informa a localização.");
    toast("Procurando onde você está…");
    navigator.geolocation.getCurrentPosition(p => {
      const pt = [p.coords.longitude, p.coords.latitude];
      const achado = Object.entries(BAIRRO).find(([, b]) => {
        const g = b.feature.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
        return polys.some(poly => dentro(pt, poly[0]));
      });
      if (achado) { abrirBairro(achado[0]); toast(`Você está em ${achado[1].nome}.`); }
      else toast("Você parece estar fora da Grande Vitória. Use a busca.");
    }, () => toast("Não foi possível pegar a localização. Use a busca."), { timeout: 10000 });
  };

  /* ---------- Gaveta ---------- */
  function desenharGaveta() {
    const total = noEscopo(estado.demandas);
    const lista = noEscopo(filtradas());
    const apoios = total.reduce((s, d) => s + (d.apoios || 0), 0);

    // Cabeçalho
    let onde = "Região metropolitana", titulo = "Grande Vitória";
    if (estado.bairro) { onde = `Bairro em ${MUN[estado.mun].nome}`; titulo = BAIRRO[estado.bairro].nome; }
    else if (estado.mun) { onde = `Cidade com ${nBairros(estado.mun)} bairros`; titulo = MUN[estado.mun].nome; }
    $("#g-onde").textContent = onde;
    $("#g-titulo").textContent = titulo;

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

    // Temas mais pedidos (lista com barras; clicar filtra)
    const temas = Object.entries(contarPor(total, "categoria")).sort((a, b) => b[1] - a[1]);
    const mostrar = estado.todosTemas ? temas : temas.slice(0, 4);
    const max = temas[0]?.[1] || 1;
    $("#g-temas").hidden = !temas.length;
    $("#g-temas").innerHTML = temas.length ? `<h3>O que mais pedem</h3>` + mostrar.map(([c, n]) => `
      <button class="tema" data-cat="${c}" aria-pressed="${estado.cat === c}">
        <span class="ic">${CAT[c]?.icone || "•"}</span><span class="nome">${esc(CAT[c]?.nome || c)}</span><b>${n}</b>
        <span class="trilho"><i style="width:${n / max * 100}%"></i></span></button>`).join("")
      + (temas.length > 4 ? `<button class="mais-temas" id="mais-temas">${estado.todosTemas ? "Mostrar menos" : `Ver todos os ${temas.length} temas`}</button>` : "") : "";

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
      urgencia: (a, b) => b.urgencia - a.urgencia || (b.apoios || 0) - (a.apoios || 0)
    }[estado.ordem];
    const ul = $("#lista-demandas");
    if (!lista.length) {
      ul.innerHTML = `<li class="vazio"><img class="logo" src="img/logo.jpg" width="52" height="52" alt=""><p>${total.length ? "Nenhuma demanda com esse filtro." : "Que tal acender a primeira luz deste lugar?"}</p></li>`;
      return;
    }
    ul.innerHTML = lista.sort(ord).slice(0, 150).map(d => {
      const u = URG[d.urgencia], c = CAT[d.categoria] || CAT.outros, b = BAIRRO[d.bairro];
      const apoiei = window.Banco.jaApoiei(d.id), ap = d.apoios || 0;
      const falta = Math.max(0, META - ap);
      const extras = [
        d.desde && ["⏳ Há quanto tempo", d.desde], d.afetados && ["👥 Quem é afetado", d.afetados],
        d.referencia && ["📌 Referência", d.referencia], d.sugestao && ["💡 Solução sugerida", d.sugestao],
        d.perfil && ["🙋 Quem registrou", d.perfil]
      ].filter(Boolean);
      const longo = (d.descricao || "").length > 160 || extras.length;
      const aberto = estado.expandidos.has(d.id);
      return `<li class="card ${d.id === estado.novaId ? "nova" : ""} ${aberto ? "expandido" : ""}" data-bairro="${esc(d.bairro)}">
        <span class="card-ic" style="background:${u.cor}22">${c.icone}</span>
        <div>
          <div class="card-tags"><span class="tag" style="background:${u.cor};color:${u.nivel === 2 ? "#F4EFE9" : "#011A0A"}">${u.nome}</span><span class="tag">${esc(c.nome)}</span>${d.exemplo ? '<span class="tag tag-exemplo">exemplo</span>' : ""}</div>
          <h4>${esc(d.titulo)}</h4>
          ${d.descricao ? `<p class="card-texto">${esc(d.descricao)}</p>` : ""}
          ${extras.length ? `<dl class="card-extras">${extras.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
          ${longo ? `<button class="ler" data-ler aria-expanded="${aberto}">${aberto ? "Mostrar menos" : "Ler tudo"}</button>` : ""}
          ${estado.bairro ? "" : `<div class="onde">📍 ${esc(b?.nome || "?")}, ${esc(MUN[d.mun]?.nome || "")}</div>`}
          <div class="meta">
            <div class="meta-trilho" title="${ap} de ${META} apoios"><i style="width:${Math.min(100, ap / META * 100)}%"></i></div>
            <div class="meta-linha"><span>${falta ? `${ap} apoios, faltam ${falta} para a meta` : "Meta de apoios atingida!"} · ${tempo(d.criada_em)}</span>
              <button class="apoiar ${apoiei ? "feito" : ""}" data-apoiar="${esc(d.id)}" aria-pressed="${apoiei}" title="${apoiei ? "Clique de novo para tirar seu apoio" : "Apoiar esta demanda"}">${apoiei ? `<span class="a-sim">✓ Apoiado</span><span class="a-tirar">Tirar apoio</span>` : "✋ Eu também!"}</button></div>
          </div>
        </div>
      </li>`;
    }).join("");
  }

  // Cliques dentro da gaveta
  $("#gaveta").addEventListener("click", async e => {
    const urg = e.target.closest(".urg-barra [data-urg]");
    if (urg) { estado.urg = estado.urg === +urg.dataset.urg ? null : +urg.dataset.urg; return atualizar(); }
    const tema = e.target.closest(".tema");
    if (tema) { estado.cat = estado.cat === tema.dataset.cat ? null : tema.dataset.cat; return atualizar(); }
    if (e.target.closest("#mais-temas")) { estado.todosTemas = !estado.todosTemas; return desenharGaveta(); }
    if (e.target.closest("#limpar-filtro")) { estado.cat = estado.urg = null; return atualizar(); }
    const ord = e.target.closest("[data-ordem]");
    if (ord) {
      estado.ordem = ord.dataset.ordem;
      document.querySelectorAll("[data-ordem]").forEach(b => b.setAttribute("aria-selected", b === ord));
      return desenharGaveta();
    }
    const bt = e.target.closest("[data-apoiar]");
    if (bt) {
      const id = bt.dataset.apoiar, tirar = window.Banco.jaApoiei(id);
      bt.disabled = true;
      try {
        // clicou de novo? tira o apoio
        if (tirar) await window.Banco.desapoiar(id); else await window.Banco.apoiar(id);
        const d = estado.demandas.find(x => x.id === id);
        if (d) d.apoios = Math.max(0, (d.apoios || 0) + (tirar ? -1 : 1));
        contadores(); desenharGaveta();
        $(`[data-apoiar="${CSS.escape(id)}"]`)?.classList.add(tirar ? "solta" : "pulsa");
        toast(tirar ? "Apoio retirado." : "Apoio registrado! Juntos a gente pesa mais.");
      } catch { toast("Não deu agora. Tente de novo."); bt.disabled = false; }
      return;
    }
    const ler = e.target.closest("[data-ler]");
    if (ler) {
      const card = ler.closest(".card"), aberto = card.classList.toggle("expandido");
      const did = card.querySelector("[data-apoiar]").dataset.apoiar;
      aberto ? estado.expandidos.add(did) : estado.expandidos.delete(did);
      ler.setAttribute("aria-expanded", aberto);
      ler.textContent = aberto ? "Mostrar menos" : "Ler tudo";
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
    const d = estado.demandas;
    animarNumero($("#n-total"), d.length);
    animarNumero($("#n-bairros"), new Set(d.map(x => x.bairro)).size);
    animarNumero($("#n-apoios"), d.reduce((s, x) => s + (x.apoios || 0), 0));
    animarNumero($("#n-urgentes"), d.filter(x => x.urgencia === 4).length);
  }

  function atualizar() {
    desenharMascara(); desenharMapa(); desenharTrilha(); desenharGaveta(); atualizarRotulosBairro();
    const hash = estado.bairro ? `#b=${estado.bairro}` : estado.mun ? `#m=${estado.mun}` : "#mapa";
    history.replaceState(null, "", location.pathname + location.search + hash);
  }

  /* ---------- Formulário em passos ---------- */
  const dlg = $("#form-dialog");
  const form = { passo: 1, categoria: null, urgencia: null };
  const fMun = $("#f-mun"), fBairro = $("#f-bairro");

  fMun.innerHTML = `<option value="">Escolha o município</option>` + ORDEM_MUN.map(id => `<option value="${id}">${esc(MUN[id].nome)}</option>`).join("");
  function preencherBairros(mun, sel) {
    const bs = Object.entries(BAIRRO).filter(([, b]) => b.mun === mun).sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt"));
    fBairro.innerHTML = `<option value="">${mun ? "Escolha o bairro" : "Escolha primeiro o município"}</option>` +
      bs.map(([id, b]) => `<option value="${id}" ${id === sel ? "selected" : ""}>${esc(b.nome)}</option>`).join("");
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

  $("#f-urgencias").innerHTML = urgencias.map(u =>
    `<button type="button" class="urg-op" role="radio" aria-checked="false" data-urg="${u.nivel}"><i style="background:${u.cor}"></i>${u.nome}</button>`).join("")
    + "";
  $("#f-urgencias").insertAdjacentHTML("afterend", `<p class="urg-desc" id="urg-desc"></p>`);
  $("#f-urgencias").addEventListener("click", e => {
    const b = e.target.closest("[data-urg]"); if (!b) return;
    form.urgencia = +b.dataset.urg;
    document.querySelectorAll(".urg-op").forEach(x => x.setAttribute("aria-checked", x === b));
    $("#urg-desc").textContent = URG[form.urgencia].texto;
    validar();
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
    clearTimeout(moderar._t); moderar._t = setTimeout(() => { moderar(); validar(); }, 250);
  }));

  function passoValido(p) {
    if (p === 1) return fMun.value && fBairro.value;
    if (p === 2) return !!form.categoria;
    if (p === 3) return $("#f-titulo").value.trim().length >= 5 && form.urgencia && checagem.ok;
    if (p === 4) return checagem.ok;
    return true;
  }
  function validar() { $("#btn-proximo").disabled = !passoValido(form.passo); }

  function irPara(p) {
    form.passo = p;
    document.querySelectorAll(".passo").forEach(el => el.hidden = +el.dataset.passo !== p);
    $("#barra-progresso").style.width = `${Math.min(p, 4) / 4 * 100}%`;
    $("#modal-rodape").hidden = p === 5;
    $("#btn-anterior").style.visibility = p === 1 ? "hidden" : "visible";
    $("#btn-proximo").textContent = p === 4 ? "Publicar demanda" : "Continuar";
    moderar(); validar();
    const foco = document.querySelector(`.passo[data-passo="${p}"] select, .passo[data-passo="${p}"] input, .passo[data-passo="${p}"] button`);
    foco?.focus({ preventScroll: true });
    $("#form-demanda").scrollTop = 0;
  }

  function abrirForm() {
    $("#form-demanda").reset();
    form.categoria = form.urgencia = null;
    document.querySelectorAll(".cat-op, .urg-op, #f-desde .chip").forEach(x => x.setAttribute("aria-checked", "false"));
    document.querySelectorAll("#f-afetados .chip").forEach(x => x.setAttribute("aria-pressed", "false"));
    $("#urg-desc").textContent = ""; $("#f-contador").textContent = "0";
    $("#festa").classList.remove("acende");
    fMun.value = estado.mun || "";
    preencherBairros(estado.mun, estado.bairro);
    irPara(estado.bairro ? 2 : 1);
    dlg.showModal();
  }
  document.querySelectorAll("[data-abrir-form]").forEach(b => b.addEventListener("click", abrirForm));
  $("#btn-fechar").onclick = () => dlg.close();
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  $("#btn-anterior").onclick = () => irPara(Math.max(1, form.passo - 1));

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

  let ultima = null;
  $("#btn-proximo").onclick = async () => {
    if (!passoValido(form.passo)) return;
    if (form.passo < 4) return irPara(form.passo + 1);
    moderar();
    if (!checagem.ok) return validar();
    if (!window.Moderacao.podeEnviar()) return toast("Você já enviou várias demandas agora. Espere uns minutos e tente de novo.");
    $("#btn-proximo").disabled = true;
    try {
      const afetados = [...document.querySelectorAll('#f-afetados .chip[aria-pressed="true"]')].map(b => b.textContent).join(", ");
      ultima = await window.Banco.salvar({
        mun: fMun.value, bairro: fBairro.value, categoria: form.categoria, urgencia: form.urgencia,
        titulo: $("#f-titulo").value.trim(), descricao: $("#f-descricao").value.trim(),
        desde: $('#f-desde .chip[aria-checked="true"]')?.textContent || "", afetados,
        referencia: $("#f-referencia").value.trim(), sugestao: $("#f-sugestao").value.trim(),
        perfil: $("#f-perfil").value
      });
      window.Moderacao.registrarEnvio();
      estado.demandas.push(ultima);
      estado.novaId = ultima.id; estado.novaBairro = ultima.bairro;
      setTimeout(() => { estado.novaId = estado.novaBairro = null; }, 8000);
      contadores(); atualizar();
      if (estado.bairro !== ultima.bairro) abrirBairro(ultima.bairro);
      $("#festa-bairro").textContent = BAIRRO[ultima.bairro]?.nome || "seu bairro";
      irPara(5);
      festejar();
    } catch {
      toast("Não foi possível salvar. Verifique a internet e tente de novo.");
      validar();
    }
  };
  $("#btn-ver-mapa").onclick = () => { dlg.close(); if (ultima) abrirBairro(ultima.bairro); $("#mapa").scrollIntoView({ behavior: "smooth" }); };
  $("#btn-compartilhar").onclick = async () => {
    const url = location.href.split("#")[0] + (ultima ? `#b=${ultima.bairro}` : "");
    const texto = ultima ? `Registrei uma demanda em ${BAIRRO[ultima.bairro].nome}: "${ultima.titulo}". Apoie também no Observatório Demanda Jovem!` : "Observatório Demanda Jovem";
    try {
      if (navigator.share) await navigator.share({ title: "Observatório Demanda Jovem", text: texto, url });
      else { await navigator.clipboard.writeText(`${texto} ${url}`); toast("Link copiado! Cole no seu grupo 😉"); }
    } catch { /* pessoa cancelou */ }
  };

  /* ---------- Dados abertos (CSV) ---------- */
  $("#btn-exportar").onclick = () => {
    const linhas = [["municipio", "bairro", "categoria", "urgencia", "titulo", "descricao", "desde", "afetados", "referencia", "sugestao", "perfil", "apoios", "criada_em", "exemplo"]];
    noEscopo(filtradas()).forEach(d => linhas.push([MUN[d.mun]?.nome, BAIRRO[d.bairro]?.nome, CAT[d.categoria]?.nome, URG[d.urgencia]?.nome,
      d.titulo, d.descricao, d.desde, d.afetados, d.referencia, d.sugestao, d.perfil, d.apoios || 0, d.criada_em, d.exemplo ? "sim" : "não"]));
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
  try { estado.demandas = (await window.Banco.listar()).filter(limpa); }
  catch { toast("Não foi possível carregar as demandas."); }
  contadores();
  rotulosMun(true);
  const h = location.hash;
  // link compartilhado (#b= bairro, #m= cidade): já abre direto no mapa
  if (/^#[bm]=/.test(h)) document.querySelector("#mapa").scrollIntoView({ behavior: "instant" });
  if (h.startsWith("#b=") && BAIRRO[h.slice(3)]) abrirBairro(h.slice(3));
  else if (h.startsWith("#m=") && MUN[h.slice(3)]) abrirMun(h.slice(3));
  else atualizar();
})();
