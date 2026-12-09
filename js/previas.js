/* =========================================================
   Links de bairro com prévia (WhatsApp, Instagram, Facebook…)
   Usado em dois lugares:
     - no site, para montar o link de compartilhar de cada bairro;
     - no robô do GitHub (ferramentas/previas/gerar.mjs), que cria
       uma página por bairro em b/<cidade>/<bairro>/ com título,
       descrição e imagem próprios.
   As duas pontas usam esta mesma regra, então o link sempre bate.
   ========================================================= */
(function (raiz) {
  const slug = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  // id do bairro → "cidade/bairro" (nomes repetidos na mesma cidade ganham o fim do código)
  function caminhos(geo) {
    const nomeMun = {}, out = {}, usados = new Set();
    geo.municipios.features.forEach(f => { nomeMun[f.properties.id] = f.properties.nome; });
    geo.bairros.features.map(f => f.properties)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .forEach(p => {
        let c = `${slug(nomeMun[p.mun]) || p.mun}/${slug(p.nome) || p.id}`;
        if (usados.has(c)) c += "-" + p.id.slice(-4);
        usados.add(c); out[p.id] = c;
      });
    return out;
  }

  // Números de um bairro (demandas já filtradas do bairro)
  function numeros(lista, meta = 50) {
    const temas = {};
    let apoios = 0, resolvidas = 0, enviadas = 0, metas = 0, urgentes = 0;
    lista.forEach(d => {
      apoios += d.apoios || 0;
      if (d.situacao === "resolvida") resolvidas++;
      if (["encaminhada", "respondida", "andamento", "resolvida"].includes(d.situacao)) enviadas++;
      if ((d.apoios || 0) >= meta || d.meta_em) metas++;
      if (d.urgencia >= 4 && d.situacao !== "resolvida") urgentes++;
      if (d.situacao !== "resolvida") temas[d.categoria] = (temas[d.categoria] || 0) + 1;
    });
    return {
      demandas: lista.length, apoios, resolvidas, enviadas, metas, urgentes,
      temas: Object.entries(temas).sort((a, b) => b[1] - a[1])
    };
  }

  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // Título e descrição da prévia (a descrição fica perto de 80 letras)
  function textos(bairro, cidade, n) {
    if (!n.demandas) return {
      titulo: `O que falta em ${bairro}? · Demanda Jovem`,
      descricao: `${bairro} (${cidade}) ainda não tem demandas. Seja a primeira pessoa a registrar.`
    };
    const partes = [plural(n.demandas, "demanda", "demandas"), plural(n.apoios, "apoio", "apoios")];
    if (n.resolvidas) partes.push(plural(n.resolvidas, "resolvida", "resolvidas"));
    return {
      titulo: `O que falta em ${bairro}? · Demanda Jovem`,
      descricao: `${bairro}: ${partes.join(", ")}. Veja no mapa e apoie também.`
    };
  }

  raiz.Previas = { slug, caminhos, numeros, textos, plural };
})(typeof window !== "undefined" ? window : globalThis);
