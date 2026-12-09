/* =========================================================
   "Quem resolve isso?" · Política sem mistério
   Para cada tema do observatório: quem é responsável, o que dá para
   fazer e uma dica prática. Texto apartidário e em linguagem simples.

   Cuidado ao editar: a responsabilidade muda conforme o caso
   (ex.: escola municipal x estadual). Quando depender, diga isso.
   Os ids dos temas são os mesmos de js/config.js.
   ========================================================= */

window.QUEM_RESOLVE = (function () {
  // Os caminhos que servem para quase tudo (aparecem como etiquetas)
  const CAMINHOS = {
    ouvidoria: {
      icone: "📣", nome: "Ouvidoria",
      texto: "Canal oficial para reclamar, pedir e sugerir. Você recebe um número de protocolo, e a ouvidoria tem 30 dias para dar a resposta, prorrogáveis uma vez por mais 30 (Lei 13.460/2017, art. 16)."
    },
    lai: {
      icone: "🔎", nome: "Lei de Acesso à Informação",
      texto: "Qualquer pessoa pode pedir dados públicos (ex.: \"quando a obra começa?\", \"quanto foi gasto?\"), sem dizer o motivo. O órgão tem 20 dias para responder, mais 10 se justificar (Lei 12.527/2011). O pedido é feito no site da prefeitura ou do Governo do ES, no Portal da Transparência ou no e-SIC."
    },
    vereador: {
      icone: "🏛️", nome: "Vereador(a)",
      texto: "Vereadores não fazem obras, mas fiscalizam a prefeitura, aprovam o orçamento da cidade e podem enviar uma \"indicação\" (pedido formal ao prefeito) ou um pedido de informação. Vale procurar qualquer vereador, de qualquer partido."
    },
    deputado: {
      icone: "🏛️", nome: "Deputado(a) estadual",
      texto: "Na Assembleia Legislativa (Ales), deputados estaduais fiscalizam o Governo do ES e votam o orçamento do estado. Servem para assuntos estaduais, como escola estadual, polícia e ônibus do Transcol."
    },
    tribuna: {
      icone: "🎤", nome: "Tribuna Livre",
      texto: "Muitas Câmaras de Vereadores reservam um tempo nas sessões para a população falar ao plenário. As regras (inscrição, prazo, tempo de fala) mudam de cidade para cidade: confira no site da Câmara."
    },
    conselho: {
      icone: "🤝", nome: "Conselhos",
      texto: "Conselhos municipais (de saúde, educação, assistência, juventude…) têm gente da população e do governo. As reuniões costumam ser abertas e são um bom lugar para levar a demanda."
    },
    mp: {
      icone: "⚖️", nome: "Ministério Público",
      texto: "Quando um direito coletivo é desrespeitado e os outros caminhos não funcionaram (ex.: escola sem condição de funcionar, esgoto a céu aberto há anos), o Ministério Público do ES (MPES) pode investigar e cobrar."
    }
  };

  // Para cada tema: quem é responsável (quem), o que fazer (caminhos) e uma dica.
  // nivel: "mun" = prefeitura, "est" = Governo do ES, "fed" = governo federal, "outro" = empresa ou órgão específico
  const TEMAS = {
    educacao: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Creches, educação infantil e escolas de ensino fundamental municipais (EMEF, CMEI)." },
        { nivel: "est", nome: "Governo do ES (Sedu)", oque: "Escolas estaduais, a maioria do ensino médio (nomes como EEEM e EEEFM)." },
        { nivel: "fed", nome: "Governo federal", oque: "Universidades e institutos federais, como Ufes e Ifes, e programas nacionais (ex.: livro didático, Enem)." }
      ],
      depende: "Depende de quem é a escola. Olhe o nome dela: \"EMEF\" e \"CMEI\" são da prefeitura; \"EEEM\" e \"EEEFM\" são do estado.",
      caminhos: ["ouvidoria", "conselho", "vereador", "deputado"],
      dica: "O grêmio estudantil e o conselho de escola também podem levar a demanda à direção e à secretaria. Junte apoios da turma antes."
    },
    saneamento: {
      quem: [
        { nivel: "outro", nome: "Cesan (empresa do Governo do ES)", oque: "Água encanada e esgoto na maior parte da Grande Vitória. Vazamento, falta d'água e esgoto da rede são com ela." },
        { nivel: "mun", nome: "Prefeitura", oque: "Drenagem da chuva (bueiros, galerias, canais), limpeza urbana e coleta de lixo." },
        { nivel: "est", nome: "ARSP (agência reguladora do ES)", oque: "Fiscaliza a Cesan. Se a empresa não resolver, dá para reclamar lá." }
      ],
      depende: "Esgoto da rede e água: Cesan. Alagamento por bueiro entupido ou canal: prefeitura.",
      caminhos: ["ouvidoria", "vereador", "mp"],
      dica: "Ligue primeiro para a central da Cesan e anote o protocolo. Sem solução, leve o protocolo à ouvidoria da Cesan ou à ARSP."
    },
    saude: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Postos de saúde (UBS), agentes comunitários, vacinação, saúde da família e parte dos pronto-atendimentos." },
        { nivel: "est", nome: "Governo do ES (Sesa)", oque: "Hospitais estaduais, regulação de consultas e cirurgias especializadas." },
        { nivel: "fed", nome: "Governo federal", oque: "Regras e boa parte do dinheiro do SUS, além de hospitais universitários." }
      ],
      depende: "Posto de saúde do bairro é quase sempre da prefeitura. Hospital, depende de quem administra.",
      caminhos: ["ouvidoria", "conselho", "vereador", "mp"],
      dica: "O Conselho Municipal de Saúde e o conselho local da unidade de saúde têm reuniões abertas. Ir com a demanda escrita e apoiada ajuda muito."
    },
    cultura: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Centros culturais, bibliotecas e eventos da cidade, editais municipais de cultura." },
        { nivel: "est", nome: "Governo do ES (Secult)", oque: "Espaços culturais estaduais e editais do estado." },
        { nivel: "fed", nome: "Governo federal", oque: "Leis de incentivo e recursos nacionais, muitas vezes repassados a estados e prefeituras por editais." }
      ],
      caminhos: ["ouvidoria", "conselho", "vereador", "tribuna"],
      dica: "Fique de olho nos editais de cultura: coletivos jovens podem concorrer a dinheiro para eventos e projetos no bairro."
    },
    esporte: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Praças, quadras e campos públicos do bairro, projetos esportivos e de lazer da cidade." },
        { nivel: "est", nome: "Governo do ES", oque: "Quadras dentro de escolas estaduais e equipamentos esportivos do estado." }
      ],
      depende: "Quadra de praça é da prefeitura; quadra de escola é de quem cuida da escola.",
      caminhos: ["ouvidoria", "vereador", "tribuna"],
      dica: "Fotos datadas mostrando o problema (rede rasgada, luz apagada) deixam a reclamação mais forte. Só não mostre o rosto de ninguém."
    },
    mobilidade: {
      quem: [
        { nivel: "est", nome: "Governo do ES", oque: "Ônibus do Transcol (linhas metropolitanas) e rodovias estaduais (ES-…), com o DER-ES." },
        { nivel: "mun", nome: "Prefeitura", oque: "Ruas, calçadas, faixas, sinais, ciclovias, pontos de ônibus e as linhas municipais, onde a cidade tem." },
        { nivel: "fed", nome: "Governo federal", oque: "Rodovias federais (BR-101, BR-262), com o DNIT ou a concessionária da estrada." }
      ],
      depende: "Horário e lotação do Transcol: Governo do ES. Calçada, faixa e semáforo: prefeitura.",
      caminhos: ["ouvidoria", "lai", "deputado", "vereador"],
      dica: "Anote a linha, o horário e o ponto. Reclamação com dados concretos (\"linha tal, 6h40, não parou 3 dias seguidos\") é muito mais difícil de ignorar."
    },
    seguranca: {
      quem: [
        { nivel: "est", nome: "Governo do ES", oque: "Polícia Militar (patrulha) e Polícia Civil (investigação)." },
        { nivel: "mun", nome: "Prefeitura", oque: "Guarda Municipal, onde existe, iluminação pública, poda de árvores e ocupação de espaços abandonados." }
      ],
      depende: "Policiamento é do estado. Mas muita coisa que deixa o lugar inseguro (rua escura, terreno abandonado) é da prefeitura.",
      caminhos: ["ouvidoria", "deputado", "vereador", "conselho"],
      dica: "Em emergência, ligue 190. O observatório serve para o problema que se repete, não para o que está acontecendo agora."
    },
    ambiente: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Coleta de lixo, limpeza de terrenos e canais, poda de árvores, parques e praças." },
        { nivel: "est", nome: "Governo do ES (Iema)", oque: "Licença e fiscalização de empresas que poluem o ar e a água, como o pó preto." },
        { nivel: "fed", nome: "Governo federal (Ibama)", oque: "Casos de competência federal, como algumas grandes obras e áreas da União." }
      ],
      depende: "Lixo e mato: prefeitura. Poluição de indústria grande: normalmente o Iema.",
      caminhos: ["ouvidoria", "lai", "mp", "vereador"],
      dica: "Pela Lei de Acesso à Informação dá para pedir os resultados de monitoramento do ar ou da água da sua região."
    },
    infra: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Iluminação pública (poste apagado), buracos, asfalto, calçamento e escadarias das ruas da cidade." },
        { nivel: "outro", nome: "EDP (empresa de energia)", oque: "Falta de luz em casa e problemas na rede elétrica. Fiscalizada pela Aneel." },
        { nivel: "est", nome: "Governo do ES / federal", oque: "Rodovias estaduais (DER-ES) e federais (DNIT ou concessionária)." }
      ],
      depende: "Poste apagado na rua é da prefeitura. Falta de energia na casa é da EDP.",
      caminhos: ["ouvidoria", "vereador", "tribuna"],
      dica: "Anote o número que fica pintado ou preso no poste: ele ajuda a prefeitura a achar exatamente qual luminária consertar."
    },
    moradia: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "Programas de habitação, regularização de terrenos, Defesa Civil (áreas de risco) e cadastro de famílias." },
        { nivel: "est", nome: "Governo do ES", oque: "Programas estaduais de moradia e obras em áreas de risco." },
        { nivel: "fed", nome: "Governo federal", oque: "Programas nacionais de moradia, feitos junto com prefeituras." }
      ],
      depende: "Risco de deslizamento ou desabamento: chame a Defesa Civil (199) na hora.",
      caminhos: ["ouvidoria", "lai", "conselho", "vereador"],
      dica: "Pergunte na prefeitura como entrar no cadastro de habitação. Muitos programas só chamam quem já está cadastrado."
    },
    trabalho: {
      quem: [
        { nivel: "est", nome: "Governo do ES", oque: "Agências do trabalhador e cursos de qualificação do estado." },
        { nivel: "mun", nome: "Prefeitura", oque: "Programas de emprego e renda da cidade, apoio a pequenos negócios e feiras." },
        { nivel: "fed", nome: "Governo federal", oque: "Regras de trabalho, Jovem Aprendiz, seguro-desemprego e institutos federais (Ifes) com cursos gratuitos." }
      ],
      caminhos: ["ouvidoria", "conselho", "vereador", "deputado"],
      dica: "Pedir \"mais cursos\" funciona melhor com detalhes: qual curso, em que horário e para quantas pessoas. Junte apoios para mostrar a procura."
    },
    assistencia: {
      quem: [
        { nivel: "mun", nome: "Prefeitura", oque: "CRAS e CREAS, abordagem social, Cadastro Único e serviços para crianças, idosos e famílias." },
        { nivel: "mun", nome: "Conselho Tutelar", oque: "Órgão do município que protege direitos de crianças e adolescentes." },
        { nivel: "fed", nome: "Governo federal", oque: "Bolsa Família e outros benefícios nacionais (o cadastro é feito no CRAS)." }
      ],
      caminhos: ["ouvidoria", "conselho", "vereador", "mp"],
      dica: "O CRAS do seu território é a porta de entrada: lá dá para saber quais serviços existem no bairro."
    },
    outros: {
      quem: [
        { nivel: "mun", nome: "Comece pela prefeitura", oque: "A ouvidoria da prefeitura recebe quase tudo e encaminha ao órgão certo, mesmo que seja de outro governo." }
      ],
      depende: "Depende do caso. Se não souber, a ouvidoria tem obrigação de orientar para onde levar.",
      caminhos: ["ouvidoria", "lai", "vereador"],
      dica: "Explique o problema, onde e desde quando. Peça sempre o número de protocolo."
    }
  };

  const NIVEL = { mun: "Prefeitura", est: "Estado", fed: "Federal", outro: "Empresa / órgão" };
  return { CAMINHOS, TEMAS, NIVEL };
})();
