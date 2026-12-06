// Gera dados/territorios.js a partir das malhas do IBGE (Censo 2022) + bairros OSM de Fundão.
// Requer: shp, turf, topojson (server+simplify+client), window.GEO (dados atuais, para Fundão e ids antigos).
async function gerar(opts = {}) {
  const MUNS = { "3201308": "Cariacica", "3202207": "Fundão", "3202405": "Guarapari", "3205002": "Serra", "3205101": "Viana", "3205200": "Vila Velha", "3205309": "Vitória" };
  const ler = async f => shp(await (await fetch(f)).arrayBuffer());
  const B = window.B || await ler("/ibge/bairros.zip");
  const D = window.D || await ler("/ibge/distritos.zip");
  const km2 = f => turf.area(f) / 1e6;
  const log = {};

  // remove ilhas oceânicas (Trindade e Martim Vaz) e pedacinhos minúsculos
  const limpar = f => {
    const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)
      .filter(p => p[0].every(c => c[0] < -39.5));
    if (!polys.length) return null;
    return turf.feature(polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys }, f.properties);
  };
  const explodir = g => !g ? [] : (g.geometry.type === "Polygon" ? [g.geometry.coordinates] : g.geometry.coordinates).map(c => turf.polygon(c));
  const juntar = (polys, props) => polys.length === 0 ? null : polys.length === 1 ? turf.feature(polys[0].geometry, props) : turf.feature({ type: "MultiPolygon", coordinates: polys.map(p => p.geometry.coordinates) }, props);

  // 0) simplifica ANTES, numa topologia comum (bordas vizinhas ficam idênticas)
  const brutoD = D.features.filter(f => MUNS[String(f.properties.CD_MUN)]).map(limpar).filter(Boolean);
  const brutoB = B.features.filter(f => MUNS[String(f.properties.CD_MUN)]).map(limpar).filter(Boolean);
  const t0 = topojson.topology({ d: turf.featureCollection(brutoD), b: turf.featureCollection(brutoB) }, 1e6);
  const p0 = topojson.presimplify(t0);
  const s0 = topojson.simplify(p0, opts.peso ?? topojson.quantile(p0, opts.q ?? 0.15));
  const r5 = g => { const r = c => typeof c[0] === "number" ? [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5] : c.map(r); g.coordinates = r(g.coordinates); return g; };
  const deTopo = o => topojson.feature(s0, s0.objects[o]).features.filter(f => f.geometry).map(f => (r5(f.geometry), f));
  const distritos = deTopo("d");
  const bairrosIBGE = deTopo("b");
  const munGeo = {};
  for (const m of Object.keys(MUNS)) munGeo[m] = turf.feature(topojson.merge(s0, s0.objects.d.geometries.filter(g => String(g.properties.CD_MUN) === m)));

  // 1) bairros oficiais do IBGE
  const bairros = bairrosIBGE.map(f => turf.feature(f.geometry, {
    id: "b" + f.properties.CD_BAIRRO, nome: f.properties.NM_BAIRRO.replace(/^Comunidade Urbana de /, ""), mun: String(f.properties.CD_MUN), dist: String(f.properties.CD_DIST), tipo: "bairro"
  }));
  // 2) Fundão não tem bairros no IBGE: usa os do OpenStreetMap, recortados no município
  for (const f of window.GEO.bairros.features.filter(f => f.properties.mun === "3202207" && f.properties.tipo !== "regiao")) {
    const r = turf.intersect(turf.featureCollection([f, munGeo["3202207"]]));
    if (!r || km2(r) < .02) continue;
    const pt = turf.pointOnFeature(r);
    const d = distritos.find(d => String(d.properties.CD_MUN) === "3202207" && turf.booleanPointInPolygon(pt, d));
    bairros.push(turf.feature(r.geometry, { id: f.properties.id, nome: f.properties.nome, mun: "3202207", dist: d ? String(d.properties.CD_DIST) : "", tipo: "bairro" }));
  }
  // Fundão: bairros do OSM podem se sobrepor; tira a sobreposição do menor sobre o maior
  // (não necessário na prática; ignorado)

  // 3) Regiões: o que sobra de cada distrito sem bairro vira "Região de <distrito>"
  const regioes = [];
  for (const d of distritos) {
    const m = String(d.properties.CD_MUN), cd = String(d.properties.CD_DIST);
    const dentro = bairros.filter(b => b.properties.mun === m);
    let resto = d;
    if (dentro.length) {
      const uniao = dentro.length === 1 ? dentro[0] : turf.union(turf.featureCollection(dentro));
      resto = turf.difference(turf.featureCollection([d, uniao]));
    }
    // limpa lascas: tira pedaços pequenos e faixas finas (abre e fecha com buffer de 40 m)
    let pecas = explodir(resto).filter(p => km2(p) >= (opts.minKm2 ?? 0.4));
    if (opts.buffer) pecas = pecas.flatMap(p => {
      const enc = turf.buffer(p, -0.04, { units: "kilometers" });
      if (!enc) return [];
      return explodir(turf.buffer(enc, 0.04, { units: "kilometers" })).filter(q => km2(q) >= (opts.minKm2 ?? 0.4))
        .map(q => turf.intersect(turf.featureCollection([q, p]))).filter(Boolean).flatMap(explodir);
    }).filter(p => km2(p) >= (opts.minKm2 ?? 0.4));
    const sede = d.properties.NM_DIST === MUNS[m];
    const nome = sede ? `Região de ${MUNS[m]} (sem bairro definido)` : `Região de ${d.properties.NM_DIST}`;
    const f = juntar(pecas, { id: "d" + cd, nome, mun: m, dist: cd, tipo: "regiao" });
    if (f) regioes.push(f);
    log[nome] = pecas.length + " peças, " + (f ? km2(f).toFixed(1) : 0) + " km²";
  }

  // 4) Junta tudo
  const areas = [...bairros, ...regioes].map(f => ({ type: "Feature", properties: { id: f.properties.id, nome: f.properties.nome, mun: f.properties.mun, tipo: f.properties.tipo }, geometry: r5(f.geometry) }));
  const municipios = Object.keys(MUNS).map(m => ({
    type: "Feature", properties: { id: m, nome: MUNS[m] },
    geometry: r5(topojson.merge(s0, s0.objects.d.geometries.filter(g => String(g.properties.CD_MUN) === m)))
  }));

  // 5) Ids antigos (OSM) -> novos, para não perder demandas já registradas
  const antigos = {};
  for (const f of window.GEO.bairros.features) {
    if (f.properties.mun === "3202207" && areas.some(a => a.properties.id === f.properties.id)) continue;
    let pt; try { pt = turf.pointOnFeature(f); } catch { continue; }
    const novo = areas.find(a => a.properties.mun === f.properties.mun && turf.booleanPointInPolygon(pt, a))
      || areas.find(a => turf.booleanPointInPolygon(pt, a));
    if (novo && novo.properties.id !== f.properties.id) antigos[f.properties.id] = novo.properties.id;
  }

  const contagem = {};
  areas.forEach(a => contagem[a.properties.mun] = (contagem[a.properties.mun] || 0) + 1);
  const GEO = {
    fonte: "Municípios, bairros e distritos: IBGE (Censo 2022). Bairros de Fundão: © colaboradores do OpenStreetMap (ODbL). Onde não há bairro oficial, a área aparece como região do distrito.",
    contagem, municipios: { type: "FeatureCollection", features: municipios },
    bairros: { type: "FeatureCollection", features: areas }, antigos
  };
  // saída compacta: TopoJSON (bordas compartilhadas guardadas uma vez só)
  const topoFinal = topojson.topology({ areas: GEO.bairros, municipios: GEO.municipios }, 1e5);
  const TOPO = { fonte: GEO.fonte, contagem, antigos, topo: topoFinal };
  const json = JSON.stringify(TOPO);
  return { GEO, json, log, tam: json.length, nBairros: bairros.length, nRegioes: regioes.length, nAntigos: Object.keys(antigos).length };
}
