/* =========================================================
   Imagem para Stories (1080 x 1920)
   Desenha no próprio navegador uma imagem do lugar aberto no mapa:
   nome do bairro/cidade, números, as demandas mais apoiadas e um
   QR Code que abre o mapa já no lugar. Depois oferece compartilhar
   (celular) ou baixar (computador). Nada é enviado a servidor nenhum.

   Uso: Stories.compartilhar({ kicker, lugar, numeros, demandas: [{ icone, titulo, apoios }], link, arquivo })
   ========================================================= */
(function () {
  const L = 1080, A = 1920;
  const COR = { petroleo: "#123C44", petroleo2: "#1C4A53", ouro: "#C6A15B", ouroClaro: "#E4D3AE", creme: "#F4EFE9", mata: "#011A0A", rosa: "#F0A5C0", azul: "#8DC3E8" };
  const TIT = "'Bricolage Grotesque', 'DM Sans', system-ui, sans-serif";
  const TXT = "'DM Sans', system-ui, sans-serif";

  const carregar = src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
  function carregarQR() {
    if (window.qrcode) return Promise.resolve();
    return new Promise((ok, erro) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/qrcode-generator@1.4.4/qrcode.js"; s.onload = ok; s.onerror = erro;
      document.head.appendChild(s);
    });
  }

  // quebra o texto em linhas que cabem na largura (no máximo "max" linhas, com "…")
  function linhas(ctx, texto, largura, max) {
    const palavras = String(texto).split(/\s+/), out = [];
    let atual = "";
    for (const p of palavras) {
      const teste = atual ? atual + " " + p : p;
      if (ctx.measureText(teste).width <= largura) atual = teste;
      else { if (atual) out.push(atual); atual = p; }
    }
    if (atual) out.push(atual);
    if (out.length > max) {
      out.length = max;
      let u = out[max - 1];
      while (ctx.measureText(u + "…").width > largura && u.length) u = u.slice(0, -1);
      out[max - 1] = u.replace(/\s+\S*$/, "") + "…";
    }
    return out;
  }
  function caixa(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // título grande: diminui a letra até caber em 2 linhas
  function tituloQueCabe(ctx, texto, largura) {
    for (let t = 128; t >= 70; t -= 6) {
      ctx.font = `800 ${t}px ${TIT}`;
      const l = linhas(ctx, texto, largura, 99);
      if (l.length <= 2) return { t, l };
    }
    ctx.font = `800 70px ${TIT}`;
    return { t: 70, l: linhas(ctx, texto, largura, 3) };
  }

  async function desenhar(d) {
    await Promise.all([
      document.fonts?.load(`800 100px 'Bricolage Grotesque'`), document.fonts?.load(`700 40px 'DM Sans'`), document.fonts?.load(`400 40px 'DM Sans'`)
    ].filter(Boolean)).catch(() => { });
    const [logo] = await Promise.all([carregar("img/logo.jpg").catch(() => null), carregarQR().catch(() => null)]);

    const c = document.createElement("canvas"); c.width = L; c.height = A;
    const ctx = c.getContext("2d");
    const M = 90, W = L - 2 * M;

    // fundo com faixas da bandeira do ES no topo
    ctx.fillStyle = COR.petroleo; ctx.fillRect(0, 0, L, A);
    const g = ctx.createRadialGradient(L * .85, A * .15, 50, L * .85, A * .15, 900);
    g.addColorStop(0, "rgba(198,161,91,.22)"); g.addColorStop(1, "rgba(198,161,91,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, A);
    [COR.azul, COR.creme, COR.rosa].forEach((cor, i) => { ctx.fillStyle = cor; ctx.fillRect(i * L / 3, 0, L / 3 + 1, 14); });

    // marca
    let y = 130;
    if (logo) { ctx.save(); caixa(ctx, M, y - 10, 96, 96, 22); ctx.clip(); ctx.drawImage(logo, M, y - 10, 96, 96); ctx.restore(); }
    ctx.fillStyle = COR.creme; ctx.font = `800 46px ${TIT}`; ctx.textBaseline = "top";
    ctx.fillText("Demanda Jovem", M + 120, y);
    ctx.fillStyle = COR.ouroClaro; ctx.font = `500 30px ${TXT}`;
    ctx.fillText("Observatório da Grande Vitória", M + 120, y + 52);

    // pergunta + lugar
    y = 330;
    ctx.fillStyle = COR.ouro; ctx.font = `700 40px ${TXT}`;
    ctx.fillText(d.kicker.toUpperCase(), M, y);
    y += 70;
    const { t, l } = tituloQueCabe(ctx, d.lugar, W);
    ctx.fillStyle = COR.creme;
    l.forEach((s, i) => ctx.fillText(s, M, y + i * t * 1.02));
    y += l.length * t * 1.02 + 30;

    // números
    ctx.font = `500 42px ${TXT}`; ctx.fillStyle = COR.ouroClaro;
    linhas(ctx, d.numeros, W, 2).forEach((s, i) => ctx.fillText(s, M, y + i * 54));
    y += 140;

    // demandas mais apoiadas
    const lista = d.demandas.slice(0, 3);
    if (lista.length) {
      ctx.fillStyle = COR.creme; ctx.font = `700 34px ${TXT}`;
      ctx.fillText(lista.length === 1 ? "A demanda daqui" : "As mais apoiadas daqui", M, y);
      y += 64;
      for (const dm of lista) {
        ctx.font = `700 40px ${TXT}`;
        const tl = linhas(ctx, dm.titulo, W - 190, 2);
        const h = 70 + tl.length * 50;
        if (y + h > A - 140 - 300 - 70) break;  // não invade o QR Code
        ctx.fillStyle = COR.creme; caixa(ctx, M, y, W, h, 30); ctx.fill();
        ctx.font = `60px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; ctx.textBaseline = "middle";
        ctx.fillText(dm.icone, M + 34, y + h / 2);
        ctx.textBaseline = "top"; ctx.fillStyle = COR.mata; ctx.font = `700 40px ${TXT}`;
        tl.forEach((s, i) => ctx.fillText(s, M + 130, y + 30 + i * 50));
        ctx.fillStyle = COR.petroleo; ctx.font = `500 30px ${TXT}`;
        ctx.fillText(`✋ ${dm.apoios} ${dm.apoios === 1 ? "apoio" : "apoios"}`, M + 130, y + 30 + tl.length * 50 + 4);
        y += h + 24;
      }
    } else {
      ctx.fillStyle = COR.creme; ctx.font = `700 48px ${TIT}`;
      linhas(ctx, "Ninguém registrou nada aqui ainda. Seja a primeira pessoa.", W, 3).forEach((s, i) => ctx.fillText(s, M, y + i * 60));
    }

    // QR Code + chamada (sempre no pé da imagem)
    const q = 300, qy = A - 140 - q;
    ctx.fillStyle = "#fff"; caixa(ctx, M, qy - 30, q + 60, q + 60, 36); ctx.fill();
    if (window.qrcode) {
      const qr = qrcode(0, "M"); qr.addData(d.link); qr.make();
      const n = qr.getModuleCount(), cel = q / n;
      ctx.fillStyle = COR.mata;
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) ctx.fillRect(M + 30 + k * cel, qy + r * cel, Math.ceil(cel), Math.ceil(cel));
    }
    const tx = M + q + 110, tw = L - M - tx;
    ctx.fillStyle = COR.creme; ctx.font = `800 54px ${TIT}`;
    const ch = linhas(ctx, "Aponte a câmera e apoie", tw, 3);
    ch.forEach((s, i) => ctx.fillText(s, tx, qy + i * 62));
    ctx.fillStyle = COR.ouroClaro; ctx.font = `500 32px ${TXT}`;
    ctx.fillText("Sem cadastro, em 30 segundos.", tx, qy + ch.length * 62 + 20, tw);
    ctx.fillStyle = COR.ouro; ctx.font = `700 36px ${TXT}`;
    ctx.fillText("@demandajovem", tx, qy + q - 20, tw);
    return c;
  }

  async function compartilhar(d) {
    const c = await desenhar(d);
    const blob = await new Promise(ok => c.toBlob(ok, "image/png"));
    const arquivo = new File([blob], d.arquivo || "demanda-jovem-stories.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try { await navigator.share({ files: [arquivo], title: "Demanda Jovem" }); return "compartilhado"; }
      catch (e) { if (e.name === "AbortError") return "cancelado"; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = arquivo.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "baixado";
  }

  window.Stories = { desenhar, compartilhar };
})();
