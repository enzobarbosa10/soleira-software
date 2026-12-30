"use server";

// Entrar com usuário e senha (e código das duas etapas), recuperar e trocar senha, sair. Tudo pelo Supabase Auth.
// As contas são criadas só por quem administra o sistema (npm run acesso), não há cadastro aberto.
import { redirect } from "next/navigation";
import { chamarConta, conferirSenha, destinoAposEntrar, faltaCodigo, RESPOSTA_SENHA } from "@/lib/acesso";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import { sessao } from "@/lib/auth";
import { falha, sucesso, type Estado } from "@/lib/estado";
import { emailDoUsuario, normalizarUsuario, USUARIO_VALIDO } from "@/lib/usuario";

// Uma resposta só para senha errada, usuário que não existe, conta suspensa ou não confirmada:
// a tela não pode revelar quem tem conta.
const NAO_CONFERE = "Usuário ou senha não conferem.";
const RECUSAS = ["invalid_credentials", "user_not_found", "user_banned", "email_not_confirmed"];

export async function entrar(_: Estado, fd: FormData): Promise<Estado> {
  const usuario = normalizarUsuario(String(fd.get("usuario") ?? "").slice(0, 60));
  const senha = String(fd.get("senha") ?? "");
  if (!usuario || !senha) return falha("Preencha o usuário e a senha.");
  // Usuário fora do formato não existe: mesma resposta de senha errada
  if (!USUARIO_VALIDO.test(usuario)) return falha(NAO_CONFERE);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: emailDoUsuario(usuario), password: senha });
  if (error) {
    if (error.code && RECUSAS.includes(error.code)) return falha(NAO_CONFERE);
    if (error.status === 429) return falha("Muitas tentativas seguidas. Espere alguns minutos e tente de novo.");
    console.error("auth.entrar", error.code, error.status);
    return falha("Não conseguimos entrar agora. Tente de novo em instantes.");
  }
  redirect(await destinoAposEntrar(supabase, fd.get("voltar")));
}

// Pede a senha atual, menos para quem acabou de entrar pelo link de "esqueci minha senha"
export async function novaSenha(_: Estado, fd: FormData): Promise<Estado> {
  const { supabase, email, recuperada } = await sessao();
  const senha = String(fd.get("senha") ?? "");
  if (senha.length < 8) return falha("A senha precisa ter pelo menos 8 caracteres.");
  if (senha !== String(fd.get("confirmar") ?? "")) return falha("As duas senhas não são iguais.");
  if (!recuperada) {
    const atual = await conferirSenha(email, String(fd.get("atual") ?? ""));
    if (atual !== "ok") return falha(RESPOSTA_SENHA[atual]);
  }
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    if (error.code === "same_password") return falha("A nova senha precisa ser diferente da atual.");
    if (error.code === "weak_password") return falha("Escolha uma senha mais difícil de adivinhar.");
    if (error.code === "reauthentication_needed") {
      return falha("Por segurança, saia do sistema, entre de novo e troque a senha em seguida.");
    }
    console.error("auth.novaSenha", error.code, error.status);
    return falha("Não conseguimos confirmar a troca da senha. Tente de novo em instantes.");
  }
  // Quem estiver com a conta aberta em outro aparelho precisa entrar com a senha nova
  const { error: erroSair } = await supabase.auth.signOut({ scope: "others" });
  if (erroSair) {
    console.error("auth.novaSenha.sairDosOutros", erroSair.code, erroSair.status);
    return sucesso("Senha trocada. Não conseguimos sair dos outros aparelhos: saia deles você mesma.");
  }
  return sucesso("Senha trocada. Os outros aparelhos precisam entrar de novo.");
}

// Sempre a mesma resposta: não diz se a conta existe nem se tem e-mail cadastrado
export async function esqueciSenha(_: Estado, fd: FormData): Promise<Estado> {
  const identificador = String(fd.get("identificador") ?? "").trim().toLowerCase().slice(0, 254);
  if (!identificador) return falha("Digite seu usuário ou o e-mail de recuperação.");
  const { erro } = await chamarConta("redefinir", { identificador });
  if (erro) return falha("Não conseguimos fazer o pedido agora. Tente de novo em alguns minutos.");
  return sucesso("Se houver uma conta com um e-mail de recuperação confirmado, o link chega em alguns minutos. Confira também o spam.");
}

const LINK_INVALIDO = "Este link já foi usado ou venceu. Peça outro em “Esqueci minha senha”.";

// O código só é gasto aqui, no toque do botão: programas de e-mail que abrem links sozinhos não o consomem
export async function abrirRedefinicao(_: Estado, fd: FormData): Promise<Estado> {
  const codigo = String(fd.get("codigo") ?? "");
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(codigo)) return falha(LINK_INVALIDO);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: codigo, type: "recovery" });
  if (error) {
    if (error.code === "otp_expired" || error.status === 403) return falha(LINK_INVALIDO);
    console.error("auth.abrirRedefinicao", error.code, error.status);
    return falha("Não conseguimos abrir o link agora. Tente de novo em instantes.");
  }
  redirect((await faltaCodigo(supabase)) ? "/login/codigo?voltar=%2Fapp%2Fnova-senha" : "/app/nova-senha");
}

export async function confirmarEmail(_: Estado, fd: FormData): Promise<Estado> {
  const { data, error } = await createPublicClient().rpc("confirmar_email_recuperacao", { p_token: String(fd.get("codigo") ?? "").slice(0, 100) });
  if (error) {
    console.error("auth.confirmarEmail", error.code);
    return falha("Não conseguimos confirmar agora. Tente de novo em instantes.");
  }
  return data
    ? sucesso("E-mail confirmado. Se esquecer a senha, o link chega por ele.")
    : falha("Este link já foi usado ou venceu. Entre no sistema e peça outro em Ajustes, Segurança.");
}

// ---------- Verificação em duas etapas ao entrar ----------

export async function conferirCodigo(_: Estado, fd: FormData): Promise<Estado> {
  const supabase = await createClient();
  const { data: conta, error: erroConta } = await supabase.auth.getUser();
  if (erroConta) return falha("Sua entrada venceu. Volte e entre de novo com a senha.");
  const fator = conta.user.factors?.find((f) => f.status === "verified");
  const codigo = String(fd.get("codigo") ?? "").replace(/\D/g, "");
  if (fator) {
    if (codigo.length !== 6) return falha("Digite os 6 números que aparecem no aplicativo.");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
    if (error) return falha(respostaCodigo(error));
  }
  redirect(await destinoAposEntrar(supabase, fd.get("voltar")));
}

export async function usarCodigoRecuperacao(_: Estado, fd: FormData): Promise<Estado> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return falha("Sua entrada venceu. Volte e entre de novo com a senha.");
  const { erro } = await chamarConta("usar-codigo", { codigo: String(fd.get("codigo") ?? "").slice(0, 40) }, data.session.access_token);
  if (erro === "codigo") return falha("Esse código não confere ou já foi usado.");
  if (erro === "limite") return falha("Muitas tentativas seguidas. Espere 15 minutos e tente de novo.");
  if (erro) return falha("Não conseguimos conferir o código agora. Tente de novo em instantes.");
  // A sessão guardada ainda lembra das duas etapas: renova, ou pede para entrar de novo
  const { error } = await supabase.auth.refreshSession();
  if (error) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login");
  }
  redirect("/app/seguranca?reativar=1");
}

function respostaCodigo(error: { code?: string; status?: number }) {
  if (error.status === 429) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (error.code === "mfa_verification_failed" || error.code === "mfa_challenge_expired")
    return "Esse código não confere. Espere aparecer o próximo no aplicativo e tente de novo.";
  console.error("auth.codigo", error.code, error.status);
  return "Não conseguimos conferir o código agora. Tente de novo em instantes.";
}

export async function sair() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  // Sem resposta do Supabase, sai pelo menos deste aparelho em vez de continuar com a sessão aberta
  if (error) await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
