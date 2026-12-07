/* =========================================================
   Sugestões enquanto a pessoa escreve uma demanda
   1. parecidas(): acha demandas parecidas no mesmo bairro (ou cidade),
      para a pessoa apoiar em vez de repetir.
   2. tema(): lê o texto e sugere o tema certo (ex.: esgoto → Saneamento).
   Tudo roda no navegador; nada é enviado.
   ========================================================= */
(function () {
  const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // palavras que não dizem nada sobre o problema
  const VAZIAS = new Set(("aqui ali para pela pelo pelos pelas como mais muito muita muitos muitas esta este essa esse isso " +
    "estao sendo tem temos ter nossa nosso bairro rua ruas perto falta faltam pouco poucos pouca poucas sem com " +
    "quando onde todo toda todos todas cada dias anos meses depois antes entre sobre nunca sempre ainda").split(" "));

  // grafias erradas comuns que atrapalham a comparação
  const TROCAS = { escoto: "esgoto", ezgoto: "esgoto", iluminaçao: "iluminacao", onibus: "onibus" };

  // "alagamento", "alagou", "alaga" viram "alag"; plural some
  const raiz = p => (TROCAS[p] || p).replace(/(amentos?|acoes|acao|ados?|adas?|ando|ou|ar|es|s)$/, "").slice(0, 7);

  function palavras(txt) {
    return [...new Set(norm(txt).split(/[^a-z0-9]+/).filter(p => p.length >= 4 && !VAZIAS.has(p)).map(raiz))];
  }

  /* ---------- 1. Demandas parecidas ---------- */
  function parecidas(campos, demandas, max = 2) {
    const minhas = palavras(`${campos.titulo} ${campos.descricao || ""}`);
    if (!minhas.length || !campos.mun) return [];
    return demandas
      .filter(d => d.mun === campos.mun && !d.exemplo && d.situacao !== "resolvida")
      .map(d => {
        const delas = new Set(palavras(`${d.titulo} ${d.descricao || ""}`));
        const comuns = minhas.filter(p => delas.has(p)).length;
        // mesmo bairro pesa mais; mesmo tema ajuda a desempatar
        const pontos = comuns * (d.bairro === campos.bairro ? 2 : 1) + (comuns && d.categoria === campos.categoria ? 1 : 0);
        return { d, pontos, comuns };
      })
      .filter(x => x.comuns >= 1 && (x.d.bairro === campos.bairro ? x.pontos >= 2 : x.comuns >= 2))
      .sort((a, b) => b.pontos - a.pontos || (b.d.apoios || 0) - (a.d.apoios || 0))
      .slice(0, max)
      .map(x => x.d);
  }

  /* ---------- 2. Tema pelo texto ---------- */
  // começo das palavras (sem acento) que indicam cada tema
  const PISTAS = {
    saneamento: ["esgoto", "escoto", "ceu aberto", "fossa", "bueiro", "alaga", "enchente", "inunda", "agua", "lixo", "coleta", "entulho", "cheiro", "fedor", "canal", "vala", "drenag", "rato"],
    saude: ["posto de saude", "posto", "medic", "hospital", "upa ", "remedio", "consulta", "vacina", "dentista", "atendimento", "doenc", "dengue", "saude"],
    seguranca: ["assalt", "roubo", "furto", "policia", "policiamento", "violencia", "tiroteio", "trafico", "crime", "crimin", "insegur", "medo ", "guarda"],
    infra: ["buraco", "asfalto", "calcada", "poste", "iluminac", "escuro", "escura", "luz ", "lampada", "sinaliza", "faixa de pedestre", "quebra-mola", "pavimenta"],
    mobilidade: ["onibus", "ponto de onibus", "transporte", "linha ", "passagem", "ciclovia", "bicicleta", "transcol", "transito", "lotad"],
    educacao: ["escola", "creche", "professor", "aluno", "ensino", "biblioteca", "merenda", "estud", "vaga na escola", "curso"],
    esporte: ["quadra", "campo de futebol", "futebol", "esporte", "academia", "skate", "praca", "parque", "lazer", "trave"],
    cultura: ["cultura", "musica", "teatro", "danca", "arte", "show", "cinema", "evento", "grafite", "batalha de rima"],
    ambiente: ["arvore", "mangue", "poluic", "queimada", "desmata", "animais", "lixao", "rio ", "praia", "reciclag"],
    moradia: ["moradia", "casa ", "casas", "aluguel", "despejo", "ocupacao", "habitac", "barraco", "encosta", "desaba"],
    trabalho: ["emprego", "trabalho", "renda", "estagio", "jovem aprendiz", "primeiro emprego", "desempreg", "salario"],
    assistencia: ["cras", "creas", "assistencia", "bolsa familia", "fome", "cesta basica", "morador de rua", "situacao de rua", "abrigo"]
  };

  // devolve o tema com mais pistas no texto e quantas pistas o tema "atual" teve
  function tema(txt, atual) {
    const t = " " + norm(txt).replace(/[^a-z0-9-]+/g, " ") + " ";
    let melhor = null, max = 0, doAtual = 0;
    for (const [cat, pistas] of Object.entries(PISTAS)) {
      const n = pistas.filter(p => t.includes(" " + p)).length;
      if (cat === atual) doAtual = n;
      if (n > max) { max = n; melhor = cat; }
    }
    return max ? { categoria: melhor, forca: max, doAtual } : null;
  }

  window.Sugestoes = { parecidas, tema };
})();
