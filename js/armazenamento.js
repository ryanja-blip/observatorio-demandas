/* =========================================================
   Armazenamento das demandas
   O resto do site só conversa com o objeto "Banco" abaixo.
   Assim, trocar de "local" para um banco online não muda o app.

   Formato de uma demanda:
   { id, mun, bairro, categoria, urgencia (1-4, calculada pelo banco), urgencia_motivo, titulo, descricao,
     desde, afetados, referencia, sugestao, perfil, apoios, criada_em (ISO), exemplo (true/false) }
   Repare: nenhum dado pessoal (nome, e-mail, telefone) é guardado.
   ========================================================= */

(function () {
  const CHAVE = "dj_demandas_v1";
  const CHAVE_APOIOS = "dj_meus_apoios_v1";

  function novoId() {
    return "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // Apoios que ESTE navegador já deu (para não apoiar duas vezes e para poder desfazer).
  const meusApoios = new Set(JSON.parse(localStorage.getItem(CHAVE_APOIOS) || "[]"));
  const CHAVE_DENUNCIAS = "dj_denuncias_v1";
  const minhasDenuncias = new Set(JSON.parse(localStorage.getItem(CHAVE_DENUNCIAS) || "[]"));
  const CHAVE_MINHAS = "dj_minhas_v1";
  const minhas = new Set(JSON.parse(localStorage.getItem(CHAVE_MINHAS) || "[]"));
  function lembrarApoio(id, sim = true) {
    sim ? meusApoios.add(id) : meusApoios.delete(id);
    localStorage.setItem(CHAVE_APOIOS, JSON.stringify([...meusApoios]));
  }

  /* ---------- Modo "local": guarda no próprio navegador ---------- */
  const Local = {
    async listar() {
      let dados = JSON.parse(localStorage.getItem(CHAVE) || "null");
      if (dados === null) {
        dados = window.CONFIG.exemplos ? gerarExemplos() : [];
        localStorage.setItem(CHAVE, JSON.stringify(dados));
      }
      return dados;
    },
    async salvar(d) {
      const dados = await this.listar();
      // modo local (só para testes): urgência pelo tema. No banco online a regra completa está em docs/supabase-v3.sql
      const tema = { saneamento: 3, saude: 3, seguranca: 3, moradia: 3, infra: 2, mobilidade: 2, ambiente: 2, educacao: 2, assistencia: 2 };
      const nova = { urgencia: tema[d.categoria] || 1, urgencia_motivo: `Tema: +${tema[d.categoria] ? tema[d.categoria] * 2 : 2}
Modo de teste: só o tema conta
Total: ${tema[d.categoria] ? tema[d.categoria] * 2 : 2} pontos`, ...d, id: novoId(), apoios: 0, criada_em: new Date().toISOString(), exemplo: false };
      dados.push(nova);
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return nova;
    },
    async apoiar(id) {
      const dados = await this.listar();
      const d = dados.find(x => x.id === id);
      if (d) d.apoios = (d.apoios || 0) + 1;
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return d;
    },
    async desapoiar(id) {
      const dados = await this.listar();
      const d = dados.find(x => x.id === id);
      if (d) d.apoios = Math.max(0, (d.apoios || 0) - 1);
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return d;
    },
    // modo local (só para testes): guarda a denúncia aqui mesmo e esconde com 3
    async denunciar(id, extra = {}) {
      const dados = await this.listar(), d = dados.find(x => x.id === id);
      if (!d) return false;
      d.denuncias = (d.denuncias || 0) + 1;
      (d.motivos ||= []).push({ motivo: extra.motivo || "outro", detalhe: extra.detalhe || "" });
      const saiu = d.denuncias >= 3;
      localStorage.setItem(CHAVE, JSON.stringify(saiu ? dados.filter(x => x.id !== id) : dados));
      return saiu;
    },
    async temDenuncia() { return true; },
    async limparExemplos() {
      const dados = (await this.listar()).filter(d => !d.exemplo);
      localStorage.setItem(CHAVE, JSON.stringify(dados));
    }
  };

  /* ---------- Modo "supabase": banco online compartilhado ----------
     As regras ficam no banco (docs/supabase.sql): o site só lê a tabela
     e grava pelas funções registrar / apoiar / desapoiar.

     "Aparelho": código aleatório criado neste navegador, só para o banco
     saber que é o mesmo aparelho (limite de envios e 1 apoio por demanda).
     Não identifica ninguém: não tem nome, e-mail, telefone nem IP. */
  const CHAVE_APARELHO = "dj_aparelho_v1";
  function aparelho() {
    let a = localStorage.getItem(CHAVE_APARELHO);
    if (!a) {
      a = crypto.randomUUID ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(CHAVE_APARELHO, a);
    }
    return a;
  }
  // Mensagens que a pessoa entende, para os erros que o banco devolve
  const ERROS = {
    limite_aparelho: "Você já enviou 3 demandas nos últimos 10 minutos. Espere um pouco e tente de novo.",
    limite_geral: "Muita gente enviando agora. Tente de novo em um minuto.",
    sem_links: "Links e e-mails não são permitidos no texto.",
    limite_dia: "Você já enviou 10 demandas hoje. Obrigado! Volte amanhã para registrar mais.",
    limite_denuncias: "Você já fez muitas denúncias hoje. Obrigado por ajudar a cuidar do mapa.",
    palavrao: "O texto tem palavrão ou ofensa. Conte o problema sem xingar.",
    dado_pessoal: "Parece que tem telefone, e-mail, CPF ou outro dado pessoal no texto. Apague: aqui tudo é público.",
    repetido: "Tem letras repetidas demais no texto.",
    nao_encontrada: "Essa demanda não está mais disponível.",
    motivo_invalido: "Escolha um motivo para a denúncia.",
    verificacao_humana: "Não deu para confirmar que você é uma pessoa. Recarregue a página e tente de novo."
  };
  async function falha(r, padrao) {
    let txt = "";
    try { const j = await r.json(); txt = `${j.message || ""} ${j.details || ""}`; } catch { /* sem corpo */ }
    const chave = Object.keys(ERROS).find(k => txt.includes(k));
    const e = new Error(chave || padrao);
    if (chave) e.amigavel = ERROS[chave];
    return e;
  }
  const CAMPOS = "id,mun,bairro,categoria,urgencia,titulo,descricao,desde,afetados,referencia,sugestao,perfil,apoios,criada_em,exemplo";
  // colunas que só existem depois das atualizações do banco (v3: motivo da urgência; v5: situação).
  // Se o banco ainda não tem, o site tenta de novo com menos colunas e segue funcionando.
  // (v6: linha do tempo — meta batida, protocolo, envio, resposta, resolvida)
  const EXTRAS = [
    ",urgencia_motivo,situacao,situacao_nota,situacao_em,meta_em,orgao,protocolo,enviada_em,resposta,respondida_em,resolvida_em",
    ",urgencia_motivo,situacao,situacao_nota,situacao_em", ",urgencia_motivo", ""];
  let nivelExtras = 0;
  let comMotivo = true;
  const Supabase = {
    _h() {
      const k = window.CONFIG.supabase.chave;
      const h = { apikey: k, "Content-Type": "application/json" };
      // chave antiga ("anon", começa com eyJ) também vai no Authorization; a nova (sb_publishable_) não pode
      if (k.startsWith("eyJ")) h.Authorization = "Bearer " + k;
      return h;
    },
    _u(p) { return window.CONFIG.supabase.url.replace(/\/$/, "") + "/rest/v1/" + p; },
    async _rpc(nome, corpo, padrao) {
      const r = await fetch(this._u("rpc/" + nome), { method: "POST", headers: this._h(), body: JSON.stringify(corpo) });
      if (!r.ok) throw await falha(r, padrao);
      return r.json();
    },
    // Com a proteção contra robôs ligada (config.js → turnstile), registrar e denunciar passam
    // pela função "protecao" do Supabase, que confere o Turnstile antes de gravar.
    async _protegido(nome, corpo, robo, padrao) {
      if (!window.Robo?.ligado) return this._rpc(nome, corpo, padrao);
      const fn = window.CONFIG.turnstile.funcao || "protecao";
      const r = await fetch(window.CONFIG.supabase.url.replace(/\/$/, "") + "/functions/v1/" + fn, {
        method: "POST", headers: this._h(), body: JSON.stringify({ acao: nome, args: corpo, token: robo || "" })
      });
      if (!r.ok) throw await falha(r, padrao);
      return r.json();
    },
    async listar() {
      const pedir = () => fetch(this._u(`demandas?select=${CAMPOS}${EXTRAS[nivelExtras]}&order=criada_em.desc&limit=5000`), { headers: this._h() });
      let r = await pedir();
      while (!r.ok && nivelExtras < EXTRAS.length - 1) { nivelExtras++; r = await pedir(); }
      comMotivo = nivelExtras < EXTRAS.length - 1;
      if (!r.ok) throw await falha(r, "Falha ao carregar demandas");
      return r.json();
    },
    // Depois de um apoio a urgência pode subir: busca a urgência nova desta demanda
    async _urgencia(id) {
      if (!comMotivo) return {};
      try {
        const r = await fetch(this._u(`demandas?id=eq.${encodeURIComponent(id)}&select=urgencia,urgencia_motivo`), { headers: this._h() });
        return r.ok ? ((await r.json())[0] || {}) : {};
      } catch { return {}; }
    },
    salvar(d, robo) { return this._protegido("registrar", { d, aparelho: aparelho() }, robo, "Falha ao salvar"); },
    async apoiar(id) { const apoios = await this._rpc("apoiar", { demanda_id: id, aparelho: aparelho() }, "Falha ao apoiar"); return { ...(await this._urgencia(id)), apoios }; },
    async desapoiar(id) { const apoios = await this._rpc("desapoiar", { demanda_id: id, aparelho: aparelho() }, "Falha ao tirar apoio"); return { ...(await this._urgencia(id)), apoios }; },
    // Denúncia com motivo (banco com docs/supabase-v7.sql). Banco antigo: cai para a denúncia simples.
    async denunciar(id, extra = {}, robo) {
      const corpo = { demanda_id: id, aparelho: aparelho(), motivo: extra.motivo || "outro", detalhe: extra.detalhe || "" };
      try { return await this._protegido("denunciar", corpo, robo, "Falha ao denunciar"); }
      catch (e) {
        if (window.Robo?.ligado || e.amigavel || !String(e.message).includes("Falha")) throw e;
        return this._rpc("denunciar", { demanda_id: id, aparelho: corpo.aparelho }, "Falha ao denunciar");
      }
    },
    // O botão "Denunciar" só aparece se o banco já tem a função (docs/supabase-v2.sql).
    // Teste sem gravar nada: um aparelho inválido é recusado pela função, se ela existir.
    async temDenuncia() {
      try {
        const r = await fetch(this._u("rpc/denunciar"), { method: "POST", headers: this._h(), body: JSON.stringify({ demanda_id: "00000000-0000-0000-0000-000000000000", aparelho: "x" }) });
        return (await r.text()).includes("aparelho_invalido");
      } catch { return false; }
    },
    async limparExemplos() {}
  };

  /* ---------- Exemplos (só para a primeira versão ter o que mostrar) ---------- */
  function gerarExemplos() {
    const achar = (nome, mun) => {
      const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const f = window.GEO.bairros.features.find(b => norm(b.properties.nome) === norm(nome) && b.properties.mun === mun);
      return f ? f.properties.id : null;
    };
    const dias = n => new Date(Date.now() - n * 864e5).toISOString();
    const base = [
      ["Jardim Camburi", "3205309", "mobilidade", 3, "Ônibus lotado no horário da escola", "Entre 6h30 e 7h30 o ônibus passa cheio e não para. Muitos alunos chegam atrasados.", 14, 2],
      ["Ilha das Caieiras", "3205309", "saneamento", 4, "Esgoto a céu aberto perto do manguezal", "Cheiro forte e água parada perto de onde as crianças brincam.", 23, 5],
      ["Praia da Costa", "3205200", "cultura", 1, "Falta espaço para ensaio de bandas jovens", "Não existe lugar público para ensaiar ou apresentar música autoral.", 6, 9],
      ["Glória", "3205200", "infra", 3, "Rua escura no caminho da escola estadual", "Três postes apagados há meses. À noite fica perigoso voltar do curso.", 11, 3],
      ["Feu Rosa", "3205002", "educacao", 3, "Biblioteca da escola fechada", "A biblioteca está trancada por falta de funcionário. Ninguém pega livro.", 18, 1],
      ["Campo Grande", "3201308", "esporte", 2, "Quadra sem rede e sem iluminação", "A quadra da praça é o único lugar de esporte do bairro e está largada.", 9, 7],
      ["Itacibá", "3201308", "saude", 4, "Posto de saúde sem médico à tarde", "Quem estuda de manhã não consegue atendimento.", 15, 4],
      ["Muquiçaba", "3202405", "ambiente", 2, "Lixo acumulado no canal", "Quando chove, o canal transborda com o lixo.", 5, 12],
      ["Cobilândia", "3205200", "saneamento", 4, "Alagamento toda vez que chove", "A rua vira rio e a água entra nas casas.", 31, 6],
      ["São Pedro", "3205309", "trabalho", 2, "Poucos cursos de primeiro emprego", "Jovens do bairro não encontram cursos gratuitos perto de casa.", 8, 10]
    ];
    return base.map(([nome, mun, cat, urg, tit, desc, ap, d], i) => ({
      id: "ex" + i, mun, bairro: achar(nome, mun), categoria: cat, urgencia: urg,
      titulo: tit, descricao: desc, perfil: "", apoios: ap, criada_em: dias(d), exemplo: true
    }))
      .map(x => x.id === "ex1" ? { ...x,
        // um exemplo com descrição longa e detalhes, para mostrar o "Ler tudo"
        descricao: x.descricao + " O esgoto corre por uma vala ao lado da rua principal e deságua direto no mangue. Quando a maré sobe, a água suja volta para perto das casas e da quadra. Moradores já reclamaram várias vezes, mas nada mudou.",
        desde: "Mais de 1 ano", afetados: "Crianças, Todo o bairro", referencia: "Perto da quadra e do píer dos pescadores",
        sugestao: "Ligar as casas à rede de esgoto e cobrir a vala." } : x)
      .filter(x => x.bairro);
  }

  const motor = window.CONFIG.armazenamento === "supabase" ? Supabase : Local;
  window.Banco = {
    listar: () => motor.listar(),
    // Guarda os ids das demandas registradas neste aparelho: só quem escreveu vê como a urgência foi calculada
    async salvar(d, robo) {
      const nova = await motor.salvar(d, robo);
      if (nova?.id) { minhas.add(nova.id); localStorage.setItem(CHAVE_MINHAS, JSON.stringify([...minhas])); }
      return nova;
    },
    minha: id => minhas.has(id),
    async apoiar(id) {
      if (meusApoios.has(id)) return null;
      const r = await motor.apoiar(id);
      lembrarApoio(id);
      return r;
    },
    // Clicar de novo em "Eu também!" tira o apoio
    async desapoiar(id) {
      if (!meusApoios.has(id)) return null;
      const r = await motor.desapoiar(id);
      lembrarApoio(id, false);
      return r;
    },
    jaApoiei: id => meusApoios.has(id),
    // Denunciar (com motivo): o banco esconde a demanda depois de N denúncias de aparelhos diferentes (começa em 3)
    async denunciar(id, extra, robo) {
      if (minhasDenuncias.has(id)) return false;
      const r = await motor.denunciar(id, extra, robo);
      minhasDenuncias.add(id); localStorage.setItem(CHAVE_DENUNCIAS, JSON.stringify([...minhasDenuncias]));
      return r;
    },
    jaDenunciei: id => minhasDenuncias.has(id),
    temDenuncia: () => motor.temDenuncia(),
    limparExemplos: () => motor.limparExemplos()
  };
})();
