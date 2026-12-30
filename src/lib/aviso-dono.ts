import "server-only";
// E-mail curto para quem administra a Soleira. Nunca leva mensagem de usuária nem dado de paciente:
// só avisa que há algo para ver no painel do banco. Se falhar, o que importa já está salvo.
import { SITE } from "@/config/site";

export async function avisarDono(origem: string, assunto: string, texto: string, tabela: string) {
  const chave = process.env.RESEND_API_KEY;
  const para = process.env.FEEDBACK_EMAIL;
  if (!chave || !para) {
    console.warn(`${origem}.aviso: faltam RESEND_API_KEY e FEEDBACK_EMAIL, salvo sem aviso.`);
    return;
  }
  // "https://abc.supabase.co" -> "abc"
  const projeto = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://x.supabase.co").hostname.split(".")[0];
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        // Remetente de teste do Resend: só entrega para o e-mail dono da conta do Resend
        from: `${SITE.name} <onboarding@resend.dev>`,
        to: [para],
        subject: assunto,
        text: `${texto}\n\nVeja na tabela "${tabela}":\nhttps://supabase.com/dashboard/project/${projeto}/editor`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error(`${origem}.aviso: o Resend respondeu ${res.status}.`);
  } catch {
    console.error(`${origem}.aviso: sem resposta do Resend.`);
  }
}
