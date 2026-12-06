# Como o mapa de bairros foi gerado

`gerar.html` + `gerar.js` montam o arquivo `dados/territorios.js`. Não precisa rodar de novo, a não ser que queira atualizar os limites.

1. Baixe do IBGE (Censo 2022) e coloque numa pasta `ibge/` ao lado destes arquivos:
   - `ES_bairros_CD2022.zip` → salve como `ibge/bairros.zip`
   - `ES_distritos_CD2022.zip` → salve como `ibge/distritos.zip`
   (em geoftp.ibge.gov.br › malhas_de_setores_censitarios__divisoes_intramunicipais › censo_2022)
2. Copie o `dados/territorios.js` antigo como `atual.js` (ele fornece os bairros de Fundão, que o IBGE não tem).
3. Sirva a pasta num servidor local e abra `gerar.html`. O resultado aparece na página, entre `@@INICIO@@` e `@@FIM@@`.
