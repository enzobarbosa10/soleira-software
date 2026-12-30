"use server";

// Pedido de convite: valida e grava no Supabase pela função pedir_convite, que só insere.
// Usa a chave pública: a lista não pode ser lida com ela.
import { createPublicClient } from "@/lib/supabase/server";

type Campo = "nome" | "email" | "crp" | "cidade";
export type WaitlistState = {
  status: "idle" | "done" | "error";
  valores: Record<Campo, string>;
  message: string;
  campo?: Campo;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function joinWaitlist(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  const ler = (campo: Campo, max: number) => String(formData.get(campo) ?? "").trim().slice(0, max);
  const valores = { nome: ler("nome", 120), email: ler("email", 255).toLowerCase(), crp: ler("crp", 30), cidade: ler("cidade", 80) };
  const erro = (message: string, campo?: Campo): WaitlistState => ({ status: "error", valores, message, campo });

  if (valores.nome.length < 2) return erro("Digite seu nome.", "nome");
  if (!valores.email) return erro("Digite seu e-mail para receber o convite.", "email");
  if (valores.email.length > 254 || !EMAIL.test(valores.email))
    return erro("Confira o e-mail: ele precisa ser como nome@exemplo.com.", "email");
  if (valores.crp.replace(/\D/g, "").length < 4) return erro("Digite seu CRP com os números, como 06/123456.", "crp");

  // Campo escondido: pessoas não veem, robôs preenchem. Finge sucesso e não grava.
  if (formData.get("site")) return { status: "done", valores, message: "" };

  try {
    // E-mail repetido não dá erro nem revela que já estava na lista
    const { error, status } = await createPublicClient()
      .rpc("pedir_convite", { p_email: valores.email, p_nome: valores.nome, p_crp: valores.crp, p_cidade: valores.cidade })
      .abortSignal(AbortSignal.timeout(8000));
    // Teto de pedidos por hora, somando todo mundo: não diz nada sobre este e-mail
    if (status === 429) return erro("Muita gente está pedindo convite agora. Tente de novo daqui a uma hora.");
    if (error) throw new Error(error.code || String(status));
  } catch (e) {
    console.error("convite", e instanceof Error ? e.message.slice(0, 60) : "sem resposta");
    return erro("Não conseguimos guardar seu pedido agora. Tente de novo em alguns minutos.");
  }
  return { status: "done", valores, message: "" };
}
