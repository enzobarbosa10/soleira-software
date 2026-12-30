import "server-only";
// Apoio às telas de senha, e-mail de recuperação e verificação em duas etapas.
import { cookies } from "next/headers";
import { createPublicClient, supabaseConfig, type createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/seguranca";

type Banco = Awaited<ReturnType<typeof createClient>>;

// Ligue só depois de publicar a função "conta" com os segredos de e-mail (veja o README).
// Desligada, as telas dizem a verdade: a senha é trocada por quem administra.
export const recuperacaoLigada = () => process.env.RECUPERACAO_POR_EMAIL === "1";

export const COOKIE_DEPOIS = "recuperacao_depois";

// Chama a Edge Function "conta". O erro volta como código curto, para cada tela explicar do seu jeito.
export async function chamarConta(acao: string, dados: Record<string, string>, token?: string): Promise<{ ok?: true; erro?: string }> {
  const { url, key } = supabaseConfig();
  try {
    const res = await fetch(`${url}/functions/v1/conta`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ acao, ...dados }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const corpo = await res.json();
    if (!corpo.ok) console.error(`conta.${acao}`, res.status, corpo.erro);
    return corpo.ok ? { ok: true } : { erro: String(corpo.erro ?? "geral") };
  } catch {
    console.error(`conta.${acao}: sem resposta.`);
    return { erro: "geral" };
  }
}

// Confere a senha numa sessão à parte, que é descartada: não mexe no login atual
export async function conferirSenha(email: string, senha: string): Promise<"ok" | "errada" | "limite" | "falha"> {
  if (!senha) return "errada";
  const { auth } = createPublicClient();
  const { error } = await auth.signInWithPassword({ email, password: senha });
  if (!error) {
    await auth.signOut({ scope: "local" });
    return "ok";
  }
  if (error.status === 429) return "limite";
  if (error.code === "invalid_credentials") return "errada";
  console.error("acesso.conferirSenha", error.code, error.status);
  return "falha";
}

export const RESPOSTA_SENHA = {
  errada: "A senha atual não confere.",
  limite: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
  falha: "Não conseguimos conferir sua senha agora. Tente de novo em instantes.",
};

// A conta tem duas etapas e esta sessão só passou pela senha
export async function faltaCodigo(supabase: Banco) {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

// Depois da senha: código das duas etapas, convite para cadastrar o e-mail de recuperação ou a página pedida
export async function destinoAposEntrar(supabase: Banco, voltar: unknown) {
  const destino = destinoSeguro(voltar);
  if (await faltaCodigo(supabase)) return `/login/codigo${destino === "/app" ? "" : `?voltar=${encodeURIComponent(destino)}`}`;
  if (recuperacaoLigada() && !(await cookies()).has(COOKIE_DEPOIS)) {
    const { data, error } = await supabase.from("recuperacao").select("email").maybeSingle();
    // Falhou a leitura: segue para o sistema. Isto nunca pode impedir alguém de entrar.
    if (!error && !data?.email) return "/app/seguranca?depois=1";
  }
  return destino;
}
