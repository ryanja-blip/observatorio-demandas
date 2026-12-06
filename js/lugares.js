/* =========================================================
   Lugares conhecidos da Grande Vitória
   Servem de "pontos de referência" no mapa e na busca, para quem
   não sabe o nome do próprio bairro. Coordenadas aproximadas
   (OpenStreetMap / Nominatim). O bairro de cada lugar é calculado
   pelo próprio mapa, então não precisa escrever aqui.
   destaque: aparece mesmo com o mapa afastado.
   outros: outros nomes que as pessoas usam na busca.
   ========================================================= */
window.LUGARES = [
  // Vitória
  { icone: "🎓", nome: "UFES", lat: -20.27716, lon: -40.30451, destaque: true, outros: "universidade federal goiabeiras" },
  { icone: "🏖️", nome: "Praia de Camburi", lat: -20.26744, lon: -40.26867, destaque: true, outros: "camburi" },
  { icone: "🛍️", nome: "Shopping Vitória", lat: -20.31277, lon: -40.28785, destaque: true },
  { icone: "✈️", nome: "Aeroporto de Vitória", lat: -20.2581, lon: -40.2864, destaque: true, outros: "aeroporto eurico salles" },
  { icone: "🌉", nome: "Terceira Ponte", lat: -20.31800, lon: -40.29200, destaque: true, outros: "3a ponte ponte darcy castello" },
  { icone: "🏛️", nome: "Palácio Anchieta", lat: -20.32128, lon: -40.33980, outros: "governo do estado" },
  { icone: "⛪", nome: "Catedral de Vitória", lat: -20.31995, lon: -40.33710, outros: "catedral metropolitana" },
  { icone: "🌳", nome: "Parque Moscoso", lat: -20.31995, lon: -40.34271 },
  { icone: "🦀", nome: "Ilha das Caieiras", lat: -20.27801, lon: -40.33552, outros: "restaurantes de moqueca" },
  { icone: "⛲", nome: "Praça do Papa", lat: -20.31716, lon: -40.29495 },
  { icone: "🏖️", nome: "Curva da Jurema", lat: -20.31010, lon: -40.28726 },
  { icone: "🌳", nome: "Parque Pedra da Cebola", lat: -20.27674, lon: -40.29756, outros: "pedra da cebola" },
  { icone: "🏺", nome: "Paneleiras de Goiabeiras", lat: -20.27390, lon: -40.31230, outros: "panela de barro" },
  { icone: "🚌", nome: "Rodoviária de Vitória", lat: -20.32176, lon: -40.35162, outros: "terminal rodoviario" },
  { icone: "🏥", nome: "Hospital das Clínicas (HUCAM)", lat: -20.29900, lon: -40.31600, outros: "hucam hospital universitario maruipe" },
  { icone: "🏝️", nome: "Ilha do Boi", lat: -20.31054, lon: -40.28073 },
  { icone: "🎭", nome: "Teatro Carlos Gomes", lat: -20.31954, lon: -40.33502, outros: "theatro" },

  // Vila Velha
  { icone: "⛪", nome: "Convento da Penha", lat: -20.32932, lon: -40.28707, destaque: true, outros: "penha" },
  { icone: "🏖️", nome: "Praia da Costa", lat: -20.33503, lon: -40.28240, destaque: true },
  { icone: "🗼", nome: "Farol de Santa Luzia", lat: -20.32445, lon: -40.26757, outros: "farol" },
  { icone: "🍫", nome: "Fábrica da Garoto", lat: -20.33903, lon: -40.30873, outros: "chocolates garoto" },
  { icone: "🛍️", nome: "Shopping Vila Velha", lat: -20.35199, lon: -40.29800 },
  { icone: "⛵", nome: "Prainha", lat: -20.33097, lon: -40.29157 },
  { icone: "🏄", nome: "Barra do Jucu", lat: -20.42851, lon: -40.32519, destaque: true },
  { icone: "🚌", nome: "Terminal de Vila Velha", lat: -20.34278, lon: -40.29467 },
  { icone: "🚌", nome: "Terminal de Itaparica", lat: -20.39103, lon: -40.32101 },
  { icone: "🚌", nome: "Terminal de São Torquato", lat: -20.33023, lon: -40.35309 },
  { icone: "⛰️", nome: "Morro do Moreno", lat: -20.32587, lon: -40.27716 },
  { icone: "🎓", nome: "UVV", lat: -20.35435, lon: -40.29919, outros: "universidade vila velha" },

  // Serra
  { icone: "🚌", nome: "Terminal de Laranjeiras", lat: -20.19361, lon: -40.25503, destaque: true },
  { icone: "⛰️", nome: "Mestre Álvaro", lat: -20.16992, lon: -40.31392, destaque: true, outros: "monte mestre alvaro" },
  { icone: "🛍️", nome: "Shopping Mestre Álvaro", lat: -20.24014, lon: -40.27485 },
  { icone: "🚌", nome: "Terminal de Carapina", lat: -20.23073, lon: -40.27003 },
  { icone: "🏖️", nome: "Praia de Jacaraípe", lat: -20.15300, lon: -40.18500 },
  { icone: "🏖️", nome: "Manguinhos", lat: -20.19284, lon: -40.19802 },
  { icone: "🚌", nome: "Terminal de Jacaraípe", lat: -20.15916, lon: -40.19595 },

  // Cariacica
  { icone: "🚌", nome: "Terminal de Campo Grande", lat: -20.34607, lon: -40.39618, destaque: true },
  { icone: "🛍️", nome: "Shopping Moxuara", lat: -20.34393, lon: -40.40047 },
  { icone: "🚌", nome: "Terminal de Itacibá", lat: -20.32548, lon: -40.37221 },
  { icone: "🏟️", nome: "Estádio Kleber Andrade", lat: -20.33289, lon: -40.38525, outros: "kleber andrade estadio" },
  { icone: "⛰️", nome: "Monte Moxuara", lat: -20.29517, lon: -40.43934, outros: "mochuara" },
  { icone: "🥬", nome: "Ceasa", lat: -20.34254, lon: -40.40226 },

  // Viana
  { icone: "🏛️", nome: "Centro de Viana", lat: -20.38928, lon: -40.49523, destaque: true, outros: "prefeitura de viana" },

  // Guarapari
  { icone: "🏖️", nome: "Praia do Morro", lat: -20.65117, lon: -40.48505, destaque: true },
  { icone: "🏖️", nome: "Praia da Areia Preta", lat: -20.67557, lon: -40.50098, outros: "areia preta" },
  { icone: "🌿", nome: "Parque Paulo César Vinha", lat: -20.58308, lon: -40.41103, outros: "setiba" },
  { icone: "🛍️", nome: "Shopping Guarapari", lat: -20.67028, lon: -40.49830 },
  { icone: "🏖️", nome: "Meaípe", lat: -20.73555, lon: -40.54411 },

  // Fundão
  { icone: "🏖️", nome: "Praia Grande (Fundão)", lat: -20.01321, lon: -40.23114 },
  { icone: "🏛️", nome: "Centro de Fundão", lat: -19.93430, lon: -40.40590, destaque: true, outros: "prefeitura de fundao" }
];
