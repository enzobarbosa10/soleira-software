// Chegada do link que confirma o e-mail de recuperação
import Link from "next/link";
import { confirmarEmail } from "@/actions/auth";
import { CodigoDoLink } from "@/components/app/codigo-do-link";
import { Enviar, Formulario } from "@/components/app/formulario";
import { TelaAcesso } from "@/components/app/tela-acesso";

export const metadata = { title: "Confirmar e-mail", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <TelaAcesso
      titulo="Confirmar e-mail"
      subtitulo="Este e-mail vai receber o link de nova senha da sua conta."
      rodape={
        <Link href="/app" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Ir para o sistema
        </Link>
      }
    >
      <Formulario acao={confirmarEmail}>
        <CodigoDoLink />
        <Enviar className="w-full" enviando="Confirmando…">
          Confirmar este e-mail
        </Enviar>
      </Formulario>
    </TelaAcesso>
  );
}
