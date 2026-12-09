/* =========================================================
   Configurações do observatório
   Aqui ficam as listas que você pode editar sem mexer no resto:
   categorias, níveis de urgência e onde os dados são guardados.
   ========================================================= */

window.CONFIG = {
  // Onde guardar as demandas.
  // "local"    = só neste navegador (bom para testar; ninguém mais vê).
  // "supabase" = banco de dados online compartilhado (próximo passo).
  armazenamento: "supabase",

  supabase: {
    url: "https://brabvgyqzcwwzzrvdjjc.supabase.co",
    chave: "sb_publishable_SGyexXGS-q2GJM0mH-g6iA_RarMY8Sy" // chave PÚBLICA (publishable). Nunca coloque aqui a secret key.
  },

  // Mostrar demandas de exemplo na primeira visita (marcadas como "exemplo").
  exemplos: false,

  // Meta de apoios: a barra de cada demanda enche até este número.
  metaApoios: 50,

  // Meta coletiva de cada bairro: soma dos apoios de todas as demandas dele.
  metaBairro: 100,

  // Endereço público do site (ex.: https://ryanja-blip.github.io/observatorio-demandas/).
  // Usado nos links de compartilhar e no QR Code dos cartazes. Vazio = usa o endereço atual.
  urlPublica: "https://ryanja-blip.github.io/observatorio-demandas/",

  // Contador de visitas sem cookies (GoatCounter). Coloque só o código da conta,
  // ex.: "demandajovem" para https://demandajovem.goatcounter.com. Vazio = não conta nada.
  contagem: "",

  // Proteção contra robôs (Cloudflare Turnstile) no registro e na denúncia. Vazio = desligada.
  // Para ligar, siga docs/PROTECAO_ROBOS.md. A "chave do site" (site key) é pública e pode ficar aqui;
  // a chave SECRETA nunca vem para este arquivo: ela fica só no Supabase.
  turnstile: { chaveSite: "", funcao: "protecao" },

  // Links de bairro com prévia bonita no WhatsApp (páginas em b/cidade/bairro/).
  // Deixe false: o robô do GitHub (.github/workflows/site.yml) liga sozinho na cópia que ele publica.
  paginasBairro: false,

  categorias: [
    { id: "educacao",     nome: "Educação",              icone: "📚" },
    { id: "saneamento",   nome: "Saneamento básico",     icone: "🚰" },
    { id: "saude",        nome: "Saúde",                 icone: "🩺" },
    { id: "cultura",      nome: "Cultura",               icone: "🎭" },
    { id: "esporte",      nome: "Esporte e lazer",       icone: "⚽" },
    { id: "mobilidade",   nome: "Transporte e mobilidade", icone: "🚌" },
    { id: "seguranca",    nome: "Segurança",             icone: "🛡️" },
    { id: "ambiente",     nome: "Meio ambiente",         icone: "🌳" },
    { id: "infra",        nome: "Iluminação e vias",     icone: "💡" },
    { id: "moradia",      nome: "Moradia",               icone: "🏠" },
    { id: "trabalho",     nome: "Trabalho e renda",      icone: "💼" },
    { id: "assistencia",  nome: "Assistência social",    icone: "🤝" },
    { id: "outros",       nome: "Outros",                icone: "✳️" }
  ],

  urgencias: [
    { nivel: 1, nome: "Baixa",   cor: "#B8CDD1", texto: "Pode esperar, mas precisa entrar na lista" },
    { nivel: 2, nome: "Média",   cor: "#4F7F8A", texto: "Atrapalha o dia a dia" },
    { nivel: 3, nome: "Alta",    cor: "#C6A15B", texto: "Causa prejuízo sério" },
    { nivel: 4, nome: "Urgente", cor: "#E0708A", texto: "Risco à saúde ou à segurança" }
  ]
};
