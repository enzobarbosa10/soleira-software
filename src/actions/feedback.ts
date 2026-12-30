"use server";

// Feedback: grava no banco e avisa por e-mail quem administra. O e-mail não leva a mensagem,
// só avisa que ela chegou: o texto fica no banco. Se o aviso falhar, o feedback já está salvo.
import { after } from "next/server";
import { avisarDono } from "@/lib/aviso-dono";
import { perfil, sessao } from "@/lib/auth";
import { ERRO_GERAL, falha, sucesso, type Estado } from "@/lib/estado";
import { texto, TIPOS_FEEDBACK } from "@/lib/formato";
import { SITE } from "@/config/site";

export async function enviarFeedback(pagina: string | null, _: Estado, fd: FormData): Promise<Estado> {
  const { supabase } = await sessao();
  const eu = await perfil();
  const tipo = String(fd.get("tipo") ?? "");
  const mensagem = texto(fd, "mensagem", 4000);
  if (!Object.hasOwn(TIPOS_FEEDBACK, tipo)) return falha("Escolha o tipo de feedback.");
  if (!mensagem) return falha("Escreva sua mensagem antes de enviar.");

  const { error } = await supabase
    .from("feedbacks")
    .insert({ tipo, mensagem, pagina: pagina?.slice(0, 200) || null });
  if (error) {
    console.error("feedback.criar", error.code);
    return falha(ERRO_GERAL);
  }
  after(() =>
    avisarDono(
      "feedback",
      `Novo feedback na ${SITE.name}: ${TIPOS_FEEDBACK[tipo]}`,
      `${eu.nome || "Alguém"} enviou um feedback (${TIPOS_FEEDBACK[tipo]}).`,
      "feedbacks",
    ),
  );
  return sucesso("Feedback enviado. Obrigado por ajudar!");
}
