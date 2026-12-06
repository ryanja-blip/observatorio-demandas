/* =========================================================
   Armazenamento das demandas
   O resto do site só conversa com o objeto "Banco" abaixo.
   Assim, trocar de "local" para um banco online não muda o app.

   Formato de uma demanda:
   { id, mun, bairro, categoria, urgencia (1-4), titulo, descricao,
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
      const nova = { ...d, id: novoId(), apoios: 0, criada_em: new Date().toISOString(), exemplo: false };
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
    async limparExemplos() {
      const dados = (await this.listar()).filter(d => !d.exemplo);
      localStorage.setItem(CHAVE, JSON.stringify(dados));
    }
  };

  /* ---------- Modo "supabase": banco online compartilhado ----------
     Ainda NÃO testado. Precisa criar a tabela (ver docs/BANCO_DE_DADOS.md). */
  const Supabase = {
    _h() {
      const k = window.CONFIG.supabase.chave;
      return { apikey: k, Authorization: "Bearer " + k, "Content-Type": "application/json" };
    },
    _u(p) { return window.CONFIG.supabase.url.replace(/\/$/, "") + "/rest/v1/" + p; },
    async listar() {
      const r = await fetch(this._u("demandas?select=*&order=criada_em.desc&limit=5000"), { headers: this._h() });
      if (!r.ok) throw new Error("Falha ao carregar demandas");
      return r.json();
    },
    async salvar(d) {
      const r = await fetch(this._u("demandas"), {
        method: "POST", headers: { ...this._h(), Prefer: "return=representation" }, body: JSON.stringify(d)
      });
      if (!r.ok) throw new Error("Falha ao salvar");
      return (await r.json())[0];
    },
    async apoiar(id) {
      const r = await fetch(this._u("rpc/apoiar"), { method: "POST", headers: this._h(), body: JSON.stringify({ demanda_id: id }) });
      if (!r.ok) throw new Error("Falha ao apoiar");
      return r.json();
    },
    async desapoiar(id) {
      const r = await fetch(this._u("rpc/desapoiar"), { method: "POST", headers: this._h(), body: JSON.stringify({ demanda_id: id }) });
      if (!r.ok) throw new Error("Falha ao tirar apoio");
      return r.json();
    },
    async limparExemplos() {}
  };

  /* ---------- Exemplos (só para a primeira versão ter o que mostrar) ---------- */
  function gerarExemplos() {
    const achar = (nome, mun) => {
      const f = window.GEO.bairros.features.find(b => b.properties.nome === nome && b.properties.mun === mun);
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
    salvar: d => motor.salvar(d),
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
    limparExemplos: () => motor.limparExemplos()
  };
})();
