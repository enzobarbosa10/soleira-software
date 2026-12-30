"use server";

// Ajustes > Segurança: e-mail de recuperação, verificação em duas etapas e pedido de encerramento da conta.
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { chamarConta, conferirSenha, COOKIE_DEPOIS, RESPOSTA_SENHA } from "@/lib/acesso";
import { avisarDono } from "@/lib/aviso-dono";
import { sessao } from "@/lib/auth";
import { ERRO_GERAL, falha, sucesso, type Estado } from "@/lib/estado";
import { texto } from "@/lib/formato";
import { SITE } from "@/config/site";

const PAGINA = "/app/seguranca";

export async function salvarEmailRecuperacao(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await sessao();
  const { data } = await supabase.auth.getSession();
  const email = texto(fd, "email", 255).toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return falha("Confira o e-mail: ele precisa ser como nome@exemplo.com.");
  const { erro } = await chamarConta("confirmar-email", { email, senha: String(fd.get("atual") ?? "") }, data.session?.access_token);
  if (erro === "senha") return falha(RESPOSTA_SENHA.errada);
  if (erro === "limite") return falha("Muitos pedidos seguidos. Espere uma hora e tente de novo.");
  if (erro) return falha("Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos.");
  revalidatePath(PAGINA);
  return sucesso(`Enviamos um link para ${email}. Abra e confirme em até 1 hora. Confira também o spam.`);
}

// Vale para este navegador, por 30 dias. O cookie só diz que o convite foi adiado.
export async function deixarParaDepois() {
  await sessao();
  (await cookies()).set(COOKIE_DEPOIS, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  redirect("/app");
}

// ---------- Duas etapas ----------

export type EstadoDuasEtapas = { erro?: string; fator?: string; qr?: string; segredo?: string; codigos?: string[] };

export async function iniciarDuasEtapas(): Promise<EstadoDuasEtapas> {
  const { supabase } = await sessao();
  const { data: conta, error: erroConta } = await supabase.auth.getUser();
  if (erroConta) return { erro: ERRO_GERAL };
  if (conta.user.factors?.some((f) => f.status === "verified")) return { erro: "As duas etapas já estão ligadas. Atualize a página." };
  // Tentativas anteriores que não chegaram ao fim
  for (const f of conta.user.factors ?? []) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: SITE.name, friendlyName: SITE.name });
  if (error) {
    console.error("seguranca.iniciar", error.code, error.status);
    return { erro: "Não conseguimos começar agora. Tente de novo em instantes." };
  }
  return { fator: data.id, qr: data.totp.qr_code, segredo: data.totp.secret };
}

export async function ligarDuasEtapas(anterior: EstadoDuasEtapas, fd: FormData): Promise<EstadoDuasEtapas> {
  const { supabase } = await sessao();
  const code = String(fd.get("codigo") ?? "").replace(/\D/g, "");
  if (!anterior.fator || code.length !== 6) return { ...anterior, erro: "Digite os 6 números que aparecem no aplicativo." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: anterior.fator, code });
  if (error) return { ...anterior, erro: "Esse código não confere. Espere aparecer o próximo no aplicativo e tente de novo." };
  const codigos = await sortearCodigos(supabase);
  revalidatePath(PAGINA);
  return codigos
    ? { codigos }
    : { erro: "As duas etapas estão ligadas, mas os códigos de recuperação não foram gerados. Atualize a página e toque em Gerar novos códigos." };
}

export async function gerarCodigos(): Promise<EstadoDuasEtapas> {
  const { supabase } = await sessao();
  const codigos = await sortearCodigos(supabase);
  revalidatePath(PAGINA);
  return codigos ? { codigos } : { erro: "Não conseguimos gerar os códigos agora. Os antigos continuam valendo." };
}

export async function desligarDuasEtapas(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, email } = await sessao();
  const senha = await conferirSenha(email, String(fd.get("atual") ?? ""));
  if (senha !== "ok") return falha(RESPOSTA_SENHA[senha]);
  const { data: conta, error: erroConta } = await supabase.auth.getUser();
  if (erroConta) return falha(ERRO_GERAL);
  for (const f of conta.user.factors ?? []) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) {
      console.error("seguranca.desligar", error.code, error.status);
      return falha("Não conseguimos desligar agora. Tente de novo em instantes.");
    }
  }
  await supabase.auth.refreshSession(); // a sessão guardada deixa de lembrar das duas etapas
  revalidatePath(PAGINA);
  return sucesso("Verificação em duas etapas desligada.");
}

// 10 códigos de 10 letras e números, sem os que se confundem (I, O, 0, 1). O banco só recebe o SHA-256.
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function sortearCodigos(supabase: Awaited<ReturnType<typeof sessao>>["supabase"]) {
  const codigos = Array.from({ length: 10 }, () => Array.from(randomBytes(10), (b) => LETRAS[b % 32]).join(""));
  const { error } = await supabase.rpc("guardar_codigos_2fa", {
    p_hashes: codigos.map((c) => createHash("sha256").update(c).digest("hex")),
  });
  if (error) {
    console.error("seguranca.codigos", error.code);
    return null;
  }
  return codigos.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}

// ---------- Encerrar a conta: só registra o pedido, não apaga nada ----------

export async function pedirEncerramento(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, email } = await sessao();
  if (!fd.get("exportei")) return falha("Baixe seus dados, confira os arquivos e marque a primeira opção.");
  if (!fd.get("guarda")) return falha("Marque que você vai continuar guardando os prontuários.");
  if (texto(fd, "palavra", 20).toUpperCase() !== "ENCERRAR") return falha("Digite ENCERRAR para confirmar.");
  const senha = await conferirSenha(email, String(fd.get("atual") ?? ""));
  if (senha !== "ok") return falha(RESPOSTA_SENHA[senha]);

  const { error } = await supabase.from("encerramentos").insert({});
  // 23505: já havia um pedido aberto, em outra aba. O resultado é o mesmo.
  if (error && error.code !== "23505") {
    console.error("seguranca.encerrar", error.code);
    return falha(ERRO_GERAL);
  }
  if (!error)
    after(() => avisarDono("encerramento", `Pedido de encerramento de conta na ${SITE.name}`, "Uma psicóloga pediu para encerrar a conta.", "encerramentos"));
  revalidatePath("/app/encerrar");
  return sucesso("Pedido registrado.");
}

export async function desistirEncerramento(_: Estado): Promise<Estado> {
  const { supabase, id } = await sessao();
  const { error } = await supabase
    .from("encerramentos")
    .update({ cancelado_em: new Date().toISOString() })
    .eq("profissional_id", id)
    .is("cancelado_em", null);
  if (error) {
    console.error("seguranca.desistir", error.code);
    return falha(ERRO_GERAL);
  }
  revalidatePath("/app/encerrar");
  return sucesso("Pedido cancelado. Sua conta continua como estava.");
}
