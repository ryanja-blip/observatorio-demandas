/* =========================================================
   Proteção contra robôs (Cloudflare Turnstile)
   Fica desligada enquanto config.js → turnstile.chaveSite estiver vazio.
   Ligada, mostra a verificação do Cloudflare (quase sempre invisível,
   sem quebra-cabeça) no registro e na denúncia. O "token" que ela gera
   vai junto com o envio e é conferido no servidor (função "protecao" do
   Supabase), nunca aqui no navegador.
   Não guarda nada sobre a pessoa.
   ========================================================= */
(function () {
  const cfg = window.CONFIG.turnstile || {};
  const ligado = !!cfg.chaveSite;
  let script = null;
  const caixas = new Map();   // elemento → { id, valor, esperando[] }

  function carregar() {
    if (!script) script = new Promise((ok, erro) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = () => ok(window.turnstile); s.onerror = erro;
      document.head.appendChild(s);
    });
    return script;
  }

  // Monta a verificação numa caixa da página (pode chamar várias vezes)
  async function preparar(caixa) {
    if (!ligado || !caixa || caixas.has(caixa)) return;
    const w = { id: null, valor: null, esperando: [] };
    caixas.set(caixa, w);
    try {
      const ts = await carregar();
      const avisar = v => { w.esperando.splice(0).forEach(f => f(v)); };
      w.id = ts.render(caixa, {
        sitekey: cfg.chaveSite, language: "pt-br", appearance: "interaction-only",
        action: caixa.dataset.acao || "envio",
        callback: v => { w.valor = v; avisar(v); },
        "expired-callback": () => { w.valor = null; ts.reset(w.id); },
        "error-callback": () => { avisar(null); return true; }
      });
    } catch { caixas.delete(caixa); }
  }

  // Devolve um token novo (espera até 30 s). Cada token só vale para um envio.
  async function token(caixa) {
    if (!ligado) return null;
    await preparar(caixa);
    const w = caixas.get(caixa); if (!w) return null;
    const v = w.valor || await new Promise(ok => { w.esperando.push(ok); setTimeout(() => ok(null), 30000); });
    w.valor = null;
    setTimeout(() => { try { window.turnstile?.reset(w.id); } catch { /* ok */ } }, 0);
    return v;
  }

  window.Robo = { ligado, preparar, token };
})();
