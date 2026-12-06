/* =========================================================
   Configurações do observatório
   Aqui ficam as listas que você pode editar sem mexer no resto:
   categorias, níveis de urgência e onde os dados são guardados.
   ========================================================= */

window.CONFIG = {
  // Onde guardar as demandas.
  // "local"    = só neste navegador (bom para testar; ninguém mais vê).
  // "supabase" = banco de dados online compartilhado (próximo passo).
  armazenamento: "local",

  supabase: {
    url: "",      // ex.: https://xxxx.supabase.co
    chave: ""     // chave pública "anon" (pode ficar no site)
  },

  // Mostrar demandas de exemplo na primeira visita (marcadas como "exemplo").
  exemplos: true,

  // Meta de apoios: a barra de cada demanda enche até este número.
  metaApoios: 50,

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
