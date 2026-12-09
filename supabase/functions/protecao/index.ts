// =====================================================================
// Função "protecao" (Supabase Edge Function) · Observatório Demanda Jovem
//
// Confere a verificação do Cloudflare Turnstile ("não sou robô") e, se
// estiver tudo certo, grava no banco: registrar demanda ou denunciar.
// Passo a passo para ligar: docs/PROTECAO_ROBOS.md
//
// Segredos (ficam SÓ no Supabase, em Edge Functions → Secrets; nunca no site):
//   TURNSTILE_SECRET  chave secreta do Turnstile (Cloudflare)
//   CHAVE_SECRETA     (opcional) uma "secret key" do Supabase (sb_secret_...).
//                     Sem ela, usa a SUPABASE_SERVICE_ROLE_KEY que o Supabase
//                     já entrega para a função.
//   SITES_PERMITIDOS  (opcional) endereços aceitos, separados por vírgula,
//                     ex.: ryanja-blip.github.io,localhost
// =====================================================================

const SEGREDO = Deno.env.get("TURNSTILE_SECRET") ?? "";
const URL_BANCO = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const CHAVE = Deno.env.get("CHAVE_SECRETA") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const PERMITIDOS = (Deno.env.get("SITES_PERMITIDOS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

// só estas ações, e só estes campos de cada uma, passam para o banco
const ACOES: Record<string, string[]> = {
  registrar: ["d", "aparelho"],
  denunciar: ["demanda_id", "aparelho", "motivo", "detalhe"],
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ message: "metodo_invalido" }, 405);
  if (!SEGREDO || !URL_BANCO || !CHAVE) return json({ message: "protecao_sem_configurar" }, 500);

  let pedido: { acao?: string; args?: Record<string, unknown>; token?: string };
  try { pedido = await req.json(); } catch { return json({ message: "pedido_invalido" }, 400); }
  const campos = ACOES[pedido.acao ?? ""];
  if (!campos || !pedido.args || typeof pedido.args !== "object") return json({ message: "acao_invalida" }, 400);

  // 1) É uma pessoa? Pergunta ao Cloudflare (cada token vale uma vez só)
  const form = new FormData();
  form.append("secret", SEGREDO);
  form.append("response", String(pedido.token ?? ""));
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) form.append("remoteip", ip);
  let ok = false;
  try {
    const v = await (await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form })).json();
    ok = v.success === true && (!PERMITIDOS.length || PERMITIDOS.includes(String(v.hostname)));
  } catch { ok = false; }
  if (!ok) return json({ message: "verificacao_humana" }, 403);

  // 2) Grava pelo mesmo caminho de sempre (as funções do banco), com a chave do servidor
  const corpo = Object.fromEntries(campos.map((k) => [k, pedido.args![k] ?? null]));
  const cab: Record<string, string> = { apikey: CHAVE, "Content-Type": "application/json" };
  if (CHAVE.startsWith("eyJ")) cab.Authorization = `Bearer ${CHAVE}`;
  const r = await fetch(`${URL_BANCO}/rest/v1/rpc/${pedido.acao}`, { method: "POST", headers: cab, body: JSON.stringify(corpo) });
  return new Response(await r.text(), { status: r.status, headers: { ...CORS, "Content-Type": "application/json" } });
});
