/* =========================================================
   Filtro de moderação
   Antes de publicar, o texto passa por 3 checagens:
   1. Xingamentos e ofensas
   2. Dados pessoais (telefone, e-mail, CPF, nome de pessoa…)
   3. Spam (links, texto repetido, CAPS LOCK, envios demais)

   Uso: Moderacao.checar({ titulo, descricao, ... }, demandasExistentes)
        → { ok: true } ou { ok: false, motivos: ["..."] }

   Atenção: isto roda no navegador, então quem entende de programação
   consegue pular. Quando o banco online (Supabase) for ligado, a mesma
   regra precisa existir lá também (ver docs/BANCO_DE_DADOS.md).
   Para acrescentar palavras, edite a lista PALAVRAS abaixo.
   ========================================================= */
(function () {
  // Tira acentos, troca números que imitam letras (p0rr4 → porra) e junta letras repetidas
  function normalizar(txt) {
    return String(txt || "")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[0134578@$]/g, c => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s" }[c]))
      .replace(/([a-z])\1+/g, "$1");
  }
  // "p o r r a", "p.o.r.r.a" → "porra"
  const juntarSoletrado = txt => txt.replace(/\b(?:[a-z][\s.\-_*]+){2,}[a-z]\b/g, m => m.replace(/[^a-z]/g, ""));

  // Palavras e expressões bloqueadas (escritas sem acento; letras repetidas viram uma só)
  const PALAVRAS = [
    "porra", "caralho", "krl", "crl", "merda", "bosta", "foda", "fodase", "foder", "fodido", "fodida", "fudido", "fudida",
    "puta", "puto", "putaria", "pqp", "fdp", "filho da puta", "filha da puta", "vsf", "vai se foder", "vai tomar no cu",
    "tnc", "vtnc", "cu", "cuzao", "buceta", "piroca", "pau no cu", "arombado", "arombada",
    "vagabundo", "vagabunda", "desgracado", "desgracada", "otario", "otaria", "idiota", "imbecil", "babaca",
    "retardado", "retardada", "corno", "piranha", "viado", "veado", "bicha", "sapatao", "escroto", "escrota",
    "lixo humano", "cretino", "cretina", "canalha", "safado", "safada", "vadia",
    "mongol", "debiloide", "traveco", "punheta", "xota", "xoxota", "cacete"
  ].map(normalizar);
  const RE_PALAVRAS = new RegExp(`(^|[^a-z])(${PALAVRAS.map(p => p.replace(/ /g, "\\s+")).join("|")})(?=$|[^a-z])`);

  // Dados pessoais
  const PESSOAIS = [
    [/[\w.+-]+@[\w-]+\.[\w.]+/, "um e-mail"],
    [/(?:\(?\b\d{2}\)?[\s.-]?)?\b9?\d{4}[\s.-]?\d{4}\b/, "um telefone"],
    [/\b\d{3}\.?\d{3}\.?\d{3}[-.\s]?\d{2}\b/, "um CPF"],
    [/(^|\s)@[a-z0-9_.]{3,}/i, "um perfil de rede social"],
    [/\b(meu nome e|me chamo|meu zap|meu whats|meu whatsapp|meu insta|meu telefone|meu celular|meu numero|meu cpf|me liga|liga pra|chama no)\b/, "um contato pessoal"],
    // "moro na rua X, 45" ou "casa nº 12": só bloqueia quando tem número de casa
    [/\b((moro|mora|minha casa|casa dele|casa dela)\b[^.\n]{0,50}(,|\bnº|\bn°|\bnumero|\bn\.)\s*\d{1,5}\b|casa\s*(n|no|numero|nº|n°)\.?\s*\d+)/, "o endereço de alguém"],
    [/\b[a-z]{3}-?\d[a-z0-9]\d{2}\b/, "uma placa de carro"]
  ];

  // Spam
  const RE_LINK = /(https?:\/\/|www\.|\b[\w-]+\.(com|net|org|br|io|xyz|ly|me|site|online|info|app)\b)/i;
  const RE_REPETIDO = /(.)\1{5,}/;
  const RE_PALAVRA_REPETIDA = /\b(\w{2,})\b(?:\W+\1\b){3,}/i;

  // No máximo 3 demandas a cada 10 minutos por navegador
  const CHAVE_ENVIOS = "dj_envios_v1";
  const LIMITE = 3, JANELA = 10 * 60 * 1000;
  const enviosRecentes = () => JSON.parse(localStorage.getItem(CHAVE_ENVIOS) || "[]").filter(t => Date.now() - t < JANELA);

  function checar(campos, existentes = []) {
    const motivos = [];
    const bruto = Object.values(campos).filter(v => typeof v === "string").join(" \n ");
    const norm = normalizar(bruto);
    const semAcentoMin = bruto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    if (RE_PALAVRAS.test(norm) || RE_PALAVRAS.test(juntarSoletrado(norm)))
      motivos.push("O texto tem palavrão ou ofensa. Conte o problema sem xingar: assim a demanda é levada mais a sério.");

    const achados = PESSOAIS.filter(([re]) => re.test(semAcentoMin)).map(([, nome]) => nome);
    if (achados.length)
      motivos.push(`Parece que tem ${[...new Set(achados)].join(", ")} no texto. Apague: aqui tudo é público.`);

    if (RE_LINK.test(bruto)) motivos.push("Links não são permitidos.");
    if (RE_REPETIDO.test(bruto) || RE_PALAVRA_REPETIDA.test(bruto)) motivos.push("Tem letras ou palavras repetidas demais.");
    const letras = bruto.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letras.length >= 15 && letras.replace(/[^A-ZÀ-Þ]/g, "").length / letras.length > .7)
      motivos.push("Evite escrever tudo em MAIÚSCULAS.");

    const tit = normalizar(campos.titulo).replace(/[^a-z ]/g, "").trim();
    if (tit && existentes.some(d => d.bairro === campos.bairro && normalizar(d.titulo).replace(/[^a-z ]/g, "").trim() === tit))
      motivos.push("Já existe uma demanda igual neste bairro. Em vez de repetir, clique em \"Eu também!\" nela.");

    return motivos.length ? { ok: false, motivos } : { ok: true };
  }

  function podeEnviar() { return enviosRecentes().length < LIMITE; }
  function registrarEnvio() {
    localStorage.setItem(CHAVE_ENVIOS, JSON.stringify([...enviosRecentes(), Date.now()]));
  }

  window.Moderacao = { checar, podeEnviar, registrarEnvio, normalizar };
})();
