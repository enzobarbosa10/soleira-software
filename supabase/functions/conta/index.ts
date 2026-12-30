// Edge Function "conta": o que precisa da chave secreta do banco. Ela fica só aqui, dentro do Supabase,
// e nunca vai para a Vercel. Três ações:
//   redefinir        pública. Manda o link de nova senha para o e-mail de recuperação confirmado.
//   confirmar-email  com sessão e senha. Manda o link que confirma o e-mail de recuperação.
//   usar-codigo      com sessão. Gasta um código de recuperação e desliga as duas etapas.
// Segredos: RESEND_API_KEY, EMAIL_REMETENTE ("Soleira <conta@seudominio>") e SITE_URL.
// Os registros levam só o nome da ação e o código do erro: nunca usuário, e-mail ou link.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const URL_BANCO = Deno.env.get("SUPABASE_URL")!;
const DOMINIO = "usuarios.soleira.invalid"; // o mesmo de src/lib/usuario.ts
const USUARIO = /^[a-z0-9](?:[a-z0-9._-]{1,28})[a-z0-9]$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const semSessao = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_BANCO, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, semSessao);

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function sha256(texto: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sortear() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function podeSeguir(chave: string, maximo: number, minutos: number) {
  const { data, error } = await admin.rpc("contar_tentativa", { p_chave: chave, p_maximo: maximo, p_minutos: minutos });
  if (error) throw new Error(`limite ${error.code}`);
  return data === true;
}

const configurado = () => Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("EMAIL_REMETENTE") && Deno.env.get("SITE_URL"));

async function enviar(para: string, assunto: string, texto: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("EMAIL_REMETENTE"), to: [para], subject: assunto, text: texto }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`email ${res.status}`);
}

// O código vai depois de "#": essa parte do endereço não chega aos registros do servidor
const link = (pagina: string, codigo: string) => `${Deno.env.get("SITE_URL")!.replace(/\/$/, "")}/${pagina}#${codigo}`;

async function redefinir(identificador: string) {
  try {
    if (!USUARIO.test(identificador) && !EMAIL.test(identificador)) return;
    // Teto geral: segura quem tenta usar o formulário para disparar e-mails
    if (!configurado() || !(await podeSeguir("redefinir", 100, 60))) return console.warn("conta.redefinir: não enviado");
    const { data: contas, error } = await admin.rpc("contas_para_recuperar", { p_identificador: identificador });
    if (error) throw new Error(`contas ${error.code}`);
    for (const conta of contas as { profissional_id: string; login: string; email: string }[]) {
      if (!(await podeSeguir(`redefinir:${conta.profissional_id}`, 3, 60))) continue;
      const { data } = await admin.auth.admin.generateLink({ type: "recovery", email: conta.login });
      if (!data?.properties?.hashed_token) throw new Error("link");
      await enviar(
        conta.email,
        "Crie uma nova senha na Soleira",
        `Alguém pediu uma nova senha para o usuário ${conta.login.replace(`@${DOMINIO}`, "")}.\n\nPara criar a senha, abra:\n${link("redefinir-senha", data.properties.hashed_token)}\n\nO link funciona uma vez só e vence em pouco tempo. Se não foi você, ignore este e-mail: sua senha continua a mesma.`,
      );
    }
  } catch (e) {
    console.error("conta.redefinir", e instanceof Error ? e.message : "falha");
  }
}

// Quem está chamando, pela sessão. A assinatura é conferida pelo Supabase em getUser.
async function dona(req: Request) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const aal = JSON.parse(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/"))).aal;
  const fatores = (data.user.factors ?? []).filter((f) => f.status === "verified");
  return { user: data.user, fatores, completa: aal === "aal2" || fatores.length === 0 };
}

async function confirmarEmail(req: Request, corpo: Record<string, unknown>) {
  const quem = await dona(req);
  if (!quem?.completa) return json({ erro: "sessao" }, 401);
  if (!configurado()) return json({ erro: "sem_envio" });
  const email = String(corpo.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email) || email.endsWith(".invalid")) return json({ erro: "email" });
  if (!(await podeSeguir(`confirmar:${quem.user.id}`, 5, 60))) return json({ erro: "limite" });

  const comum = createClient(URL_BANCO, Deno.env.get("SUPABASE_ANON_KEY")!, semSessao);
  const { error: senhaErrada } = await comum.auth.signInWithPassword({ email: quem.user.email!, password: String(corpo.senha ?? "") });
  if (senhaErrada) return json({ erro: senhaErrada.status === 429 ? "limite" : "senha" });
  await comum.auth.signOut({ scope: "local" });

  const { data: atual } = await admin.from("recuperacao").select("email").eq("profissional_id", quem.user.id).maybeSingle();
  const codigo = sortear();
  const { error } = await admin.from("recuperacao").upsert({
    profissional_id: quem.user.id,
    novo_email: email,
    token_hash: await sha256(codigo),
    token_expira: new Date(Date.now() + 3_600_000).toISOString(),
  });
  if (error) throw new Error(`gravar ${error.code}`);
  await enviar(
    email,
    "Confirme seu e-mail de recuperação da Soleira",
    `Para receber por aqui o link de nova senha, confirme este e-mail:\n${link("confirmar-email", codigo)}\n\nO link vale por 1 hora. Se não foi você, ignore este e-mail.`,
  );
  if (atual?.email && atual.email !== email) {
    await enviar(
      atual.email,
      "Pediram para trocar seu e-mail de recuperação da Soleira",
      "Alguém entrou na sua conta e pediu para trocar o e-mail que recebe o link de nova senha. Se não foi você, entre na Soleira e troque sua senha agora.",
    ).catch(() => console.error("conta.aviso-troca"));
  }
  return json({ ok: true });
}

async function usarCodigo(req: Request, corpo: Record<string, unknown>) {
  const quem = await dona(req);
  if (!quem) return json({ erro: "sessao" }, 401);
  if (!(await podeSeguir(`codigo:${quem.user.id}`, 5, 15))) return json({ erro: "limite" });
  const codigo = String(corpo.codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const { data, error } = await admin
    .from("codigos_2fa")
    .update({ usado_em: new Date().toISOString() })
    .eq("profissional_id", quem.user.id)
    .eq("codigo_hash", await sha256(codigo))
    .is("usado_em", null)
    .select("codigo_hash");
  if (error) throw new Error(`codigo ${error.code}`);
  if (!data.length) return json({ erro: "codigo" });
  for (const f of quem.fatores) {
    const { error: e } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: quem.user.id });
    if (e) throw new Error(`fator ${e.code}`);
  }
  await admin.from("codigos_2fa").delete().eq("profissional_id", quem.user.id);
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "metodo" }, 405);
  let acao = "";
  try {
    const corpo = await req.json();
    acao = String(corpo.acao ?? "").slice(0, 30);
    if (acao === "redefinir") {
      // Responde antes de procurar a conta: nem o texto nem a demora dizem se ela existe
      EdgeRuntime.waitUntil(redefinir(String(corpo.identificador ?? "").trim().toLowerCase().slice(0, 254)));
      return json({ ok: true });
    }
    if (acao === "confirmar-email") return await confirmarEmail(req, corpo);
    if (acao === "usar-codigo") return await usarCodigo(req, corpo);
    return json({ erro: "acao" }, 400);
  } catch (e) {
    console.error(`conta.${acao}`, e instanceof Error ? e.message : "falha");
    return json({ erro: "geral" }, 500);
  }
});
